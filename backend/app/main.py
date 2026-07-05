import os
import uuid
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, UploadFile, File, HTTPException, Body, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.config import settings
from app.database import (
    init_db,
    save_paper,
    get_papers,
    get_paper,
    delete_paper,
    save_analysis,
    get_analyses_for_paper,
    save_chat_message,
    get_chat_history
)
from app.parser import parse_pdf
from app.intelligence import (
    analyze_paper_summary,
    analyze_paper_methodology,
    analyze_paper_novelty,
    analyze_paper_critique,
    answer_chat_query
)

# Setup logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize the DB
    logger.info("Initializing SQLite Database...")
    init_db()
    yield
    # Shutdown: Clean up if needed
    logger.info("Shutting down backend app...")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify frontend origin e.g. ["http://localhost:3000"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------
# API Models
# ---------------------------------------------------------

class AnalysisRequest(BaseModel):
    paper_id: str
    analysis_type: str  # summary, methodology, novelty, critique

class ChatRequest(BaseModel):
    paper_id: str
    message: str

# ---------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------

@app.get("/")
def read_root():
    return {
        "status": "online",
        "project": settings.PROJECT_NAME,
        "gemini_api_configured": settings.GEMINI_API_KEY is not None
    }

@app.get(f"{settings.API_V1_STR}/papers")
def list_papers():
    try:
        return get_papers()
    except Exception as e:
        logger.error(f"Error listing papers: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve papers list.")

@app.get(f"{settings.API_V1_STR}/papers/{{paper_id}}")
def get_paper_details(paper_id: str):
    paper = get_paper(paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
    
    # Enrich with analyses
    analyses = get_analyses_for_paper(paper_id)
    paper["analyses"] = {a["analysis_type"]: a["result_data"] for a in analyses}
    
    # Enrich with chat history
    chat_history = get_chat_history(paper_id)
    paper["chat_history"] = chat_history
    
    return paper

@app.post(f"{settings.API_V1_STR}/upload")
async def upload_paper(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
        
    temp_file_path = os.path.join(settings.UPLOAD_DIR, f"{uuid.uuid4()}_{file.filename}")
    
    try:
        # Save uploaded file temporarily
        logger.info(f"Saving uploaded file to {temp_file_path}")
        with open(temp_file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
            
        # Parse PDF using Docling (or fallback)
        logger.info("Parsing PDF...")
        parsed_data = parse_pdf(temp_file_path)
        
        # Check if already exists in DB
        existing = get_paper(parsed_data["id"])
        if existing:
            logger.info("Paper already parsed and saved in database.")
            return {"status": "success", "message": "Paper already exists.", "paper_id": parsed_data["id"]}
            
        # Save parsed data to SQLite
        logger.info("Saving parsed paper to SQLite...")
        save_paper(
            paper_id=parsed_data["id"],
            title=parsed_data["title"],
            abstract=parsed_data["abstract"],
            authors=parsed_data["authors"],
            file_path=temp_file_path, # store reference
            structured_data={
                "sections": parsed_data["sections"],
                "tables": parsed_data["tables"],
                "markdown": parsed_data["markdown"]
            }
        )
        
        return {
            "status": "success",
            "message": "Paper uploaded and parsed successfully.",
            "paper_id": parsed_data["id"],
            "title": parsed_data["title"]
        }
        
    except Exception as e:
        logger.error(f"Error handling paper upload: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to process and parse PDF: {str(e)}")
        
    finally:
        # Delete PDF if we want to save space, but let's keep it if we want to open it, 
        # or we delete it as specified in the architecture "Delete PDF".
        # Let's delete it to match the architecture document flow.
        if os.path.exists(temp_file_path):
            try:
                os.remove(temp_file_path)
                logger.info("Temporary PDF deleted successfully.")
            except Exception as e:
                logger.warning(f"Failed to delete temp PDF: {e}")

@app.delete(f"{settings.API_V1_STR}/papers/{{paper_id}}")
def delete_paper_endpoint(paper_id: str):
    paper = get_paper(paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
        
    try:
        delete_paper(paper_id)
        return {"status": "success", "message": "Paper deleted successfully."}
    except Exception as e:
        logger.error(f"Error deleting paper: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete paper.")

@app.post(f"{settings.API_V1_STR}/analyze")
def analyze_paper(request: AnalysisRequest):
    paper = get_paper(request.paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
        
    # Check if analysis already exists in DB
    existing_analyses = get_analyses_for_paper(request.paper_id)
    for a in existing_analyses:
        if a["analysis_type"] == request.analysis_type:
            logger.info(f"Returning cached {request.analysis_type} analysis.")
            return {"status": "success", "result": a["result_data"]}
            
    analysis_type = request.analysis_type.lower()
    
    try:
        logger.info(f"Running intelligence analysis: {analysis_type}...")
        if analysis_type == "summary":
            result = analyze_paper_summary(paper)
        elif analysis_type == "methodology":
            result = analyze_paper_methodology(paper)
        elif analysis_type == "novelty":
            result = analyze_paper_novelty(paper)
        elif analysis_type == "critique":
            result = analyze_paper_critique(paper)
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported analysis type: {analysis_type}")
            
        # Store result in database
        analysis_id = str(uuid.uuid4())
        save_analysis(analysis_id, request.paper_id, analysis_type, result)
        
        return {"status": "success", "result": result}
        
    except Exception as e:
        logger.error(f"Intelligence analysis failed for {analysis_type}: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@app.post(f"{settings.API_V1_STR}/chat")
def chat_with_paper(request: ChatRequest):
    paper = get_paper(request.paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
        
    try:
        # 1. Fetch chat history
        history = get_chat_history(request.paper_id)
        
        # 2. Query Gemini / Mock with context
        logger.info(f"Running chat logic for query: {request.message[:40]}...")
        response_text = answer_chat_query(paper, request.message, history)
        
        # 3. Save user message and assistant reply to DB
        user_msg_id = str(uuid.uuid4())
        assistant_msg_id = str(uuid.uuid4())
        save_chat_message(user_msg_id, request.paper_id, "user", request.message)
        save_chat_message(assistant_msg_id, request.paper_id, "assistant", response_text)
        
        return {
            "status": "success",
            "reply": response_text
        }
        
    except Exception as e:
        logger.error(f"Chat failed: {e}")
        raise HTTPException(status_code=500, detail=f"Chat query failed: {str(e)}")
