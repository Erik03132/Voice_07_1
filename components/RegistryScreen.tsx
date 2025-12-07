import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2, FileText, Image, Mic, File, Sparkles, Download, ExternalLink } from 'lucide-react';
import { getNotes, deleteNote } from '../services/storageService';
import { analyzeFile, analyzeText } from '../services/geminiService';
import { Note, NoteType } from '../types';

const RegistryScreen: React.FC = () => {
  const navigate = useNavigate();
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    loadNotes();
  }, []);

  const loadNotes = async () => {
    const data = await getNotes();
    setNotes(data);
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm("Delete this note?")) {
        await deleteNote(id);
        if (selectedNote?.id === id) setSelectedNote(null);
        loadNotes();
    }
  };

  const handleAnalyze = async () => {
    if (!selectedNote) return;
    setIsAnalyzing(true);
    setAnalysis(null);
    try {
        let result = "";
        
        // Strategy: Analyze File if it exists and is File/Image type
        if (selectedNote.fileUrl && (selectedNote.type === NoteType.FILE || selectedNote.type === NoteType.IMAGE)) {
            result = await analyzeFile(selectedNote.fileUrl);
        } 
        // Strategy: Analyze Text Content for Audio (Transcription) or Text Notes
        else if (selectedNote.content) {
            result = await analyzeText(selectedNote.content);
        } else {
            result = "No content to analyze.";
        }
        
        setAnalysis(result);
    } catch (e) {
        setAnalysis("Failed to analyze content.");
    } finally {
        setIsAnalyzing(false);
    }
  };

  const getIcon = (type: NoteType) => {
    switch (type) {
        case NoteType.IMAGE: return <Image size={18} className="text-blue-400" />;
        case NoteType.AUDIO: return <Mic size={18} className="text-red-400" />;
        case NoteType.TEXT: return <FileText size={18} className="text-green-400" />;
        default: return <File size={18} className="text-gray-400" />;
    }
  };

  const openModal = (note: Note) => {
    setSelectedNote(note);
    setAnalysis(null);
    setIsAnalyzing(false);
  };

  return (
    <div className="flex flex-col h-screen bg-background text-white p-6 relative">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => navigate('/')} className="p-2 rounded-full bg-surface hover:bg-white/10">
            <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-light">Notes Registry</h1>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pb-20">
        {notes.length === 0 ? (
            <p className="text-center text-white/30 mt-20">No notes yet.</p>
        ) : (
            notes.map(note => (
                <div 
                    key={note.id} 
                    onClick={() => openModal(note)}
                    className="bg-surface rounded-xl p-4 border border-white/5 flex items-center gap-4 active:bg-white/5 transition-colors cursor-pointer"
                >
                    <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center shrink-0">
                        {getIcon(note.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{note.title || "Untitled"}</h3>
                        <p className="text-xs text-white/50 truncate">
                            {new Date(note.createdAt).toLocaleDateString()} • {note.content ? note.content.substring(0, 30) : "No content"}...
                        </p>
                    </div>
                    <button onClick={(e) => handleDelete(e, note.id)} className="p-2 text-white/30 hover:text-red-500">
                        <Trash2 size={18} />
                    </button>
                </div>
            ))
        )}
      </div>

      {/* Detail Modal */}
      {selectedNote && (
        <div className="absolute inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-6">
            <div className="bg-surface w-full max-w-md rounded-2xl p-6 border border-white/10 shadow-2xl relative flex flex-col max-h-[90vh]">
                <button 
                    onClick={() => setSelectedNote(null)}
                    className="absolute top-4 right-4 text-white/50 hover:text-white"
                >
                    ✕
                </button>
                <div className="mb-4 flex items-center gap-2">
                     {getIcon(selectedNote.type)}
                     <span className="text-sm text-white/50 uppercase tracking-widest">{selectedNote.type}</span>
                </div>
                <h2 className="text-xl font-bold mb-4">{selectedNote.title}</h2>
                
                <div className="overflow-y-auto flex-1 space-y-6 pr-2">
                    {/* Main Content Area */}
                    <div className="bg-white/5 rounded-xl p-4 border border-white/5">
                        <p className="text-xs text-white/40 mb-2 uppercase tracking-wide">
                            {selectedNote.type === NoteType.AUDIO ? "Transcription" : "Content"}
                        </p>
                        <p className="text-white/80 leading-relaxed whitespace-pre-wrap">
                            {selectedNote.content || "No text content available."}
                        </p>
                    </div>
                    
                    {/* Visual/Audio Attachments */}
                    {selectedNote.type === NoteType.IMAGE && selectedNote.fileUrl && (
                        <img src={selectedNote.fileUrl} alt="Note attachment" className="rounded-lg w-full border border-white/5" />
                    )}
                    
                    {selectedNote.type === NoteType.AUDIO && selectedNote.fileUrl && (
                        <div className="p-3 bg-white/5 rounded-lg border border-white/5">
                            <p className="text-xs text-white/40 mb-2 uppercase tracking-wide">Audio Recording</p>
                            <audio controls src={selectedNote.fileUrl} className="w-full h-8 opacity-80" />
                        </div>
                    )}

                    {/* Actions */}
                     <div className="space-y-4 pt-2">
                        <div className="flex gap-3">
                            <button 
                                onClick={handleAnalyze} 
                                disabled={isAnalyzing || (!selectedNote.content && !selectedNote.fileUrl)}
                                className="flex-1 py-3 px-4 bg-primary/10 border border-primary/50 text-primary rounded-xl flex items-center justify-center gap-2 hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isAnalyzing ? (
                                    <span className="animate-pulse">Thinking...</span>
                                ) : (
                                    <>
                                        <Sparkles size={18} />
                                        <span>Read with AI</span>
                                    </>
                                )}
                            </button>
                            
                            {selectedNote.fileUrl && (
                                <a 
                                    href={selectedNote.fileUrl} 
                                    download={selectedNote.title}
                                    className="py-3 px-4 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center gap-2 hover:bg-white/10 transition-colors text-white/70"
                                >
                                    <Download size={18} />
                                </a>
                            )}
                        </div>

                        {/* Analysis Result */}
                        {analysis && (
                            <div className="bg-white/5 rounded-xl p-4 border border-white/5 animate-in fade-in slide-in-from-bottom-2">
                                <h4 className="text-sm text-primary mb-2 font-medium flex items-center gap-2">
                                    <Sparkles size={14} /> AI Analysis
                                </h4>
                                <p className="text-sm text-white/80 leading-relaxed whitespace-pre-wrap">{analysis}</p>
                            </div>
                        )}
                     </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default RegistryScreen;