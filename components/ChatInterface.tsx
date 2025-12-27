import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { chatService, ChatUser, ChatRoom, ChatMessage } from '../services/chatService';

interface ChatInterfaceProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState<'contacts' | 'chat'>('contacts');
  const [onlineUsers, setOnlineUsers] = useState<ChatUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [currentRoom, setCurrentRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;

    chatService.setCurrentUser(user);
    loadOnlineUsers();
    subscribeToPresence();

    return () => {
      chatService.unsubscribeAll();
    };
  }, [user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadOnlineUsers = async () => {
    try {
      const users = await chatService.getOnlineUsers();
      setOnlineUsers(users.filter(u => u.id !== user?.id));
    } catch (error) {
      console.error('Erro ao carregar usuários:', error);
    }
  };

  const subscribeToPresence = () => {
    chatService.subscribeToPresence((updatedUser) => {
      if (updatedUser.id === user?.id) return;
      
      setOnlineUsers(prev => {
        const index = prev.findIndex(u => u.id === updatedUser.id);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = updatedUser;
          return updated;
        } else {
          return [...prev, updatedUser];
        }
      });
    });
  };

  const startChat = async (otherUser: ChatUser) => {
    setIsLoading(true);
    try {
      const room = await chatService.createDirectRoom(
        otherUser.id,
        otherUser.name,
        otherUser.role
      );

      if (room) {
        setCurrentRoom(room);
        setSelectedUser(otherUser);
        setActiveView('chat');
        await loadRoomMessages(room.id);
        subscribeToRoomMessages(room.id);
      }
    } catch (error) {
      console.error('Erro ao iniciar chat:', error);
    }
    setIsLoading(false);
  };

  const loadRoomMessages = async (roomId: string) => {
    try {
      const roomMessages = await chatService.getRoomMessages(roomId);
      setMessages(roomMessages);
    } catch (error) {
      console.error('Erro ao carregar mensagens:', error);
    }
  };

  const subscribeToRoomMessages = (roomId: string) => {
    chatService.subscribeToRoomMessages(roomId, (newMessage) => {
      setMessages(prev => [...prev, newMessage]);
    });
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !currentRoom || !user) return;

    try {
      await chatService.sendMessage(currentRoom.id, newMessage.trim());
      setNewMessage('');
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl h-[90vh] flex overflow-hidden border border-gray-200 font-sans">
        
        {/* Sidebar / Contacts List */}
        <div className={`w-80 bg-[#1a1d21] flex flex-col border-r border-gray-700 ${activeView === 'chat' ? 'hidden md:flex' : 'flex w-full'}`}>
           {/* Sidebar Header */}
           <div className="p-4 border-b border-gray-700 flex justify-between items-center">
             <h2 className="text-white font-bold text-lg tracking-tight">SAMU 192</h2>
             <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
               <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
             </button>
           </div>
           
           {/* Channel/User List */}
           <div className="flex-1 overflow-y-auto custom-scrollbar">
             <div className="px-4 py-6">
                <div className="mb-6">
                  <h3 className="flex items-center justify-between text-gray-400 text-xs font-semibold uppercase tracking-wider mb-2 hover:text-gray-200 cursor-pointer group">
                    <span>Canais</span>
                    <span className="hidden group-hover:block">+</span>
                  </h3>
                  <div className="space-y-1">
                    <div className="flex items-center px-2 py-1 bg-[#1164A3] text-white rounded cursor-pointer">
                      <span className="mr-2 text-gray-300">#</span> geral
                    </div>
                    <div className="flex items-center px-2 py-1 text-gray-400 hover:bg-[#350d36] rounded cursor-pointer">
                      <span className="mr-2 text-gray-500">#</span> avisos
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="flex items-center justify-between text-gray-400 text-xs font-semibold uppercase tracking-wider mb-2">
                    <span>Mensagens Diretas</span>
                  </h3>
                  <div className="space-y-1">
                    {onlineUsers.map(user => (
                      <div
                        key={user.id}
                        onClick={() => startChat(user)}
                        className={`flex items-center px-2 py-1.5 rounded cursor-pointer group transition-colors ${
                          selectedUser?.id === user.id ? 'bg-[#1164A3] text-white' : 'text-gray-400 hover:bg-gray-800'
                        }`}
                      >
                        <div className="relative mr-3">
                          <div className={`w-3 h-3 rounded-full border-2 border-[#1a1d21] ${user.isOnline ? 'bg-green-500' : 'bg-gray-500'}`}></div>
                        </div>
                        <span className={`truncate ${user.isOnline ? 'text-gray-300' : 'text-gray-500'}`}>{user.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
             </div>
           </div>
        </div>

        {/* Chat Area */}
        <div className={`flex-1 flex flex-col bg-white ${activeView === 'contacts' ? 'hidden md:flex' : 'flex'}`}>
          {activeView === 'contacts' && !currentRoom ? (
             <div className="flex-1 flex items-center justify-center text-gray-500 flex-col gap-4 relative">
                <button 
                  onClick={onClose} 
                  className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors hidden md:block"
                  title="Fechar Chat"
                >
                   <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>

                <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center">
                   <span className="text-4xl">👋</span>
                </div>
                <p>Selecione uma conversa para começar</p>
                <button onClick={onClose} className="md:hidden text-blue-600 font-medium">Voltar</button>
             </div>
          ) : (
             <>
               {/* Chat Header */}
               <div className="h-16 border-b border-gray-200 flex items-center justify-between px-6 bg-white shrink-0">
                 <div className="flex items-center gap-2">
                   <button 
                     onClick={() => {
                        setActiveView('contacts');
                        setCurrentRoom(null);
                     }}
                     className="md:hidden mr-2 text-gray-500"
                   >
                     ←
                   </button>
                   <div className="font-bold text-gray-900 flex items-center gap-2">
                     <span className="text-gray-400 font-normal">#</span> 
                     {selectedUser?.name || 'geral'}
                   </div>
                   {selectedUser && (
                      <div className={`w-2 h-2 rounded-full ${selectedUser.isOnline ? 'bg-green-500' : 'bg-gray-300'}`}></div>
                   )}
                 </div>
                 
                 <div className="flex items-center gap-4 text-gray-500">
                    <div className="flex -space-x-2">
                       {/* Avatars placeholder */}
                       <div className="w-6 h-6 rounded bg-gray-200 border-2 border-white"></div>
                       <div className="w-6 h-6 rounded bg-gray-300 border-2 border-white"></div>
                       <div className="w-6 h-6 rounded bg-gray-400 border-2 border-white flex items-center justify-center text-[10px] text-white font-bold">253</div>
                    </div>
                    <button onClick={onClose} className="hover:bg-gray-100 p-2 rounded text-gray-400 hover:text-gray-600 transition-colors">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                 </div>
               </div>

               {/* Messages Area */}
               <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2 custom-scrollbar">
                 {messages.length === 0 ? (
                    <div className="mt-10 px-4">
                       <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mb-4">
                          <span className="text-2xl font-bold text-gray-400">#</span>
                       </div>
                       <h1 className="text-2xl font-bold text-gray-900 mb-2">Bem-vindo ao canal #{selectedUser?.name || 'chat'}</h1>
                       <p className="text-gray-600">Este é o início da sua conversa com <span className="font-medium bg-blue-50 text-blue-700 px-1 rounded">@{selectedUser?.name}</span>.</p>
                    </div>
                 ) : (
                    messages.map((message, index) => {
                       const isSequential = index > 0 && messages[index - 1].senderId === message.senderId && 
                         (new Date(message.createdAt).getTime() - new Date(messages[index - 1].createdAt).getTime() < 60000 * 5); // 5 mins
                       
                       return (
                          <div 
                             key={message.id} 
                             className={`group flex gap-3 py-1 px-2 -mx-2 hover:bg-gray-50 rounded transition-colors ${isSequential ? 'mt-0.5' : 'mt-4'}`}
                          >
                             {!isSequential ? (
                                <div className="w-9 h-9 rounded bg-gradient-to-br from-blue-500 to-purple-600 flex-shrink-0 flex items-center justify-center text-white font-bold text-sm shadow-sm mt-1">
                                   {message.senderName.charAt(0).toUpperCase()}
                                </div>
                             ) : (
                                <div className="w-9 flex-shrink-0 text-[10px] text-gray-400 opacity-0 group-hover:opacity-100 text-right pr-1 pt-1 select-none">
                                   {new Date(message.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </div>
                             )}
                             
                             <div className="flex-1 min-w-0">
                                {!isSequential && (
                                   <div className="flex items-baseline gap-2 mb-0.5">
                                      <span className="font-bold text-gray-900 hover:underline cursor-pointer">
                                         {message.senderName}
                                         {message.senderId === user?.id && <span className="ml-1 text-[10px] px-1.5 py-0.5 bg-gray-200 text-gray-600 rounded font-normal uppercase tracking-wider">Você</span>}
                                      </span>
                                      <span className="text-xs text-gray-500">{new Date(message.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                                   </div>
                                )}
                                <div className="text-[15px] text-gray-800 leading-relaxed break-words">
                                   {message.content}
                                </div>
                             </div>
                          </div>
                       );
                    })
                 )}
                 <div ref={messagesEndRef} />
               </div>

               {/* Input Area */}
               <div className="px-6 pb-6 pt-2">
                 <div className="border border-gray-300 rounded-xl shadow-sm bg-white focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all">
                    {/* Toolbar */}
                    <div className="flex items-center gap-1 p-2 border-b border-gray-100 bg-gray-50 rounded-t-xl overflow-x-auto">
                       <button className="p-1.5 text-gray-500 hover:bg-gray-200 rounded" title="Negrito"><b>B</b></button>
                       <button className="p-1.5 text-gray-500 hover:bg-gray-200 rounded italic" title="Itálico"><em>I</em></button>
                       <button className="p-1.5 text-gray-500 hover:bg-gray-200 rounded line-through" title="Tachado">S</button>
                       <div className="w-px h-4 bg-gray-300 mx-1"></div>
                       <button className="p-1.5 text-gray-500 hover:bg-gray-200 rounded flex items-center gap-1 text-xs font-medium">
                          <span>Link</span>
                       </button>
                       <button className="p-1.5 text-gray-500 hover:bg-gray-200 rounded flex items-center gap-1 text-xs font-medium">
                          <span>Lista</span>
                       </button>
                    </div>
                    
                    <textarea
                       value={newMessage}
                       onChange={(e) => setNewMessage(e.target.value)}
                       onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                             e.preventDefault();
                             sendMessage();
                          }
                       }}
                       placeholder={`Mensagem para #${selectedUser?.name || 'geral'}`}
                       className="w-full p-3 max-h-60 min-h-[80px] outline-none resize-none text-gray-700 bg-transparent custom-scrollbar"
                       disabled={isLoading}
                    />
                    
                    <div className="flex justify-between items-center p-2">
                       <div className="flex items-center gap-2">
                          <button className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>
                          </button>
                          <button className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                          </button>
                          <button className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"></path></svg>
                          </button>
                       </div>
                       <button
                          onClick={sendMessage}
                          disabled={!newMessage.trim() || isLoading}
                          className={`px-4 py-2 rounded-lg font-medium transition-all flex items-center gap-2 ${
                             !newMessage.trim() || isLoading 
                             ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                             : 'bg-[#007a5a] text-white hover:bg-[#148567] shadow-sm'
                          }`}
                       >
                          <span>Enviar</span>
                          <svg className="w-4 h-4 transform rotate-90" fill="currentColor" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                       </button>
                    </div>
                 </div>
                 <div className="text-center mt-2">
                    <p className="text-[10px] text-gray-400">
                       <strong>Dica:</strong> Pressione <kbd className="font-sans bg-gray-100 px-1 rounded border border-gray-200">Enter</kbd> para enviar, <kbd className="font-sans bg-gray-100 px-1 rounded border border-gray-200">Shift + Enter</kbd> para nova linha
                    </p>
                 </div>
               </div>
             </>
          )}
        </div>
      </div>
    </div>
  );
};
