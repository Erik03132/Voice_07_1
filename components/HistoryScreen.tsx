import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Trash2 } from 'lucide-react';
import { getDialogs, deleteDialog } from '../services/storageService';
import { DialogSession } from '../types';

const HistoryScreen: React.FC = () => {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<DialogSession[]>([]);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    const data = await getDialogs();
    setSessions(data);
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm("Delete this conversation history?")) {
        // Optimistic update for better UX
        setSessions(prev => prev.filter(s => s.id !== id));
        await deleteDialog(id);
        // Reload to ensure sync
        loadSessions();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background text-white p-6">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => navigate('/')} className="p-2 rounded-full bg-surface hover:bg-white/10">
            <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-light">Q&A History</h1>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4">
        {sessions.length === 0 ? (
            <p className="text-center text-white/30 mt-20">No conversation history yet.</p>
        ) : (
            sessions.map(session => (
                <div key={session.id} className="bg-surface rounded-xl p-4 border border-white/5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center shrink-0">
                        <MessageSquare size={18} className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{session.title}</h3>
                        <p className="text-xs text-white/50">
                            {new Date(session.createdAt).toLocaleDateString()} • {session.messages.length} messages
                        </p>
                    </div>
                    <button onClick={(e) => handleDelete(e, session.id)} className="p-2 text-white/30 hover:text-red-500 transition-colors">
                        <Trash2 size={18} />
                    </button>
                </div>
            ))
        )}
      </div>
      
      <div className="mt-4 text-center text-xs text-white/20">
         History is mostly populated when using text-based Search.
      </div>
    </div>
  );
};

export default HistoryScreen;