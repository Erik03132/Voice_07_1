import React from 'react';

interface VisualizerProps {
  isActive: boolean;
  isSpeaking: boolean;
  userAudioLevel?: number; // 0.0 to 1.0 (approx)
}

const Visualizer: React.FC<VisualizerProps> = ({ isActive, isSpeaking, userAudioLevel = 0 }) => {
  // Scale factor for user voice
  const userScale = 1 + Math.min(userAudioLevel * 5, 1.5); 

  if (!isActive) {
    return (
        <div className="w-32 h-32 rounded-full bg-secondary flex items-center justify-center opacity-50">
            <div className="w-4 h-4 bg-gray-500 rounded-full"></div>
        </div>
    );
  }

  return (
    <div className="relative flex items-center justify-center w-48 h-48">
      {/* Outer Glow - Reacts to user volume */}
      <div 
        className={`absolute inset-0 rounded-full bg-primary blur-2xl opacity-20 transition-transform duration-75`}
        style={{ transform: `scale(${userScale})` }}
      ></div>
      
      {/* Ripple Effects */}
      <div className={`absolute w-full h-full rounded-full border border-primary/30 ${isActive && !isSpeaking ? 'animate-ping' : ''}`} style={{ animationDuration: '2s' }}></div>
      <div className={`absolute w-3/4 h-3/4 rounded-full border border-primary/40 ${isActive && !isSpeaking ? 'animate-ping' : ''}`} style={{ animationDuration: '2s', animationDelay: '0.5s' }}></div>
      
      {/* Core Button - Reacts to AI speaking */}
      <div className={`z-10 w-24 h-24 rounded-full bg-gradient-to-br from-red-600 to-red-900 shadow-[0_0_30px_rgba(239,68,68,0.5)] flex items-center justify-center transition-transform duration-200 ${isSpeaking ? 'scale-110' : 'scale-100'}`}>
         {/* Mic Icon */}
         <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
            <line x1="12" y1="19" x2="12" y2="23"></line>
            <line x1="8" y1="23" x2="16" y2="23"></line>
         </svg>
      </div>
    </div>
  );
};

export default Visualizer;