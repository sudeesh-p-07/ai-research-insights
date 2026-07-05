const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export interface PaperSummary {
  id: string;
  title: string;
  abstract: string;
  authors: string;
  created_at: string;
}

export interface Section {
  title: string;
  level: number;
  text: string;
}

export interface TableData {
  id: string;
  caption: string;
  markdown: string;
}

export interface PaperDetails extends PaperSummary {
  structured_data: {
    sections: Section[];
    tables: TableData[];
    markdown: string;
  };
  analyses: {
    summary?: {
      title: string;
      main_objective: string;
      key_findings: string[];
      conclusion: string;
      significance: string;
    };
    methodology?: {
      summary: string;
      key_steps: string[];
      assumptions: string[];
      limitations: string[];
    };
    novelty?: {
      summary: string;
      key_contributions: string[];
      novelty_score: number;
      novelty_justification: string;
      comparisons: string[];
    };
    critique?: {
      summary: string;
      strengths: string[];
      weaknesses: string[];
      methodological_flaws: string[];
      unaddressed_questions: string[];
      evidence_evaluation: string;
    };
  };
  chat_history: {
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
  }[];
}

export async function getPapers(): Promise<PaperSummary[]> {
  const response = await fetch(`${API_BASE_URL}/papers`);
  if (!response.ok) {
    throw new Error('Failed to fetch papers list');
  }
  return response.json();
}

export async function getPaperDetails(paperId: string): Promise<PaperDetails> {
  const response = await fetch(`${API_BASE_URL}/papers/${paperId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch paper details');
  }
  return response.json();
}

export async function uploadPaper(file: File): Promise<{ paper_id: string; title: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to upload paper');
  }

  return response.json();
}

export async function deletePaper(paperId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/papers/${paperId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error('Failed to delete paper');
  }
}

export async function analyzePaper(
  paperId: string,
  analysisType: 'summary' | 'methodology' | 'novelty' | 'critique'
): Promise<any> {
  const response = await fetch(`${API_BASE_URL}/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      paper_id: paperId,
      analysis_type: analysisType,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to run ${analysisType} analysis`);
  }

  const data = await response.json();
  return data.result;
}

export async function chatWithPaper(paperId: string, message: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      paper_id: paperId,
      message,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to send message');
  }

  const data = await response.json();
  return data.reply;
}
