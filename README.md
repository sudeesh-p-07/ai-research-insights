# Context-Aware AI Research Assistant

This project is a context-aware AI Research Assistant. It parses academic papers (PDFs) into structured hierarchical components (using Docling), dynamically selects relevant section contexts, and performs specialized analyses (Methodology, Novelty, Critique) or lets you chat with your paper using Google Gemini.

## Features
1. **Structural PDF Ingestion**: Uses Docling to parse PDFs into sections, headers, and tables.
2. **Context Selection**: Dynamically matches user task intent with target paper sections to reduce token usage and improve accuracy.
3. **Structured Reports**: Implements Gemini's `response_schema` structured output for four specialized analysis modes (Summary, Methodology, Novelty, Critique).
4. **Interactive Chat**: High-fidelity context-aware conversational Q&A.
5. **Modern Dashboard UI**: Gorgeous dark-mode user experience with glassmorphism, responsive sidebar, and custom visualizations.

---

## Getting Started

### 1. Run the Backend (FastAPI)

1. Open a terminal in the `backend/` directory.
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv .venv
   # On Windows (PowerShell):
   .venv\Scripts\Activate.ps1
   # On macOS/Linux:
   source .venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and fill in your Gemini API Key:
   ```bash
   cp .env.example .env
   # Edit .env and set GEMINI_API_KEY
   ```
   *Note: If no API key is set, the application runs in a high-fidelity **Mock Demo Mode** so you can explore the UI immediately.*
5. Run the server:
   ```bash
   uvicorn app.main:app --reload
   ```
   The backend will be available at `http://localhost:8000`.

### 2. Run the Frontend (Next.js)

1. Open another terminal in the `frontend/` directory.
2. Install npm packages:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
   The dashboard will be available at `http://localhost:3000`.

---

## Architecture
- **Document Processing**: Saves PDF -> Parses via Docling -> Generates Structured JSON -> Deletes PDF (to conserve server space).
- **Storage**: SQLite database storing processed papers, generated analysis reports, and chat logs.
- **Intelligence Layer**: Dynamic Prompt Builder with custom keyword heuristics to feed Gemini specific sections of interest.
