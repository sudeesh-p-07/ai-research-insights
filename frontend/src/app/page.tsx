'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { 
  FileText, 
  UploadCloud, 
  Trash2, 
  MessageSquare, 
  Compass, 
  BookOpen, 
  HelpCircle, 
  CheckCircle2, 
  ChevronRight, 
  Loader2, 
  ArrowRight,
  TrendingUp,
  Cpu,
  AlertTriangle,
  Lightbulb,
  FileSpreadsheet
} from 'lucide-react';
import { 
  getPapers, 
  getPaperDetails, 
  uploadPaper, 
  deletePaper, 
  analyzePaper, 
  chatWithPaper,
  PaperSummary,
  PaperDetails,
  Section,
  TableData
} from '../services/api';

export default function Dashboard() {
  // Papers list
  const [papers, setPapers] = useState<PaperSummary[]>([]);
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(null);
  const [paperDetails, setPaperDetails] = useState<PaperDetails | null>(null);
  
  // App states
  const [activeTab, setActiveTab] = useState<'overview' | 'document' | 'chat'>('overview');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  
  // Specialized analyses states
  const [runningAnalysis, setRunningAnalysis] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  
  // Chat state
  const [chatMessage, setChatMessage] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  
  // Document section viewer state
  const [selectedSectionIndex, setSelectedSectionIndex] = useState<number>(0);

  // Fetch papers list on load
  useEffect(() => {
    fetchPapers();
  }, []);

  // Fetch paper details when selection changes
  useEffect(() => {
    if (selectedPaperId) {
      fetchPaperDetails(selectedPaperId);
    } else {
      setPaperDetails(null);
    }
  }, [selectedPaperId]);

  // Scroll to bottom of chat when history updates
  useEffect(() => {
    if (activeTab === 'chat' && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [paperDetails?.chat_history, activeTab]);

  const fetchPapers = async () => {
    setLoadingList(true);
    try {
      const data = await getPapers();
      setPapers(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingList(false);
    }
  };

  const fetchPaperDetails = async (id: string) => {
    setLoadingDetails(true);
    try {
      const details = await getPaperDetails(id);
      setPaperDetails(details);
      setSelectedSectionIndex(0);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingDetails(false);
    }
  };

  // Drag & drop configuration
  const onDrop = async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    const file = acceptedFiles[0];
    setUploading(true);
    setUploadError(null);
    
    try {
      const res = await uploadPaper(file);
      await fetchPapers();
      setSelectedPaperId(res.paper_id);
    } catch (err: any) {
      setUploadError(err.message || 'Error parsing the document. Make sure it is a valid PDF.');
    } finally {
      setUploading(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    multiple: false
  });

  const handleDeletePaper = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this paper and all its analysis history?')) return;
    
    try {
      await deletePaper(id);
      if (selectedPaperId === id) {
        setSelectedPaperId(null);
      }
      fetchPapers();
    } catch (err: any) {
      alert('Failed to delete paper');
    }
  };

  const handleRunAnalysis = async (type: 'summary' | 'methodology' | 'novelty' | 'critique') => {
    if (!selectedPaperId) return;
    setRunningAnalysis(type);
    setAnalysisError(null);
    
    try {
      const result = await analyzePaper(selectedPaperId, type);
      // Update local details state with the new analysis
      setPaperDetails(prev => {
        if (!prev) return null;
        return {
          ...prev,
          analyses: {
            ...prev.analyses,
            [type]: result
          }
        };
      });
    } catch (err: any) {
      setAnalysisError(err.message || `Failed to run ${type} analysis`);
    } finally {
      setRunningAnalysis(null);
    }
  };

  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedPaperId || !chatMessage.trim() || sendingChat) return;
    
    const messageText = chatMessage.trim();
    setChatMessage('');
    setSendingChat(true);
    setChatError(null);
    
    // Optimistic local update of user message
    setPaperDetails(prev => {
      if (!prev) return null;
      return {
        ...prev,
        chat_history: [
          ...prev.chat_history,
          { role: 'user', content: messageText, created_at: new Date().toISOString() }
        ]
      };
    });

    try {
      const reply = await chatWithPaper(selectedPaperId, messageText);
      // Update with assistant response
      setPaperDetails(prev => {
        if (!prev) return null;
        return {
          ...prev,
          chat_history: [
            ...prev.chat_history,
            { role: 'assistant', content: reply, created_at: new Date().toISOString() }
          ]
        };
      });
    } catch (err: any) {
      setChatError('Failed to receive response from assistant. Try again.');
      // Remove the optimistic message or show error
    } finally {
      setSendingChat(false);
    }
  };

  const handleChipClick = (question: string) => {
    setChatMessage(question);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      {/* Background glow blobs */}
      <div className="glow-overlay glow-violet top-[-50px] left-[-50px]"></div>
      <div className="glow-overlay glow-magenta bottom-[-50px] right-[-50px]"></div>

      {/* --------------------- SIDEBAR --------------------- */}
      <aside className="w-80 border-r border-[rgba(139,92,246,0.15)] bg-[rgba(12,11,18,0.9)] flex flex-col z-10 shrink-0">
        {/* Header */}
        <div className="p-6 border-b border-[rgba(139,92,246,0.15)]">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-violet-600 to-fuchsia-600 rounded-xl shadow-lg shadow-violet-500/20">
              <Compass className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">Antigravity AI</h1>
              <span className="text-[10px] uppercase tracking-wider text-violet-400 font-semibold bg-violet-950/40 px-2 py-0.5 rounded-full border border-violet-800/30">
                Research Assistant
              </span>
            </div>
          </div>
        </div>

        {/* Upload Container */}
        <div className="p-4 border-b border-[rgba(139,92,246,0.1)]">
          <div 
            {...getRootProps()} 
            className={`border border-dashed rounded-xl p-5 text-center cursor-pointer transition-all duration-300 ${
              isDragActive 
                ? 'border-violet-500 bg-violet-950/20 shadow-[0_0_15px_rgba(139,92,246,0.1)]' 
                : 'border-[rgba(139,92,246,0.2)] bg-card-bg/20 hover:border-violet-500/40 hover:bg-card-bg/40'
            }`}
          >
            <input {...getInputProps()} />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
                <p className="text-sm font-medium text-white">Parsing PDF...</p>
                <p className="text-xs text-text-muted">Running Docling OCR & Layout</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <UploadCloud className="h-8 w-8 text-violet-400" />
                <p className="text-sm font-semibold text-white">Upload Paper PDF</p>
                <p className="text-xs text-text-muted">Drag & drop or browse</p>
              </div>
            )}
          </div>
          {uploadError && (
            <div className="mt-3 p-2 bg-red-950/40 border border-red-800/30 rounded-lg flex gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-300 leading-tight">{uploadError}</p>
            </div>
          )}
        </div>

        {/* Papers List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider px-2 mb-3">Indexed Papers</h2>
          {loadingList ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
            </div>
          ) : papers.length === 0 ? (
            <div className="text-center py-10 px-4">
              <FileText className="h-10 w-10 text-text-muted/30 mx-auto mb-2" />
              <p className="text-xs text-text-muted">No papers processed yet</p>
            </div>
          ) : (
            papers.map(p => (
              <div
                key={p.id}
                onClick={() => setSelectedPaperId(p.id)}
                className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer border transition-all duration-200 ${
                  selectedPaperId === p.id 
                    ? 'border-violet-500/60 bg-violet-950/20 shadow-[0_0_12px_rgba(139,92,246,0.1)]' 
                    : 'border-transparent hover:bg-card-hover/40'
                }`}
              >
                <div className="flex items-center gap-3 overflow-hidden pr-2">
                  <div className={`p-2 rounded-lg shrink-0 ${selectedPaperId === p.id ? 'bg-violet-900/40 text-violet-400' : 'bg-zinc-900/60 text-text-muted'}`}>
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="overflow-hidden">
                    <p className={`text-sm font-medium truncate ${selectedPaperId === p.id ? 'text-white' : 'text-zinc-300 group-hover:text-white'}`}>
                      {p.title}
                    </p>
                    <p className="text-xs text-text-muted truncate">{p.authors}</p>
                  </div>
                </div>
                <button
                  onClick={(e) => handleDeletePaper(p.id, e)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-950/40 text-text-muted hover:text-red-400 rounded-lg transition-all"
                  title="Delete paper"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* --------------------- MAIN CONTENT AREA --------------------- */}
      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {!selectedPaperId ? (
          /* Empty/Welcome Screen */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-3xl mx-auto">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-violet-600/20 blur-xl rounded-full scale-120 animate-pulse"></div>
              <div className="relative p-6 bg-gradient-to-br from-violet-600 to-fuchsia-600 rounded-2xl shadow-2xl border border-violet-400/20">
                <Cpu className="h-12 w-12 text-white" />
              </div>
            </div>
            
            <h2 className="text-3xl font-extrabold text-white mb-3 bg-clip-text text-transparent bg-gradient-to-r from-white via-zinc-200 to-zinc-400">
              Transform PDFs into Context-Aware Insights
            </h2>
            <p className="text-text-muted text-base mb-10 max-w-xl">
              Antigravity AI utilizes Docling for structural OCR and layout analysis, enabling dynamic context generation to get high-fidelity intelligence from LLMs.
            </p>

            {/* Steps Visualizer */}
            <div className="grid grid-cols-3 gap-6 w-full max-w-2xl mb-8">
              {[
                { step: '01', title: 'Upload PDF', desc: 'Docling parses hierarchy, lists, and tables.' },
                { step: '02', title: 'Context Engine', desc: 'Selects target sections based on task intent.' },
                { step: '03', title: 'Gemini Agent', desc: 'Delivers structured, evidence-based critique.' }
              ].map((s, idx) => (
                <div key={idx} className="glass p-5 rounded-xl border border-[rgba(139,92,246,0.15)] text-left flex flex-col justify-between">
                  <div>
                    <span className="text-2xl font-black bg-clip-text text-transparent bg-gradient-to-r from-violet-500 to-fuchsia-500 block mb-2">{s.step}</span>
                    <h3 className="text-sm font-semibold text-white mb-1">{s.title}</h3>
                    <p className="text-xs text-text-muted leading-relaxed">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div 
              {...getRootProps()}
              className="px-6 py-3.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white rounded-xl font-medium shadow-lg shadow-violet-500/20 cursor-pointer flex items-center gap-2 hover:scale-105 transition-all duration-200"
            >
              <UploadCloud className="h-5 w-5" />
              Upload PDF to Get Started
            </div>
          </div>
        ) : loadingDetails ? (
          /* Loading paper details */
          <div className="flex-1 flex flex-col items-center justify-center">
            <Loader2 className="h-10 w-10 animate-spin text-violet-500 mb-4" />
            <p className="text-sm text-text-muted">Loading paper structures and database records...</p>
          </div>
        ) : !paperDetails ? (
          /* Error Details */
          <div className="flex-1 flex flex-col items-center justify-center">
            <AlertTriangle className="h-10 w-10 text-red-500 mb-2" />
            <p className="text-sm text-red-300">Could not retrieve details for the selected paper.</p>
          </div>
        ) : (
          /* Active Dashboard */
          <>
            {/* Paper Header */}
            <header className="p-6 border-b border-[rgba(139,92,246,0.15)] bg-[rgba(9,8,15,0.4)] flex justify-between items-start gap-4">
              <div className="overflow-hidden">
                <h2 className="text-xl font-bold text-white tracking-tight leading-snug truncate" title={paperDetails.title}>
                  {paperDetails.title}
                </h2>
                <p className="text-sm text-text-muted truncate mt-0.5">{paperDetails.authors}</p>
              </div>
              
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs px-3 py-1.5 rounded-lg bg-violet-950/40 border border-violet-800/30 text-violet-300 font-medium flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" />
                  Gemini 2.5 Flash
                </span>
                <button
                  onClick={() => setSelectedPaperId(null)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-800/40 rounded-lg transition-all"
                >
                  Close Paper
                </button>
              </div>
            </header>

            {/* Navigation Tabs */}
            <div className="flex px-6 border-b border-[rgba(139,92,246,0.15)] bg-[rgba(9,8,15,0.2)]">
              {[
                { id: 'overview', label: 'Analysis Dashboard', icon: Compass },
                { id: 'document', label: 'Document Viewer', icon: BookOpen },
                { id: 'chat', label: 'Interactive Q&A', icon: MessageSquare }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 py-4 px-4 font-semibold text-sm border-b-2 transition-all duration-200 ${
                    activeTab === tab.id 
                      ? 'border-violet-500 text-white shadow-[0_4px_12px_-5px_rgba(139,92,246,0.3)]' 
                      : 'border-transparent text-text-muted hover:text-zinc-300'
                  }`}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB CONTAINER */}
            <div className="flex-1 overflow-hidden relative">
              
              {/* --------------------- TAB: OVERVIEW --------------------- */}
              {activeTab === 'overview' && (
                <div className="h-full overflow-y-auto p-6 space-y-6">
                  
                  {/* Abstract Card */}
                  <div className="glass p-6 rounded-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-violet-600/5 blur-2xl rounded-full"></div>
                    <h3 className="text-xs font-bold text-violet-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <FileText className="h-4 w-4" />
                      Paper Abstract
                    </h3>
                    <p className="text-zinc-200 text-sm leading-relaxed max-w-4xl">
                      {paperDetails.abstract}
                    </p>
                  </div>

                  {/* Specialized Analysis Trigger Panel */}
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider">AI Intelligence Reports</h3>
                      {analysisError && (
                        <p className="text-xs text-red-400 bg-red-950/20 border border-red-800/30 px-3 py-1 rounded-lg flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {analysisError}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-4">
                      {[
                        { type: 'summary', title: 'Objective & Findings', desc: 'Generate core summary, findings, and conclusion details.', icon: FileText },
                        { type: 'methodology', title: 'Explain Methodology', desc: 'Identify algorithms, key pipeline steps, and limitations.', icon: Cpu },
                        { type: 'novelty', title: 'Novelty Detection', desc: 'Extract key contributions and score against current SOTA.', icon: Lightbulb },
                        { type: 'critique', title: 'Evidence-based Critique', desc: 'Audit weaknesses, methodological flaws, and omissions.', icon: AlertTriangle }
                      ].map((a) => {
                        const hasResult = !!paperDetails.analyses[a.type as keyof typeof paperDetails.analyses];
                        const isRunning = runningAnalysis === a.type;
                        
                        return (
                          <div 
                            key={a.type} 
                            className={`glass p-5 rounded-2xl flex flex-col justify-between border transition-all duration-300 ${
                              hasResult 
                                ? 'border-violet-500/20 bg-[rgba(18,16,28,0.4)]' 
                                : 'border-[rgba(139,92,246,0.1)] hover:border-violet-500/30'
                            }`}
                          >
                            <div>
                              <div className="flex justify-between items-start mb-4">
                                <div className={`p-2.5 rounded-xl ${hasResult ? 'bg-violet-950/40 text-violet-400 border border-violet-800/30' : 'bg-zinc-900/60 text-text-muted border border-zinc-800/40'}`}>
                                  <a.icon className="h-5 w-5" />
                                </div>
                                {hasResult && (
                                  <span className="text-[10px] px-2 py-0.5 bg-emerald-950/40 border border-emerald-800/30 text-emerald-400 font-semibold rounded-full uppercase tracking-wider">
                                    Generated
                                  </span>
                                )}
                              </div>
                              <h4 className="text-sm font-semibold text-white mb-1.5">{a.title}</h4>
                              <p className="text-xs text-text-muted leading-relaxed mb-6">{a.desc}</p>
                            </div>

                            <button
                              disabled={!!runningAnalysis}
                              onClick={() => handleRunAnalysis(a.type as any)}
                              className={`w-full py-2 px-3 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-all duration-200 ${
                                isRunning 
                                  ? 'bg-violet-950 text-violet-300 cursor-not-allowed border border-violet-800/30'
                                  : hasResult
                                    ? 'bg-zinc-900/80 hover:bg-zinc-800 text-white border border-zinc-800/40'
                                    : 'bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/10 hover:scale-[1.02]'
                              }`}
                            >
                              {isRunning ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Analyzing...
                                </>
                              ) : hasResult ? (
                                'Re-run Analysis'
                              ) : (
                                <>
                                  Generate Report
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* DISPLAY SELECTED ANALYSES */}
                  <div className="space-y-6 pt-4">
                    {/* 1. Summary Report */}
                    {paperDetails.analyses.summary && (
                      <div className="glass p-6 rounded-2xl border border-violet-500/20 bg-[rgba(18,16,28,0.5)]">
                        <h4 className="text-sm font-bold text-violet-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Analysis Report: Objective & Findings
                        </h4>
                        <div className="grid grid-cols-2 gap-6">
                          <div className="space-y-4">
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-1 uppercase tracking-wider">Main Objective</h5>
                              <p className="text-sm text-zinc-200 leading-relaxed">{paperDetails.analyses.summary.main_objective}</p>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-1 uppercase tracking-wider">Overall Conclusion</h5>
                              <p className="text-sm text-zinc-200 leading-relaxed">{paperDetails.analyses.summary.conclusion}</p>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-1 uppercase tracking-wider">Academic Significance</h5>
                              <p className="text-sm text-zinc-200 leading-relaxed">{paperDetails.analyses.summary.significance}</p>
                            </div>
                          </div>
                          <div>
                            <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Key Research Findings</h5>
                            <ul className="space-y-2">
                              {paperDetails.analyses.summary.key_findings.map((f, i) => (
                                <li key={i} className="flex gap-2.5 text-sm text-zinc-200">
                                  <span className="text-violet-400 mt-1 font-bold">•</span>
                                  <span className="leading-relaxed">{f}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 2. Methodology Report */}
                    {paperDetails.analyses.methodology && (
                      <div className="glass p-6 rounded-2xl border border-violet-500/20 bg-[rgba(18,16,28,0.5)]">
                        <h4 className="text-sm font-bold text-violet-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Analysis Report: Methodology Deep-Dive
                        </h4>
                        <p className="text-sm text-zinc-200 leading-relaxed mb-6 border-b border-[rgba(139,92,246,0.1)] pb-4">
                          {paperDetails.analyses.methodology.summary}
                        </p>
                        
                        <div className="grid grid-cols-3 gap-6">
                          <div className="col-span-2">
                            <h5 className="text-xs font-semibold text-white mb-3 uppercase tracking-wider">Key Procedural Steps</h5>
                            <ol className="space-y-3">
                              {paperDetails.analyses.methodology.key_steps.map((s, i) => (
                                <li key={i} className="flex gap-3 text-sm text-zinc-200">
                                  <span className="flex items-center justify-center h-5 w-5 bg-violet-950 border border-violet-800/40 text-violet-400 rounded-lg text-xs font-bold shrink-0 mt-0.5">
                                    {i+1}
                                  </span>
                                  <span className="leading-relaxed">{s}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                          <div className="space-y-5">
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Fundamental Assumptions</h5>
                              <ul className="space-y-2">
                                {paperDetails.analyses.methodology.assumptions.map((a, i) => (
                                  <li key={i} className="flex gap-2 text-sm text-zinc-300">
                                    <span className="text-violet-400 mt-1">•</span>
                                    <span className="leading-relaxed text-xs">{a}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Aforementioned Limitations</h5>
                              <ul className="space-y-2">
                                {paperDetails.analyses.methodology.limitations.map((l, i) => (
                                  <li key={i} className="flex gap-2 text-sm text-zinc-300">
                                    <span className="text-violet-400 mt-1">•</span>
                                    <span className="leading-relaxed text-xs">{l}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. Novelty Report */}
                    {paperDetails.analyses.novelty && (
                      <div className="glass p-6 rounded-2xl border border-violet-500/20 bg-[rgba(18,16,28,0.5)]">
                        <h4 className="text-sm font-bold text-violet-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Analysis Report: Originality & Novelty
                        </h4>
                        
                        <div className="grid grid-cols-4 gap-6">
                          {/* Novelty Score dial */}
                          <div className="flex flex-col items-center justify-center p-4 border border-[rgba(139,92,246,0.15)] rounded-2xl bg-zinc-950/20">
                            <span className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">Novelty Score</span>
                            <div className="relative flex items-center justify-center h-28 w-28">
                              {/* circular progress */}
                              <svg className="w-full h-full transform -rotate-90">
                                <circle cx="56" cy="56" r="48" strokeWidth="8" stroke="rgba(139,92,246,0.1)" fill="transparent" />
                                <circle cx="56" cy="56" r="48" strokeWidth="8" stroke="url(#gradient)" strokeDasharray={301.6} strokeDashoffset={301.6 - (301.6 * paperDetails.analyses.novelty.novelty_score) / 10} strokeLinecap="round" fill="transparent" />
                                <defs>
                                  <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#8b5cf6" />
                                    <stop offset="100%" stopColor="#d946ef" />
                                  </linearGradient>
                                </defs>
                              </svg>
                              <div className="absolute text-center">
                                <span className="text-3xl font-black text-white">{paperDetails.analyses.novelty.novelty_score}</span>
                                <span className="text-xs text-text-muted block mt-[-3px]">/ 10</span>
                              </div>
                            </div>
                          </div>

                          <div className="col-span-3 space-y-4">
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-1 uppercase tracking-wider">Novelty Summary</h5>
                              <p className="text-sm text-zinc-200 leading-relaxed">{paperDetails.analyses.novelty.summary}</p>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-1 uppercase tracking-wider">Score Justification</h5>
                              <p className="text-sm text-zinc-200 leading-relaxed">{paperDetails.analyses.novelty.novelty_justification}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4 pt-2">
                              <div>
                                <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Key Contributions</h5>
                                <ul className="space-y-1.5">
                                  {paperDetails.analyses.novelty.key_contributions.map((c, i) => (
                                    <li key={i} className="flex gap-2 text-xs text-zinc-300">
                                      <span className="text-violet-400">•</span>
                                      <span className="leading-relaxed">{c}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Comparison with Related Work</h5>
                                <ul className="space-y-1.5">
                                  {paperDetails.analyses.novelty.comparisons.map((c, i) => (
                                    <li key={i} className="flex gap-2 text-xs text-zinc-300">
                                      <span className="text-violet-400">•</span>
                                      <span className="leading-relaxed">{c}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 4. Critique Report */}
                    {paperDetails.analyses.critique && (
                      <div className="glass p-6 rounded-2xl border border-violet-500/20 bg-[rgba(18,16,28,0.5)]">
                        <h4 className="text-sm font-bold text-violet-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Analysis Report: Evidence & Critique
                        </h4>
                        
                        <div className="space-y-6">
                          <p className="text-sm text-zinc-200 leading-relaxed">
                            {paperDetails.analyses.critique.summary}
                          </p>
                          
                          <div className="grid grid-cols-2 gap-6 border-t border-[rgba(139,92,246,0.1)] pt-4">
                            <div>
                              <h5 className="text-xs font-semibold text-emerald-400 mb-2 uppercase tracking-wider">Key Strengths</h5>
                              <ul className="space-y-2">
                                {paperDetails.analyses.critique.strengths.map((s, i) => (
                                  <li key={i} className="flex gap-2 text-sm text-zinc-200">
                                    <span className="text-emerald-400 mt-1">•</span>
                                    <span className="leading-relaxed">{s}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-rose-400 mb-2 uppercase tracking-wider">Key Weaknesses</h5>
                              <ul className="space-y-2">
                                {paperDetails.analyses.critique.weaknesses.map((w, i) => (
                                  <li key={i} className="flex gap-2 text-sm text-zinc-200">
                                    <span className="text-rose-400 mt-1">•</span>
                                    <span className="leading-relaxed">{w}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-6 border-t border-[rgba(139,92,246,0.1)] pt-4">
                            <div>
                              <h5 className="text-xs font-semibold text-orange-400 mb-2 uppercase tracking-wider">Methodological Flaws</h5>
                              <ul className="space-y-1.5">
                                {paperDetails.analyses.critique.methodological_flaws.map((f, i) => (
                                  <li key={i} className="flex gap-2 text-xs text-zinc-300">
                                    <span className="text-orange-400">•</span>
                                    <span className="leading-relaxed">{f}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Unaddressed Questions</h5>
                              <ul className="space-y-1.5">
                                {paperDetails.analyses.critique.unaddressed_questions.map((q, i) => (
                                  <li key={i} className="flex gap-2 text-xs text-zinc-300">
                                    <span className="text-violet-400">•</span>
                                    <span className="leading-relaxed">{q}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h5 className="text-xs font-semibold text-white mb-2 uppercase tracking-wider">Evidence Evaluation</h5>
                              <p className="text-xs text-zinc-300 leading-relaxed">
                                {paperDetails.analyses.critique.evidence_evaluation}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* --------------------- TAB: DOCUMENT VIEWER --------------------- */}
              {activeTab === 'document' && (
                <div className="h-full flex overflow-hidden">
                  
                  {/* Left Section List Accordion */}
                  <div className="w-72 border-r border-[rgba(139,92,246,0.15)] bg-zinc-950/30 overflow-y-auto p-4 shrink-0">
                    <h3 className="text-xs font-bold text-text-muted uppercase tracking-wider mb-4 px-2">Document Sections</h3>
                    <div className="space-y-1.5">
                      {paperDetails.structured_data.sections.map((s, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedSectionIndex(idx)}
                          className={`flex items-center gap-2 p-2.5 rounded-lg cursor-pointer transition-all ${
                            selectedSectionIndex === idx
                              ? 'bg-violet-950/30 text-white font-medium border border-violet-800/30 shadow-[0_0_8px_rgba(139,92,246,0.05)]'
                              : 'text-text-muted hover:bg-zinc-900/40 hover:text-zinc-300'
                          }`}
                        >
                          <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${selectedSectionIndex === idx ? 'rotate-90 text-violet-400' : 'text-text-muted/50'}`} />
                          <span className="text-sm truncate select-none">{s.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right Content Section */}
                  <div className="flex-1 flex flex-col overflow-hidden bg-[rgba(9,8,15,0.1)] p-6">
                    <div className="flex-1 overflow-y-auto pr-2 space-y-8">
                      {/* Active Section Text */}
                      {(() => {
                        const sec = paperDetails.structured_data.sections[selectedSectionIndex];
                        if (!sec) return <p className="text-text-muted text-sm">Select a section to view content.</p>;
                        
                        return (
                          <div className="glass p-8 rounded-2xl border-violet-500/10 space-y-4 max-w-4xl">
                            <h3 className="text-2xl font-bold text-white tracking-tight border-b border-[rgba(139,92,246,0.15)] pb-3">
                              {sec.title}
                            </h3>
                            <div className="text-zinc-200 text-base leading-relaxed whitespace-pre-wrap font-serif">
                              {sec.text || "No text content in this section."}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Display Associated Tables in the selected section (or general document tables) */}
                      {paperDetails.structured_data.tables && paperDetails.structured_data.tables.length > 0 && (
                        <div className="space-y-4 max-w-4xl">
                          <h4 className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                            <FileSpreadsheet className="h-4 w-4 text-violet-400" />
                            Extracted Structured Tables ({paperDetails.structured_data.tables.length})
                          </h4>
                          
                          <div className="space-y-6">
                            {paperDetails.structured_data.tables.map((table: TableData) => (
                              <div key={table.id} className="glass p-5 rounded-xl border border-violet-500/10 bg-zinc-950/20">
                                <h5 className="text-xs font-bold text-white mb-3 tracking-wide">{table.caption}</h5>
                                <div className="overflow-x-auto border border-zinc-800/40 rounded-lg">
                                  {/* Simple table renderer for Markdown tables */}
                                  <table className="min-w-full divide-y divide-zinc-800">
                                    <tbody className="divide-y divide-zinc-800 bg-black/10">
                                      {table.markdown.split('\n').filter(l => l.trim().startsWith('|')).map((rowStr, rIdx) => {
                                        const cells = rowStr.split('|').map(c => c.trim()).filter((_, cIdx, arr) => cIdx > 0 && cIdx < arr.length - 1);
                                        // Ignore line separators (like | --- | --- |)
                                        if (cells.every(c => c.startsWith('-'))) return null;
                                        
                                        const isHeader = rIdx === 0;
                                        
                                        return (
                                          <tr key={rIdx} className={isHeader ? 'bg-violet-950/20' : 'hover:bg-zinc-900/10'}>
                                            {cells.map((cell, cIdx) => (
                                              isHeader ? (
                                                <th key={cIdx} className="px-4 py-2.5 text-left text-xs font-bold text-violet-300 uppercase tracking-wider border-r border-zinc-800/60 last:border-r-0">
                                                  {cell}
                                                </th>
                                              ) : (
                                                <td key={cIdx} className="px-4 py-2 text-xs text-zinc-300 border-r border-zinc-800/40 last:border-r-0 whitespace-nowrap">
                                                  {cell}
                                                </td>
                                              )
                                            ))}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              )}

              {/* --------------------- TAB: CHAT INTERFACE --------------------- */}
              {activeTab === 'chat' && (
                <div className="h-full flex flex-col bg-[rgba(9,8,15,0.1)]">
                  {/* Chat logs */}
                  <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {paperDetails.chat_history.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto text-center">
                        <MessageSquare className="h-10 w-10 text-violet-400 mb-3" />
                        <h4 className="text-sm font-semibold text-white mb-1">Context-Aware Paper Discussion</h4>
                        <p className="text-xs text-text-muted mb-6 leading-relaxed">
                          Ask specific details about the paper. The AI will extract relevant sections and tables to build context before answering.
                        </p>
                        
                        {/* Chip suggestions */}
                        <div className="w-full space-y-2">
                          <p className="text-[10px] text-text-muted font-bold uppercase tracking-wider text-left mb-2">Suggested Questions</p>
                          {[
                            "Explain the main methodology in simple terms.",
                            "What are the baseline methods compared in the results?",
                            "List the core assumptions and limitations mentioned.",
                            "Summarize the key mathematical formulations or algorithms."
                          ].map((q, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleChipClick(q)}
                              className="w-full text-left p-2.5 text-xs text-zinc-300 hover:text-white glass hover:border-violet-500/30 rounded-xl transition-all"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      paperDetails.chat_history.map((msg, idx) => (
                        <div 
                          key={idx} 
                          className={`flex gap-4 max-w-3xl ${
                            msg.role === 'user' ? 'ml-auto justify-end' : 'mr-auto justify-start'
                          }`}
                        >
                          {msg.role !== 'user' && (
                            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-lg shadow-violet-500/10">
                              AI
                            </div>
                          )}
                          <div 
                            className={`p-4 rounded-2xl text-sm leading-relaxed ${
                              msg.role === 'user' 
                                ? 'bg-violet-600 text-white rounded-br-none shadow-md shadow-violet-600/10' 
                                : 'glass text-zinc-200 rounded-bl-none border-violet-500/10'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </div>
                      ))
                    )}
                    
                    {sendingChat && (
                      <div className="flex gap-4 max-w-lg mr-auto justify-start items-center">
                        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white text-[10px] font-black shrink-0">
                          AI
                        </div>
                        <div className="glass p-3 rounded-2xl rounded-bl-none flex items-center gap-2">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
                          <span className="text-xs text-text-muted">Fetching context & generating reply...</span>
                        </div>
                      </div>
                    )}
                    {chatError && (
                      <div className="p-2.5 bg-red-950/20 border border-red-800/30 text-xs text-red-300 rounded-xl max-w-sm mx-auto text-center">
                        {chatError}
                      </div>
                    )}
                    <div ref={chatBottomRef} />
                  </div>

                  {/* Chat input box */}
                  <form onSubmit={handleSendChat} className="p-4 border-t border-[rgba(139,92,246,0.15)] bg-[rgba(12,11,18,0.7)] flex gap-3">
                    <input
                      type="text"
                      value={chatMessage}
                      onChange={(e) => setChatMessage(e.target.value)}
                      placeholder="Ask a question about this paper..."
                      className="flex-1 bg-zinc-950/40 border border-[rgba(139,92,246,0.15)] focus:border-violet-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-text-muted/60 focus:outline-none transition-colors"
                    />
                    <button
                      type="submit"
                      disabled={sendingChat || !chatMessage.trim()}
                      className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-violet-950/40 disabled:text-violet-300/40 disabled:scale-100 rounded-xl text-sm font-semibold text-white shadow-lg shadow-violet-500/10 hover:scale-[1.02] transition-all flex items-center gap-1.5"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

            </div>
          </>
        )}
      </main>
    </div>
  );
}
