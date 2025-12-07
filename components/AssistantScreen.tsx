import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, Image as ImageIcon, FileAudio, List, Search, StopCircle } from 'lucide-react';
import { LiveClient, searchGrounding, transcribeAudio, generateNoteTitle } from '../services/geminiService';
import { saveNote, uploadFile, saveDialog } from '../services/storageService';
import { NoteType, DialogSession } from '../types';
import Visualizer from './Visualizer';

const AssistantScreen: React.FC = () => {
  const navigate = useNavigate();
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [userAudioLevel, setUserAudioLevel] = useState(0);
  const [transcription, setTranscription] = useState('');
  const [status, setStatus] = useState('Tap to speak');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{text: string, sources: any[]} | null>(null);

  // Voice Note Recording State
  const [isRecordingNote, setIsRecordingNote] = useState(false);
  const noteRecorderRef = useRef<MediaRecorder | null>(null);
  const noteChunksRef = useRef<Blob[]>([]);

  // Live API Session State
  const liveClientRef = useRef<LiveClient | null>(null);
  const currentSessionRef = useRef<DialogSession | null>(null);

  // Auto-save Interval
  useEffect(() => {
    const interval = setInterval(() => {
        if (isLiveActive && currentSessionRef.current && currentSessionRef.current.messages.length > 0) {
            // Background save
            saveDialog(currentSessionRef.current).catch(err => console.error("Auto-save failed", err));
        }
    }, 4000); // Save every 4 seconds if active

    return () => clearInterval(interval);
  }, [isLiveActive]);

  // --- Live API Handlers ---

  const toggleLive = async () => {
    // If recording a note, don't allow live toggle
    if (isRecordingNote) return;

    if (isLiveActive) {
      if (currentSessionRef.current) {
        await saveDialog(currentSessionRef.current);
      }
      liveClientRef.current?.disconnect();
      setIsLiveActive(false);
      setUserAudioLevel(0);
      setStatus('Tap to speak');
      setTranscription('');
      currentSessionRef.current = null;
    } else {
      try {
        setStatus('Connecting...');
        const client = new LiveClient();
        
        // Initialize new session
        const sessionId = Date.now().toString();
        currentSessionRef.current = {
            id: sessionId,
            title: 'New Conversation',
            messages: [],
            createdAt: Date.now(),
            lastUpdated: Date.now()
        };

        client.onMessageUpdate = (role, text, isFinal) => {
            setTranscription(text); // Show current active text
            
            if (isFinal && currentSessionRef.current) {
                const session = currentSessionRef.current;
                
                // Add to history
                session.messages.push({
                    id: `${role}-${Date.now()}`,
                    role: role,
                    text: text,
                    timestamp: Date.now()
                });
                session.lastUpdated = Date.now();

                // Generate title from first user message
                if (session.messages.length === 1 && role === 'user') {
                    session.title = text.length > 40 ? text.substring(0, 40) + '...' : text;
                }
            }
        };

        client.onResponsePlaying = (playing) => setIsAiSpeaking(playing);
        client.onVolumeUpdate = (level) => setUserAudioLevel(level);
        
        await client.connect();
        liveClientRef.current = client;
        setIsLiveActive(true);
        setStatus('Listening...');
      } catch (e) {
        console.error(e);
        setStatus('Connection failed');
      }
    }
  };

  useEffect(() => {
    return () => {
      if (liveClientRef.current) {
         if (currentSessionRef.current) saveDialog(currentSessionRef.current);
         liveClientRef.current.disconnect();
      }
      if (noteRecorderRef.current && noteRecorderRef.current.state === 'recording') {
        noteRecorderRef.current.stop();
      }
    };
  }, []);

  // --- Search Handler ---

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    setStatus('Searching Google...');
    try {
        const result = await searchGrounding(searchQuery);
        setSearchResults(result);
        setTranscription(result.text);

        // Save to History (Dialogs)
        const newSession: DialogSession = {
            id: Date.now().toString(),
            title: searchQuery,
            messages: [
                { id: `u-${Date.now()}`, role: 'user', text: searchQuery, timestamp: Date.now() },
                { id: `m-${Date.now()}`, role: 'model', text: result.text, timestamp: Date.now() }
            ],
            createdAt: Date.now(),
            lastUpdated: Date.now()
        };
        await saveDialog(newSession);

    } catch (e) {
        setTranscription("Sorry, I couldn't search for that.");
    } finally {
        setIsSearching(false);
        setStatus('Tap to speak');
    }
  };

  // --- File/Note Handlers ---

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('Uploading...');
    try {
        const base64 = await uploadFile(file);
        const title = file.name;
        await saveNote({
            id: Date.now().toString(),
            type: file.type.startsWith('image') ? NoteType.IMAGE : NoteType.FILE,
            title,
            content: "Uploaded file",
            fileUrl: base64,
            createdAt: Date.now()
        });
        setStatus('Saved to Registry');
        setTimeout(() => setStatus('Tap to speak'), 2000);
    } catch (err) {
        setStatus('Error uploading');
    }
  };

  // --- Real Voice Note Handler ---
  
  const handleRecordVoiceNote = async () => {
    // If Live API is active, stop it first
    if (isLiveActive) {
        await toggleLive();
    }

    if (isRecordingNote) {
        // STOP RECORDING
        if (noteRecorderRef.current && noteRecorderRef.current.state === 'recording') {
            noteRecorderRef.current.stop();
        }
    } else {
        // START RECORDING
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
            const recorder = new MediaRecorder(stream, { mimeType });
            
            noteRecorderRef.current = recorder;
            noteChunksRef.current = [];

            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    noteChunksRef.current.push(event.data);
                }
            };

            recorder.onstop = async () => {
                const audioBlob = new Blob(noteChunksRef.current, { type: mimeType });
                // Clean up stream
                stream.getTracks().forEach(track => track.stop());
                
                setStatus('Processing Audio...');
                setIsRecordingNote(false);

                // Convert blob to base64
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = async () => {
                    const base64String = (reader.result as string).split(',')[1];
                    const dataUrl = reader.result as string; // This includes data:mime;base64,...

                    try {
                        setStatus('Transcribing...');
                        const text = await transcribeAudio(base64String, mimeType);
                        
                        setStatus('Generating Title...');
                        const title = await generateNoteTitle(text);

                        await saveNote({
                            id: Date.now().toString(),
                            type: NoteType.AUDIO,
                            title,
                            content: text,
                            fileUrl: dataUrl, // Save the full data URL for playback
                            createdAt: Date.now()
                        });

                        setStatus('Note Saved');
                        setTranscription(`Note saved: "${title}"`);
                    } catch (err) {
                        console.error(err);
                        setStatus('Failed to transcribe');
                    } finally {
                         setTimeout(() => setStatus('Tap to speak'), 3000);
                    }
                };
            };

            recorder.start();
            setIsRecordingNote(true);
            setStatus('Recording Note... Tap to stop');
        } catch (err) {
            console.error('Error accessing microphone:', err);
            setStatus('Microphone access denied');
        }
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background text-white relative overflow-hidden">
      {/* Background Ambience */}
      <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full blur-[100px] pointer-events-none transition-colors duration-500 ${isRecordingNote ? 'bg-orange-900/30' : 'bg-red-900/20'}`}></div>

      {/* Header */}
      <div className="z-10 p-6 flex justify-between items-center">
        <h1 className="text-2xl font-light tracking-wide">Nova</h1>
        <button onClick={() => navigate('/history')} className="text-white/60 hover:text-white">
            <List size={24} />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center z-10 px-6 space-y-8">
        
        {/* Status & Transcription */}
        <div className="text-center space-y-4 max-w-md w-full min-h-[100px]">
            <p className={`text-sm uppercase tracking-widest transition-colors ${isRecordingNote ? 'text-orange-400 animate-pulse' : 'text-white/50'}`}>
                {status}
            </p>
            <p className="text-xl font-light leading-relaxed transition-all duration-300">
                {transcription || "How can I help you today?"}
            </p>
            {searchResults?.sources && searchResults.sources.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 mt-2">
                    {searchResults.sources.map((chunk, i) => (
                        chunk.web?.uri ? (
                            <a key={i} href={chunk.web.uri} target="_blank" rel="noreferrer" className="text-xs text-primary border border-primary/30 px-2 py-1 rounded-full hover:bg-primary/10">
                                {chunk.web.title || "Source"}
                            </a>
                        ) : null
                    ))}
                </div>
            )}
        </div>

        {/* Visualizer / Mic Trigger */}
        <div onClick={toggleLive} className={`cursor-pointer transition-transform active:scale-95 ${isRecordingNote ? 'opacity-30 pointer-events-none' : 'opacity-100'}`}>
            <Visualizer isActive={isLiveActive} isSpeaking={isAiSpeaking} userAudioLevel={userAudioLevel} />
        </div>

        {/* Search Input (Fallback) */}
        {!isLiveActive && !isRecordingNote && (
             <div className="w-full max-w-xs relative">
                <input 
                    type="text" 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Ask Google..."
                    className="w-full bg-surface border border-white/10 rounded-full py-3 px-4 pr-10 text-sm focus:outline-none focus:border-primary/50 transition-colors"
                />
                <button onClick={handleSearch} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-primary">
                    <Search size={18} />
                </button>
             </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="z-10 p-6 pb-8">
        <div className="grid grid-cols-4 gap-4 bg-surface/50 backdrop-blur-md p-4 rounded-2xl border border-white/5">
            {/* Upload File */}
            <label className="flex flex-col items-center gap-2 cursor-pointer group">
                <input type="file" className="hidden" onChange={handleFileUpload} disabled={isRecordingNote} />
                <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <div className="w-5 h-5 border-2 border-white/60 rounded-sm"></div> {/* File icon substitute */}
                </div>
                <span className="text-[10px] text-white/60">Upload</span>
            </label>

            {/* Image (Camera) */}
            <label className="flex flex-col items-center gap-2 cursor-pointer group">
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileUpload} disabled={isRecordingNote} />
                <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <ImageIcon size={20} className="text-white/60" />
                </div>
                <span className="text-[10px] text-white/60">Camera</span>
            </label>

            {/* Voice Note (Toggle) */}
            <button onClick={handleRecordVoiceNote} className="flex flex-col items-center gap-2 group">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${isRecordingNote ? 'bg-orange-500 text-white animate-pulse' : 'bg-white/5 group-hover:bg-primary/20 text-white/60'}`}>
                    {isRecordingNote ? <StopCircle size={20} /> : <Mic size={20} />}
                </div>
                <span className={`text-[10px] ${isRecordingNote ? 'text-orange-400' : 'text-white/60'}`}>
                    {isRecordingNote ? 'Stop' : 'Note'}
                </span>
            </button>

            {/* Registry */}
            <button onClick={() => navigate('/registry')} disabled={isRecordingNote} className="flex flex-col items-center gap-2 group">
                <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <List size={20} className="text-white/60" />
                </div>
                <span className="text-[10px] text-white/60">Registry</span>
            </button>
        </div>
      </div>
    </div>
  );
};

export default AssistantScreen;