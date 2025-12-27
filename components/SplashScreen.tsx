
import React from 'react';
import samuLogo from '../assets/Samu192.png';

const SplashScreen: React.FC = () => {
  return (
    <div className="fixed inset-0 red-gradient flex flex-col items-center justify-center z-50 overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-white/10 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-black/10 rounded-full blur-3xl"></div>
      </div>
      
      <div className="relative flex flex-col items-center">
        <div className="mb-10 transform transition-all duration-1000 scale-100 hover:scale-105">
          <img 
            src={samuLogo} 
            alt="SAMU 192" 
            className="w-64 h-64 object-contain"
          />
        </div>
        
        <div className="text-center space-y-2">
          <h1 className="text-5xl font-extrabold text-white tracking-tight">
            SAMU <span className="font-light opacity-80">192</span>
          </h1>
          <p className="text-white/60 font-semibold tracking-[0.3em] uppercase text-xs">
            Sistema Único de Saúde
          </p>
        </div>
      </div>

      <div className="absolute bottom-16 flex flex-col items-center">
        <div className="flex space-x-2">
          <div className="w-2 h-2 bg-white rounded-full animate-bounce" style={{ animationDelay: '0s' }}></div>
          <div className="w-2 h-2 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
          <div className="w-2 h-2 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;
