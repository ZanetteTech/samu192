import React, { useState, useEffect } from 'react';

interface InactivityOverlayProps {
  timeoutMs?: number;
}

const InactivityOverlay: React.FC<InactivityOverlayProps> = ({ timeoutMs = 60000 }) => {
  const [isInactive, setIsInactive] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    const resetTimer = () => {
      if (isInactive) setIsInactive(false);
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => setIsInactive(true), timeoutMs);
    };

    // Event listeners for activity
    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('mousedown', resetTimer);
    window.addEventListener('keypress', resetTimer);
    window.addEventListener('touchstart', resetTimer);
    window.addEventListener('scroll', resetTimer);

    // Initial timer
    timeoutId = setTimeout(() => setIsInactive(true), timeoutMs);

    return () => {
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('mousedown', resetTimer);
      window.removeEventListener('keypress', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
      window.removeEventListener('scroll', resetTimer);
      clearTimeout(timeoutId);
    };
  }, [isInactive, timeoutMs]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!isInactive) return null;

  return (
    <div 
      onClick={() => setIsInactive(false)}
      className="fixed inset-0 z-[1000] bg-[#990000]/80 backdrop-blur-md flex flex-col items-center justify-center text-white cursor-pointer animate-in fade-in duration-700"
    >
      <div className="text-center space-y-8">
        <div className="flex items-center justify-center mx-auto mb-12">
          <div className="relative">
            <div className="absolute inset-0 bg-white/20 blur-3xl rounded-full"></div>
            <img 
              src="/Samu192.png" 
              alt="SAMU 192" 
              className="w-48 h-48 object-contain drop-shadow-[0_0_30px_rgba(255,255,255,0.4)] relative z-10"
            />
          </div>
        </div>
        
        <div className="space-y-4">
          <h2 className="text-3xl font-black uppercase tracking-[0.2em] text-white">
            Toque aqui para iniciar
          </h2>
          <div className="w-24 h-1 bg-white/50 mx-auto rounded-full"></div>
        </div>

        <div className="space-y-3 pt-12 border-t border-white/20">
          <p className="text-xl font-medium text-red-100 uppercase tracking-[0.3em]">
            {currentTime.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
          </p>
          <p className="text-8xl font-black tabular-nums tracking-tighter text-white">
            {currentTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>
    </div>
  );
};

export default InactivityOverlay;
