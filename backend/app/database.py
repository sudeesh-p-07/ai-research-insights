import sqlite3
import json
from datetime import datetime
from app.config import settings

def get_db_connection():
    conn = sqlite3.connect(settings.DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Create papers table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS papers (
        id TEXT PRIMARY KEY,
        title TEXT,
        abstract TEXT,
        authors TEXT,
        file_path TEXT,
        structured_data TEXT,
        created_at TEXT
    )
    """)
    
    # Create analyses table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS analyses (
        id TEXT PRIMARY KEY,
        paper_id TEXT,
        analysis_type TEXT,
        result_data TEXT,
        created_at TEXT,
        FOREIGN KEY (paper_id) REFERENCES papers (id) ON DELETE CASCADE
    )
    """)
    
    # Create chat_history table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_history (
        id TEXT PRIMARY KEY,
        paper_id TEXT,
        role TEXT,
        content TEXT,
        created_at TEXT,
        FOREIGN KEY (paper_id) REFERENCES papers (id) ON DELETE CASCADE
    )
    """)
    
    conn.commit()
    conn.close()

# Database helper functions

def save_paper(paper_id: str, title: str, abstract: str, authors: str, file_path: str, structured_data: dict):
    conn = get_db_connection()
    cursor = conn.cursor()
    created_at = datetime.utcnow().isoformat()
    cursor.execute(
        "INSERT INTO papers (id, title, abstract, authors, file_path, structured_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (paper_id, title, abstract, authors, file_path, json.dumps(structured_data), created_at)
    )
    conn.commit()
    conn.close()

def get_papers():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, title, abstract, authors, created_at FROM papers ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

def get_paper(paper_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM papers WHERE id = ?", (paper_id,))
    row = cursor.fetchone()
    conn.close()
    if row:
        paper = dict(row)
        paper['structured_data'] = json.loads(paper['structured_data'])
        return paper
    return None

def delete_paper(paper_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM papers WHERE id = ?", (paper_id,))
    cursor.execute("DELETE FROM analyses WHERE paper_id = ?", (paper_id,))
    cursor.execute("DELETE FROM chat_history WHERE paper_id = ?", (paper_id,))
    conn.commit()
    conn.close()

def save_analysis(analysis_id: str, paper_id: str, analysis_type: str, result_data: dict):
    conn = get_db_connection()
    cursor = conn.cursor()
    created_at = datetime.utcnow().isoformat()
    cursor.execute(
        "INSERT INTO analyses (id, paper_id, analysis_type, result_data, created_at) VALUES (?, ?, ?, ?, ?)",
        (analysis_id, paper_id, analysis_type, json.dumps(result_data), created_at)
    )
    conn.commit()
    conn.close()

def get_analyses_for_paper(paper_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, analysis_type, result_data, created_at FROM analyses WHERE paper_id = ?", (paper_id,))
    rows = cursor.fetchall()
    conn.close()
    
    analyses = []
    for row in rows:
        d = dict(row)
        d['result_data'] = json.loads(d['result_data'])
        analyses.append(d)
    return analyses

def save_chat_message(msg_id: str, paper_id: str, role: str, content: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    created_at = datetime.utcnow().isoformat()
    cursor.execute(
        "INSERT INTO chat_history (id, paper_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)",
        (msg_id, paper_id, role, content, created_at)
    )
    conn.commit()
    conn.close()

def get_chat_history(paper_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT role, content, created_at FROM chat_history WHERE paper_id = ? ORDER BY created_at ASC", (paper_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]
