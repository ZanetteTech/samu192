import React, { useState } from 'react';
import { ChatFloatingButton } from './ChatFloatingButton';
import { ChatInterface } from './ChatInterface';

interface DashboardWithChatProps {
  children: React.ReactNode;
}

export const DashboardWithChat: React.FC<DashboardWithChatProps> = ({ children }) => {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const handleOpenChat = () => {
    setIsChatOpen(true);
    setUnreadCount(0); // Resetar contador quando abrir o chat
  };

  const handleCloseChat = () => {
    setIsChatOpen(false);
  };

  return (
    <div className="relative">
      {children}
      
      {/* Botão flutuante do chat */}
      <ChatFloatingButton 
        onOpenChat={handleOpenChat} 
        unreadCount={unreadCount} 
      />
      
      {/* Interface do chat */}
      <ChatInterface 
        isOpen={isChatOpen} 
        onClose={handleCloseChat} 
      />
    </div>
  );
};