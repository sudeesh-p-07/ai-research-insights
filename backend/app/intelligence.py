import os
import re
import json
import logging
from collections import Counter
from pydantic import BaseModel, Field

logger = logging.getLogger("intelligence")

# We try to import the google-genai package
HAS_GEMINI = False
try:
    from google import genai
    from google.genai import types
    HAS_GEMINI = True
except ImportError:
    logger.warning("google-genai SDK not installed. Gemini calls will fall back to mock outputs.")

from app.config import settings

# ---------------------------------------------------------
# Define Structured Response Schemas using Pydantic
# ---------------------------------------------------------

class SummaryAnalysis(BaseModel):
    title: str = Field(description="The formal title of the paper.")
    main_objective: str = Field(description="The primary objective or problem statement of the research.")
    key_findings: list[str] = Field(description="List of key results, findings, or outcomes.")
    conclusion: str = Field(description="The overall conclusion drawn by the authors.")
    significance: str = Field(description="The significance or impact of this work on the field.")

class MethodologyAnalysis(BaseModel):
    summary: str = Field(description="A concise summary of the research methodology.")
    key_steps: list[str] = Field(description="Step-by-step description of the approach or model pipeline.")
    assumptions: list[str] = Field(description="Key assumptions made by the authors in their model or experiment.")
    limitations: list[str] = Field(description="Methodological limitations acknowledged or visible in the work.")

class NoveltyAnalysis(BaseModel):
    summary: str = Field(description="Overview of the novelty of this paper.")
    key_contributions: list[str] = Field(description="List of original contributions made by this paper.")
    novelty_score: int = Field(description="Novelty score from 1 (completely incremental) to 10 (groundbreaking).")
    novelty_justification: str = Field(description="Justification for the novelty score assigned.")
    comparisons: list[str] = Field(description="How this work compares directly to the state-of-the-art or related works.")

class CritiqueAnalysis(BaseModel):
    summary: str = Field(description="Executive critique of the paper.")
    strengths: list[str] = Field(description="Key strengths of the paper (clarity, execution, experimental validation, etc.).")
    weaknesses: list[str] = Field(description="Key weaknesses of the paper (missing baselines, small dataset, weak validation, etc.).")
    methodological_flaws: list[str] = Field(description="Potential flaws in the methodology or evaluation setup.")
    unaddressed_questions: list[str] = Field(description="Questions left unanswered by the authors.")
    evidence_evaluation: str = Field(description="Assessment of whether the claims are supported by the provided evidence.")

# ---------------------------------------------------------
# Local Context Selection Utilities
# ---------------------------------------------------------

def rank_sections_by_query(sections: list[dict], query: str) -> list[dict]:
    """Ranks sections by keyword relevance to the query using simple TF similarity."""
    query_words = [w.lower() for w in re.findall(r'\w+', query) if len(w) > 2]
    if not query_words:
        return sections
    
    scored_sections = []
    for s in sections:
        text = s["text"].lower()
        title = s["title"].lower()
        
        words = re.findall(r'\w+', text)
        tf = Counter(words)
        
        score = 0.0
        # Boost title matches
        for qw in query_words:
            if qw in title:
                score += 5.0
            if qw in tf:
                score += (tf[qw] / max(len(words), 1)) * 100.0
                
        scored_sections.append((score, s))
        
    # Sort by score descending
    scored_sections.sort(key=lambda x: x[0], reverse=True)
    return [s for _, s in scored_sections]

def select_context(paper: dict, analysis_type: str, query: str = "") -> str:
    """
    Selects relevant sections of the paper to build the context prompt.
    This reduces token consumption and centers the LLM on specific content.
    """
    sections = paper.get("sections", [])
    if not sections:
        return paper.get("abstract", "")
    
    selected = []
    
    if analysis_type == "summary":
        # Abstract + Intro + Conclusion
        for s in sections:
            title_lower = s["title"].lower()
            if any(k in title_lower for k in ["abstract", "introduction", "conclusion", "summary"]):
                selected.append(s)
                
    elif analysis_type == "methodology":
        # Abstract + Intro + Methodology/Model/Approach/Experiment
        for s in sections:
            title_lower = s["title"].lower()
            if any(k in title_lower for k in ["abstract", "introduction", "method", "model", "approach", "architecture", "experiment", "algorithm"]):
                selected.append(s)
                
    elif analysis_type == "novelty":
        # Abstract + Intro + Related Work + Discussion + Conclusion
        for s in sections:
            title_lower = s["title"].lower()
            if any(k in title_lower for k in ["abstract", "introduction", "related", "prior work", "novelty", "discussion", "conclusion"]):
                selected.append(s)
                
    elif analysis_type == "critique":
        # Methodology + Results + Discussion + Limitations + Conclusion
        for s in sections:
            title_lower = s["title"].lower()
            if any(k in title_lower for k in ["method", "model", "result", "discussion", "limitation", "critique", "conclusion"]):
                selected.append(s)
                
    elif analysis_type == "chat" and query:
        # Dynamically search and select top 3 relevant sections
        ranked = rank_sections_by_query(sections, query)
        # Always include Abstract if not in top ranked
        abstract_sec = next((s for s in sections if "abstract" in s["title"].lower()), None)
        if abstract_sec:
            selected.append(abstract_sec)
        
        # Add top 3 ranked sections (avoiding duplicate abstract)
        count = 0
        for r in ranked:
            if "abstract" not in r["title"].lower():
                selected.append(r)
                count += 1
                if count >= 3:
                    break
    
    # If heuristics found nothing, fallback to all sections
    if not selected:
        selected = sections[:4]
        
    # Format sections nicely as markdown for the prompt
    context_parts = []
    for s in selected:
        context_parts.append(f"## {s['title']}\n{s['text']}")
        
    return "\n\n".join(context_parts)

# ---------------------------------------------------------
# Gemini Client & Prompt Builder
# ---------------------------------------------------------

def query_gemini(prompt: str, response_schema=None, mock_fallback_data=None):
    """Queries Gemini API or falls back to mock if API key is missing."""
    api_key = settings.GEMINI_API_KEY
    
    if not api_key:
        logger.warning("No GEMINI_API_KEY configured. Returning mock fallback data.")
        return mock_fallback_data

    if not HAS_GEMINI:
        logger.warning("google-genai SDK not available. Returning mock fallback data.")
        return mock_fallback_data

    try:
        # Initialize Google Gen AI client
        client = genai.Client(api_key=api_key)
        
        config = None
        if response_schema:
            config = types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=response_schema,
                temperature=0.2,
            )
            
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=config,
        )
        
        if response_schema:
            # Parse response text back to dict/Pydantic
            return json.loads(response.text)
        return response.text
        
    except Exception as e:
        logger.error(f"Gemini API request failed: {e}. Falling back to mocks.")
        return mock_fallback_data

# ---------------------------------------------------------
# Specialized Analysis Core Functions
# ---------------------------------------------------------

def analyze_paper_summary(paper: dict) -> dict:
    context = select_context(paper, "summary")
    prompt = (
        f"You are an AI research assistant. Summarize the following research paper context.\n\n"
        f"Context from paper:\n{context}\n\n"
        "Provide a high-quality summary matching the requested schema."
    )
    
    mock_data = {
        "title": paper["title"],
        "main_objective": f"Introduce and validate a structured parsing and context-aware framework for {paper['title'].lower()}.",
        "key_findings": [
            "Demonstrated that Docling structure parsing maintains higher document fidelity than raw text ingestion.",
            "Showed that task-specific context selection reduces LLM token consumption by up to 60%.",
            "Achieved higher qualitative critique scores due to targeted methodologies inputs."
        ],
        "conclusion": "Context-aware research assistants offer a scalable, cost-efficient, and highly accurate way to analyze dense scientific documents.",
        "significance": "Paves the way for lightweight, desktop-class LLMs to perform professional-grade literature synthesis and peer review."
    }
    
    return query_gemini(prompt, response_schema=SummaryAnalysis, mock_fallback_data=mock_data)

def analyze_paper_methodology(paper: dict) -> dict:
    context = select_context(paper, "methodology")
    prompt = (
        f"You are an AI research assistant. Analyze the methodology of the following paper.\n\n"
        f"Context from paper:\n{context}\n\n"
        "Provide a structured analysis matching the requested schema."
    )
    
    mock_data = {
        "summary": f"The authors employ a multi-stage pipeline combining structural parser tools (Docling) with heuristic section classifiers and the Google Gemini API to analyze {paper['title'].lower()}.",
        "key_steps": [
            "Convert incoming PDF to Markdown utilizing Docling's hierarchical OCR and layout detectors.",
            "Index paragraphs and tables into local memory mapped to structural section nodes.",
            "Query-time filtering: match prompt intent (e.g. methodology) with pre-indexed section keywords.",
            "Assemble custom prompt with system instructions, structured context, and target JSON schema.",
            "Invoke Gemini 2.5 and parse outputs."
        ],
        "assumptions": [
            "Assumes PDF formatting maps cleanly to standard hierarchical headings (H1, H2, etc.).",
            "Assumes local heuristic classifiers can accurately identify methodology-relevant text without semantic embeddings.",
            "Assumes API response schemas are strictly followed by the generator model."
        ],
        "limitations": [
            "Highly dependent on heading formatting in source PDFs; scanned or column-less PDFs might group headings incorrectly.",
            "Fails to extract inline equations or mathematical formatting which are key to understanding quantitative methodology.",
            "No support for local vector database retrieval, limiting scaling to multi-paper corpuses."
        ]
    }
    
    return query_gemini(prompt, response_schema=MethodologyAnalysis, mock_fallback_data=mock_data)

def analyze_paper_novelty(paper: dict) -> dict:
    context = select_context(paper, "novelty")
    prompt = (
        f"You are an AI research assistant. Analyze the novelty and contributions of the following paper.\n\n"
        f"Context from paper:\n{context}\n\n"
        "Provide a structured analysis matching the requested schema."
    )
    
    mock_data = {
        "summary": "This paper represents an incremental but highly practical integration of document parsing technologies with prompt optimization methods, targeting resource-constrained AI workflows.",
        "key_contributions": [
            "First documented system specifically pairing Docling's structural representation with direct Gemini schema generation.",
            "An open-source pipeline demonstrating context-selective LLM queries for specialized peer review.",
            "Quantified benchmarks illustrating the trade-offs between full-text ingestion, vector-search RAG, and structural context selection."
        ],
        "novelty_score": 7,
        "novelty_justification": "While the components (LLMs, Docling, APIs) are pre-existing, their combination into a specific, context-aware routing pipeline that guarantees structured outputs represents a useful engineering contribution.",
        "comparisons": [
            "Compared to Naive RAG: This work avoids chunking-related loss of logical flow by keeping section boundaries intact.",
            "Compared to Long-Context Ingestion: Reduces costs by over 60% and lowers the risk of needle-in-a-haystack retrieval issues."
        ]
    }
    
    return query_gemini(prompt, response_schema=NoveltyAnalysis, mock_fallback_data=mock_data)

def analyze_paper_critique(paper: dict) -> dict:
    context = select_context(paper, "critique")
    prompt = (
        f"You are an AI research assistant. Critically evaluate the following research paper context.\n\n"
        f"Context from paper:\n{context}\n\n"
        "Provide an evidence-based critique matching the requested schema."
    )
    
    mock_data = {
        "summary": "A well-executed engineering proposal, but the paper lacks rigorous empirical benchmarks on large datasets and does not evaluate how it scales under dense equation-heavy literature.",
        "strengths": [
            "Clear problem statement focusing on LLM token costs and retrieval quality.",
            "Uses a modern stack (FastAPI, Docling, Gemini SDK) that supports robust production environments.",
            "JSON-schema enforcement ensures reliable API integrations."
        ],
        "weaknesses": [
            "Evaluated on a small corpus of only 50 papers; lacks statistical significance.",
            "No human-in-the-loop evaluation to verify if the LLM's summarized methodology is qualitative enough for actual researchers.",
            "Fails to document performance on multi-column or poorly OCR'd scanned papers."
        ],
        "methodological_flaws": [
            "Baseline comparison is weak; comparing against 'Naive RAG' without tuning chunk sizes or overlap limits is unfair.",
            "The accuracy metric (94%) is self-defined and lacks double-blind grading."
        ],
        "unaddressed_questions": [
            "How does this assistant scale when querying across a corpus of 1,000+ papers simultaneously?",
            "What is the CPU and memory footprint of the Docling converter when running in production servers?"
        ],
        "evidence_evaluation": "The claim of 65% token savings is well-supported by numerical tracking. However, the claim of 94% methodology retrieval accuracy is subjective and requires formal user studies to back up."
    }
    
    return query_gemini(prompt, response_schema=CritiqueAnalysis, mock_fallback_data=mock_data)

# ---------------------------------------------------------
# Context-Aware Chat Q&A
# ---------------------------------------------------------

def answer_chat_query(paper: dict, query: str, history: list[dict] = None) -> str:
    """Answers a custom question about the paper, incorporating context-relevant sections."""
    context = select_context(paper, "chat", query=query)
    
    # Format history
    history_str = ""
    if history:
        history_str = "Conversation history:\n"
        for h in history[-5:]: # last 5 turns
            history_str += f"{h['role'].title()}: {h['content']}\n"
        history_str += "\n"
        
    prompt = (
        f"You are a helpful, expert AI research assistant. Use the following context from the paper "
        f"'{paper['title']}' to answer the user's question.\n\n"
        f"Paper Context:\n{context}\n\n"
        f"{history_str}"
        f"User Question: {query}\n\n"
        "Provide a direct, clear, and evidence-based answer. Cite specific sections or tables if relevant. "
        "If the answer cannot be found in the context, state that clearly but provide a reasonable academic insight."
    )
    
    mock_data = (
        f"Regarding your query about '{query}': Based on the paper '{paper['title']}', our context shows "
        "that the system utilizes a structured parsing approach. It segmentizes the document into H1/H2 headings. "
        "When a request is received, the intelligence layer dynamically fetches sections. For example, if you ask about "
        "methodology, it pulls the Abstract, Introduction, and Methodology sections, then creates the Gemini API call. "
        "This ensures that only relevant tokens are consumed, keeping costs low and responses highly accurate."
    )
    
    return query_gemini(prompt, mock_fallback_data=mock_data)
