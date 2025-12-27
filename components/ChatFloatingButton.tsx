import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { chatService, ChatUser } from '../services/chatService';

interface ChatFloatingButtonProps {
  onOpenChat: () => void;
  unreadCount: number;
}

export const ChatFloatingButton: React.FC<ChatFloatingButtonProps> = ({ onOpenChat, unreadCount }) => {
  const [isOnline, setIsOnline] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<ChatUser[]>([]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    // Configurar serviço de chat
    chatService.setCurrentUser(user);
    
    // Atualizar presença para online
    const setupPresence = async () => {
      await chatService.updateUserPresence(true);
      setIsOnline(true);
      
      // Buscar usuários online
      const users = await chatService.getOnlineUsers();
      console.log('Usuários online encontrados:', users);
      setOnlineUsers(users);
    };

    setupPresence();

    // Inscrever-se em mudanças de presença
    const presenceSubscription = chatService.subscribeToPresence((user) => {
      console.log('Mudança de presença recebida:', user);
      setOnlineUsers(prev => {
        const index = prev.findIndex(u => u.id === user.id);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = user;
          return updated;
        } else {
          return [...prev, user];
        }
      });
    });

    return () => {
      presenceSubscription?.unsubscribe();
      chatService.updateUserPresence(false);
    };
  }, [user]);

  const onlineCount = onlineUsers.filter(u => u.isOnline).length;

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Badge de usuários online */}
      <div className="absolute -top-2 -left-2 bg-green-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow-lg">
        {onlineCount}
      </div>
      
      {/* Badge de mensagens não lidas */}
      {unreadCount > 0 && (
        <div className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow-lg">
          {unreadCount}
        </div>
      )}

      {/* Botão flutuante principal */}
      <button
        onClick={onOpenChat}
        className="w-16 h-16 bg-red-600 hover:bg-red-700 rounded-full shadow-2xl flex items-center justify-center transition-all duration-300 hover:scale-110"
        title="Chat Interno"
      >
        <div className="relative">
          {/* Ícone de chat */}
          <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z"/>
          </svg>
          
          {/* Indicador de status online */}
          <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-white ${
            isOnline ? 'bg-green-500' : 'bg-gray-400'
          }`} />
        </div>
      </button>

      {/* Tooltip com informações */}
      <div className="absolute bottom-full right-0 mb-2 w-64 bg-white rounded-lg shadow-xl p-3 opacity-0 hover:opacity-100 transition-opacity duration-300 pointer-events-none">
        <div className="text-sm font-semibold text-gray-800 mb-2">Chat Interno</div>
        <div className="text-xs text-gray-600">
          {isOnline ? (
            <span className="text-green-600 font-medium">• Online</span>
          ) : (
            <span className="text-gray-500">• Offline</span>
          )}
          {unreadCount > 0 && (
            <span className="ml-2 text-red-600 font-medium">
              {unreadCount} mensagem{unreadCount !== 1 ? 's' : ''} não lida{unreadCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="text-xs text-gray-500 mt-1">
          {onlineCount} usuário{onlineCount !== 1 ? 's' : ''} online
        </div>
      </div>
    </div>
  );
};