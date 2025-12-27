// Serviço para gerenciar notificações entre os dashboards

interface Notification {
  id: string;
  type: 'doctor_update' | 'driver_update' | 'qta_notification';
  callId: string;
  unitId: string;
  plate?: string;
  message: string;
  timestamp: string;
  status: 'pending' | 'delivered' | 'read';
  sender?: string;
}

class NotificationService {
  private readonly STORAGE_KEY = 'samu_notifications';

  // Criar notificação de atualização do médico
  createDoctorUpdateNotification(callId: string, unitId: string, plate?: string): void {
    const notification: Notification = {
      id: Date.now().toString(),
      type: 'doctor_update',
      callId,
      unitId,
      plate,
      message: `Médico atualizou dados da ocorrência ${callId}`,
      timestamp: new Date().toISOString(),
      status: 'pending'
    };

    this.saveNotification(notification);
  }

  // Notificar motorista sobre atualização
  notifyDriverUpdate(call: any, senderName: string): void {
    const notification: Notification = {
      id: Date.now().toString(),
      type: 'driver_update',
      callId: call.id,
      unitId: call.assignedUnitId || '',
      plate: call.assignedUnitId?.replace('VTR-', '') || '',
      message: `Rádio enviou atualização da ocorrência ${call.id}`,
      timestamp: new Date().toISOString(),
      status: 'pending',
      sender: senderName
    };

    this.saveNotification(notification);
  }

  // Obter notificações por tipo
  getNotificationsByType(type: Notification['type']): Notification[] {
    try {
      const notifications = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      return notifications.filter((n: Notification) => n.type === type);
    } catch (error) {
      console.error('Erro ao carregar notificações:', error);
      return [];
    }
  }

  // Marcar notificação como entregue
  markAsDelivered(id: string): void {
    try {
      const notifications = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      const updatedNotifications = notifications.map((n: Notification) =>
        n.id === id ? { ...n, status: 'delivered' } : n
      );
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedNotifications));
    } catch (error) {
      console.error('Erro ao marcar notificação como entregue:', error);
    }
  }

  // Limpar notificações antigas (mais de 24 horas)
  cleanupOldNotifications(): void {
    try {
      const notifications = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;
      
      const filteredNotifications = notifications.filter((n: Notification) => {
        const notificationTime = new Date(n.timestamp).getTime();
        return notificationTime > twentyFourHoursAgo;
      });

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredNotifications));
    } catch (error) {
      console.error('Erro ao limpar notificações antigas:', error);
    }
  }

  // Salvar notificação
  private saveNotification(notification: Notification): void {
    try {
      const notifications = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      notifications.push(notification);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(notifications));
    } catch (error) {
      console.error('Erro ao salvar notificação:', error);
    }
  }

  // Obter todas as notificações
  getAllNotifications(): Notification[] {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
    } catch (error) {
      console.error('Erro ao carregar notificações:', error);
      return [];
    }
  }

  // Limpar todas as notificações (para debug)
  clearAllNotifications(): void {
    localStorage.removeItem(this.STORAGE_KEY);
  }
}

// Exportar instância singleton
export const notificationService = new NotificationService();

export type { Notification };