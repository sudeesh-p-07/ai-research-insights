import os
import sys

# Ensure backend folder is on python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.config import settings
# Override DB path for testing
settings.DB_PATH = os.path.join(settings.DATA_DIR, "test_research_assistant.db")

from app.database import init_db, get_db_connection, save_paper, get_papers, get_paper
from app.parser import parse_pdf
from app.intelligence import (
    analyze_paper_summary,
    analyze_paper_methodology,
    analyze_paper_novelty,
    analyze_paper_critique,
    answer_chat_query
)

def run_tests():
    print("--------------------------------------------------")
    print("Running AI Research Assistant Backend Unit Tests")
    print("--------------------------------------------------")
    
    # Clean up test DB if exists
    if os.path.exists(settings.DB_PATH):
        try:
            os.remove(settings.DB_PATH)
        except Exception:
            pass

    
    # 1. Database Initialization
    print("Testing database initialization...")
    try:
        init_db()
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Check if tables exist
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = [row[0] for row in cursor.fetchall()]
        print(f"Created Tables: {tables}")
        
        assert "papers" in tables, "Table 'papers' missing!"
        assert "analyses" in tables, "Table 'analyses' missing!"
        assert "chat_history" in tables, "Table 'chat_history' missing!"
        conn.close()
        print("[OK] Database initialization successful.")
    except Exception as e:
        print(f"[FAIL] Database test failed: {e}")
        return False
        
    # 2. PDF Parser Mock Fallback Verification
    print("\nTesting PDF parser (mock fallback mode)...")
    try:
        parsed = parse_pdf("sample_attention_paper.pdf")
        print(f"Parsed Title: {parsed['title']}")
        print(f"Parsed Authors: {parsed['authors']}")
        print(f"Abstract length: {len(parsed['abstract'])} chars")
        print(f"Number of sections extracted: {len(parsed['sections'])}")
        print(f"Number of tables: {len(parsed['tables'])}")
        
        assert parsed["id"] is not None
        assert len(parsed["sections"]) > 0
        assert len(parsed["tables"]) > 0
        print("[OK] Parser test successful.")
    except Exception as e:
        print(f"[FAIL] Parser test failed: {e}")
        return False

    # 3. Save and Retrieve Paper
    print("\nTesting SQLite save & retrieve functionality...")
    try:
        save_paper(
            paper_id=parsed["id"],
            title=parsed["title"],
            abstract=parsed["abstract"],
            authors=parsed["authors"],
            file_path="mock_path.pdf",
            structured_data={
                "sections": parsed["sections"],
                "tables": parsed["tables"],
                "markdown": parsed["markdown"]
            }
        )
        
        papers_list = get_papers()
        print(f"Number of papers in DB: {len(papers_list)}")
        assert len(papers_list) > 0, "No papers retrieved from DB"
        
        retrieved = get_paper(parsed["id"])
        print(f"Retrieved Title: {retrieved['title']}")
        assert retrieved["title"] == parsed["title"], "Titles do not match!"
        assert len(retrieved["structured_data"]["sections"]) == len(parsed["sections"])
        print("[OK] Database CRUD operations successful.")
    except Exception as e:
        print(f"[FAIL] Database operations failed: {e}")
        return False

    # 4. Intelligence Module (Specialized Reports with Mocks)
    print("\nTesting specialized reports (using Mock defaults)...")
    try:
        print("  Testing summary analysis...")
        summary = analyze_paper_summary(retrieved)
        print(f"  Summary Objective: {summary['main_objective']}")
        assert "main_objective" in summary
        
        print("  Testing methodology analysis...")
        methodology = analyze_paper_methodology(retrieved)
        print(f"  Methodology Key Steps: {len(methodology['key_steps'])} steps")
        assert len(methodology["key_steps"]) > 0
        
        print("  Testing novelty analysis...")
        novelty = analyze_paper_novelty(retrieved)
        print(f"  Novelty Score: {novelty['novelty_score']}/10")
        assert novelty["novelty_score"] > 0
        
        print("  Testing critique analysis...")
        critique = analyze_paper_critique(retrieved)
        print(f"  Strengths: {len(critique['strengths'])} items")
        assert len(critique["strengths"]) > 0
        
        print("[OK] Intelligence specialized reports test successful.")
    except Exception as e:
        print(f"[FAIL] Intelligence reports test failed: {e}")
        return False

    # 5. Interactive Chat Engine
    print("\nTesting context-aware Chat Q&A...")
    try:
        reply = answer_chat_query(retrieved, "What algorithms are described in the methodology?")
        print(f"AI response: {reply[:120]}...")
        assert len(reply) > 20
        print("[OK] Chat engine test successful.")
    except Exception as e:
        print(f"[FAIL] Chat test failed: {e}")
        return False

    print("\n--------------------------------------------------")
    print("ALL TESTS PASSED SUCCESSFULLY!")
    print("--------------------------------------------------")
    return True

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
