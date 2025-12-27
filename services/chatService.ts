import { supabase } from './supabaseClient';
import { User } from '../types';

export interface ChatUser {
  id: string;
  name: string;
  role: string;
  isOnline: boolean;
  lastSeen: string;
  isTyping: boolean;
}

export interface ChatRoom {
  id: string;
  name: string;
  type: 'direct' | 'group' | 'incident';
  incidentId?: string;
  participants: ChatParticipant[];
  lastMessage?: ChatMessage;
  unreadCount: number;
  createdAt: string;
}

export interface ChatParticipant {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  joinedAt: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  messageType: 'text' | 'image' | 'audio' | 'file' | 'system';
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  isEdited: boolean;
  isDeleted: boolean;
  deliveredTo: string[];
  readBy: string[];
  createdAt: string;
  updatedAt: string;
}

class ChatService {
  private currentUser: User | null = null;
  private presenceSubscription: any = null;
  private messageSubscriptions: Map<string, any> = new Map();

  setCurrentUser(user: User | null) {
    this.currentUser = user;
  }

  // Controle de presença online
  async updateUserPresence(isOnline: boolean, isTyping: boolean = false) {
    if (!this.currentUser) return;

    const { data, error } = await supabase
      .from('user_presence')
      .upsert({
        user_id: this.currentUser.matricula, // Usar matrícula como ID único
        user_name: this.currentUser.nome,
        user_role: this.currentUser.role,
        is_online: isOnline,
        is_typing: isTyping,
        last_seen: new Date().toISOString()
      })
      .select();

    if (error) {
      console.error('Erro ao atualizar presença:', error);
    }

    return data;
  }

  // Obter lista de usuários online
  async getOnlineUsers(): Promise<ChatUser[]> {
    const { data, error } = await supabase
      .from('user_presence')
      .select('*')
      .order('user_name');

    if (error) {
      console.error('Erro ao buscar usuários online:', error);
      return [];
    }

    return data.map(item => ({
      id: item.user_id,
      name: item.user_name,
      role: item.user_role,
      isOnline: item.is_online,
      lastSeen: item.last_seen,
      isTyping: item.is_typing
    }));
  }

  // Criar sala de chat direto
  async createDirectRoom(otherUserId: string, otherUserName: string, otherUserRole: string): Promise<ChatRoom | null> {
    if (!this.currentUser) return null;

    // Verificar se já existe sala direta
    const existingRoom = await this.findDirectRoom(otherUserId);
    if (existingRoom) return existingRoom;

    const roomName = `${this.currentUser.nome} ↔ ${otherUserName}`;

    const { data: roomData, error: roomError } = await supabase
      .from('chat_rooms')
      .insert({
        name: roomName,
        type: 'direct',
        created_by: this.currentUser.id
      })
      .select()
      .single();

    if (roomError) {
      console.error('Erro ao criar sala:', roomError);
      return null;
    }

    // Adicionar participantes
    await this.addParticipants(roomData.id, [
      { userId: this.currentUser.id, userName: this.currentUser.nome, userRole: this.currentUser.role },
      { userId: otherUserId, userName: otherUserName, userRole: otherUserRole }
    ]);

    return await this.getRoom(roomData.id);
  }

  // Encontrar sala direta existente
  async findDirectRoom(otherUserId: string): Promise<ChatRoom | null> {
    if (!this.currentUser) return null;

    const { data, error } = await supabase
      .from('chat_rooms')
      .select('*, chat_participants(*)')
      .eq('type', 'direct')
      .contains('chat_participants.user_id', [this.currentUser.id, otherUserId])
      .limit(1);

    if (error || !data || data.length === 0) {
      return null;
    }

    return this.transformRoom(data[0]);
  }

  // Adicionar participantes à sala
  async addParticipants(roomId: string, participants: Array<{ userId: string; userName: string; userRole: string }>) {
    const participantData = participants.map(p => ({
      room_id: roomId,
      user_id: p.userId,
      user_name: p.userName,
      user_role: p.userRole
    }));

    const { error } = await supabase
      .from('chat_participants')
      .insert(participantData);

    if (error) {
      console.error('Erro ao adicionar participantes:', error);
    }
  }

  // Enviar mensagem
  async sendMessage(roomId: string, content: string, messageType: 'text' | 'image' | 'audio' | 'file' = 'text', fileInfo?: { url: string; name: string; size: number }) {
    if (!this.currentUser) return null;

    const messageData: any = {
      room_id: roomId,
      sender_id: this.currentUser.id,
      sender_name: this.currentUser.nome,
      sender_role: this.currentUser.role,
      content,
      message_type: messageType,
      delivered_to: [this.currentUser.id]
    };

    if (fileInfo) {
      messageData.file_url = fileInfo.url;
      messageData.file_name = fileInfo.name;
      messageData.file_size = fileInfo.size;
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert(messageData)
      .select();

    if (error) {
      console.error('Erro ao enviar mensagem:', error);
      return null;
    }

    return data[0];
  }

  // Obter mensagens da sala
  async getRoomMessages(roomId: string, limit: number = 50, offset: number = 0): Promise<ChatMessage[]> {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .eq('room_id', roomId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('Erro ao buscar mensagens:', error);
      return [];
    }

    return data.map(this.transformMessage).reverse();
  }

  // Inscrever-se em novas mensagens de uma sala
  subscribeToRoomMessages(roomId: string, callback: (message: ChatMessage) => void) {
    const subscription = supabase
      .channel(`room:${roomId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages',
        filter: `room_id=eq.${roomId}`
      }, (payload) => {
        callback(this.transformMessage(payload.new));
      })
      .subscribe();

    this.messageSubscriptions.set(roomId, subscription);
    return subscription;
  }

  // Inscrever-se em mudanças de presença
  subscribeToPresence(callback: (user: ChatUser) => void) {
    console.log('Iniciando assinatura de presença...');
    this.presenceSubscription = supabase
      .channel('online-users')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'user_presence'
      }, (payload) => {
        console.log('Mudança de presença detectada:', payload);
        callback(this.transformUserPresence(payload.new));
      })
      .subscribe((status) => {
        console.log('Status da assinatura de presença:', status);
      });

    return this.presenceSubscription;
  }

  // Cancelar todas as inscrições
  unsubscribeAll() {
    this.messageSubscriptions.forEach(subscription => {
      subscription.unsubscribe();
    });
    this.messageSubscriptions.clear();

    if (this.presenceSubscription) {
      this.presenceSubscription.unsubscribe();
      this.presenceSubscription = null;
    }

    // Atualizar presença para offline
    this.updateUserPresence(false);
  }

  // Funções de transformação
  private transformRoom(data: any): ChatRoom {
    return {
      id: data.id,
      name: data.name,
      type: data.type,
      incidentId: data.incident_id,
      participants: data.chat_participants?.map((p: any) => ({
        id: p.id,
        userId: p.user_id,
        userName: p.user_name,
        userRole: p.user_role,
        joinedAt: p.joined_at
      })) || [],
      lastMessage: data.last_message,
      unreadCount: data.unread_count || 0,
      createdAt: data.created_at
    };
  }

  private transformMessage(data: any): ChatMessage {
    return {
      id: data.id,
      roomId: data.room_id,
      senderId: data.sender_id,
      senderName: data.sender_name,
      senderRole: data.sender_role,
      content: data.content,
      messageType: data.message_type,
      fileUrl: data.file_url,
      fileName: data.file_name,
      fileSize: data.file_size,
      isEdited: data.is_edited,
      isDeleted: data.is_deleted,
      deliveredTo: data.delivered_to || [],
      readBy: data.read_by || [],
      createdAt: data.created_at,
      updatedAt: data.updated_at
    };
  }

  private transformUserPresence(data: any): ChatUser {
    return {
      id: data.user_id,
      name: data.user_name,
      role: data.user_role,
      isOnline: data.is_online,
      lastSeen: data.last_seen,
      isTyping: data.is_typing
    };
  }

  // Obter sala específica
  async getRoom(roomId: string): Promise<ChatRoom | null> {
    const { data, error } = await supabase
      .from('chat_rooms')
      .select('*, chat_participants(*)')
      .eq('id', roomId)
      .single();

    if (error) {
      console.error('Erro ao buscar sala:', error);
      return null;
    }

    return this.transformRoom(data);
  }

  // Obter salas do usuário
  async getUserRooms(): Promise<ChatRoom[]> {
    if (!this.currentUser) return [];

    const { data, error } = await supabase
      .from('chat_participants')
      .select('room_id')
      .eq('user_id', this.currentUser.id);

    if (error || !data) return [];

    const roomIds = data.map(item => item.room_id);
    const { data: rooms, error: roomsError } = await supabase
      .from('chat_rooms')
      .select('*, chat_participants(*)')
      .in('id', roomIds)
      .order('updated_at', { ascending: false });

    if (roomsError) {
      console.error('Erro ao buscar salas:', roomsError);
      return [];
    }

    return rooms.map(this.transformRoom);
  }
}

export const chatService = new ChatService();