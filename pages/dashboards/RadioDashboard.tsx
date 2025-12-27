import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { notificationService } from '../../services/notificationService';
import InactivityOverlay from '../../components/InactivityOverlay';
import { ChatFloatingButton } from '../../components/ChatFloatingButton';
import { ChatInterface } from '../../components/ChatInterface';

interface CallRecord {
  id: string;
  solicitante: string;
  telefone: string;
  endereco: string;
  referencia: string;
  linkLocalizacao: string;
  motivo: string;
  observacoes: string;
  equipeNoLocal: boolean;
  status: 'Pendente' | 'Em Regulação' | 'Despachado' | 'Realizado' | 'Em Atendimento' | 'QTA' | 'VTR NO QTH';
  timestamp: string;
  coords?: { lat: number; lng: number };
  medicalClassification?: {
    natureza: string;
    complexidade: string;
    triagemMedica?: string;
    tipoServico?: 'Atendimento' | 'Transporte';
    tipoViatura?: string;
    sinaisVitais?: string;
    origem?: string;
    destino?: string;
    observacoes?: string;
  };
  tipoServico?: 'Atendimento' | 'Transporte';
  assignedUnitId?: string;
  assignedUnitType?: string;
  transportDetails?: {
    sinaisVitais?: string;
    origem?: string;
    destino?: string;
    tipoViatura?: 'USA' | 'USB' | 'MOTOLANCIA';
    observacoes?: string;
  };
  fastTrack?: boolean;
  fastTrackStatus?: 'pending_radio' | 'dispatched' | 'finalized';
  createdBy?: string;
  attendantTime?: string;
  doctorTime?: string;
  radioTime?: string;
  driverTime?: string;
  regulationFinished?: boolean;
}

interface MobileUnit {
  id: string;
  base: string;
  baseName?: string;
  phone: string;
  phone2?: string;
  type: 'USA' | 'USB' | 'MOTOLANCIA';
  plate: string;
  team: {
    doctor?: string;
    nurse?: string;
    driver?: string;
    tech?: string;
    motoNumber?: string;
    teamName?: string;
    members?: string[];
  };
  status: 'DISPONÍVEL' | 'OCUPADA' | 'BAIXADA';
  reason?: string;
  current_incident_id?: string;
}

const RadioDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [expandedAddressIds, setExpandedAddressIds] = useState<Set<string>>(new Set());
  const [revealedAddressIds, setRevealedAddressIds] = useState<Set<string>>(new Set());

  const toggleAddressExpand = (id: string) => {
    const newSet = new Set(expandedAddressIds);
    if (newSet.has(id)) {
      newSet.delete(id);
      // Ao fechar a expansão, também oculta o texto
      const newRevealed = new Set(revealedAddressIds);
      newRevealed.delete(id);
      setRevealedAddressIds(newRevealed);
    } else {
      newSet.add(id);
    }
    setExpandedAddressIds(newSet);
  };

  const toggleAddressReveal = (id: string) => {
    const newSet = new Set(revealedAddressIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setRevealedAddressIds(newSet);
  };

  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [showGoogleMapsModal, setShowGoogleMapsModal] = useState(false);
  const [selectedMapCall, setSelectedMapCall] = useState<CallRecord | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [atendimentoStartTime, setAtendimentoStartTime] = useState<Date | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [selectedCallForContact, setSelectedCallForContact] = useState<CallRecord | null>(null);

  const formatDuration = (start: Date | null, end: Date) => {
    if (!start) return '00:00:00';
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // Units State
  const [activeUnits, setActiveUnits] = useState<MobileUnit[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<MobileUnit | null>(null);
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [showNoUnitModal, setShowNoUnitModal] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showGoodbyeModal, setShowGoodbyeModal] = useState(false);

  const [viewMode, setViewMode] = useState<'KANBAN' | 'LIST'>('KANBAN');
  const [draggedUnit, setDraggedUnit] = useState<MobileUnit | null>(null);

  // Novos estados para o modal de conflito de movimento
  const [isMoveConflictModalOpen, setIsMoveConflictModalOpen] = useState(false);
  const [unitToMove, setUnitToMove] = useState<MobileUnit | null>(null);
  const [targetStatus, setTargetStatus] = useState<'DISPONÍVEL' | 'OCUPADA' | 'BAIXADA' | null>(null);

  // Estado para o modal de despacho (transferência)
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [showAllUnitsModal, setShowAllUnitsModal] = useState(false);
  const [selectedCallForDispatch, setSelectedCallForDispatch] = useState<CallRecord | null>(null);
  const [selectedUnitForDispatch, setSelectedUnitForDispatch] = useState<MobileUnit | null>(null);

  // Estado para notificações temporárias
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [activeTab, setActiveTab] = useState<'OCORRENCIAS' | 'VIATURAS'>('OCORRENCIAS');
  const [logoutNotification, setLogoutNotification] = useState<any | null>(null);
  
  // Estados para o chat
  const [showChatModal, setShowChatModal] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  
  // Fast Track State
  const [fastTrackCall, setFastTrackCall] = useState<CallRecord | null>(null);
  const [selectedFastTrackUnitId, setSelectedFastTrackUnitId] = useState<string>('');
  const sirenAudioRef = React.useRef<HTMLAudioElement>(null);
  const lastFastTrackCallIdRef = React.useRef<string | null>(null);
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);
  const [finalizeFormData, setFinalizeFormData] = useState<any>({});
  const [callToFinalize, setCallToFinalize] = useState<CallRecord | null>(null);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [selectedWhatsAppUnit, setSelectedWhatsAppUnit] = useState<MobileUnit | null>(null);

  // --- Auto-switch to OCORRENCIAS tab on new call ---
  const prevCallsRef = React.useRef<CallRecord[]>([]);
  const isFirstLoad = React.useRef(true);

  useEffect(() => {
    // On first load/render, just sync the ref and disable the flag
    if (isFirstLoad.current) {
      prevCallsRef.current = calls;
      isFirstLoad.current = false;
      return;
    }

    // Determine if there are any new calls by ID (truly new occurrences)
    const prevIds = new Set(prevCallsRef.current.map(c => c.id));
    const hasNewCall = calls.some(c => !prevIds.has(c.id));

    if (hasNewCall) {
      if (activeTab !== 'OCORRENCIAS') {
        setActiveTab('OCORRENCIAS');
      }
    }
    
    prevCallsRef.current = calls;
  }, [calls, activeTab]);

  // --- PRINT STATES ---
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [isVisualizing, setIsVisualizing] = useState(false);
  const [selectedCallForPrint, setSelectedCallForPrint] = useState<CallRecord | null>(null);
  
  // Estado para notificações de atualização do médico
  const [doctorUpdateNotifications, setDoctorUpdateNotifications] = useState<any[]>([]);
  const [showDoctorUpdateModal, setShowDoctorUpdateModal] = useState(false);
  const [selectedDoctorUpdate, setSelectedDoctorUpdate] = useState<any>(null);

  // --- PRINT LOGIC (80mm Ticket) ---
  const handlePrintTicket = (call: CallRecord) => {
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    if (!printWindow) return;

    const unitInfo = call.assignedUnitId ? `${call.assignedUnitType} ${call.assignedUnitId.replace('VTR-', '')}` : 'N/A';

    const content = `
      <html>
        <head>
          <style>
            @page { margin: 0; }
            body { 
              font-family: 'Courier New', Courier, monospace; 
              width: 80mm; 
              padding: 10px; 
              margin: 0;
              font-size: 12px;
              line-height: 1.2;
            }
            .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 10px; margin-bottom: 10px; }
            .title { font-size: 16px; font-weight: bold; margin: 5px 0; }
            .item { margin-bottom: 8px; }
            .label { font-weight: bold; text-transform: uppercase; font-size: 10px; }
            .value { display: block; font-size: 13px; font-weight: bold; }
            .footer { text-align: center; border-top: 1px dashed #000; padding-top: 10px; margin-top: 20px; font-size: 10px; }
            .observations { border: 1px solid #000; padding: 5px; margin-top: 10px; }
            @media print {
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">SAMU 192</div>
            <div>TICKET DE OCORRÊNCIA</div>
            <div>#${call.id.slice(0, 8)}</div>
          </div>

          <div class="item">
            <span class="label">Data/Hora:</span>
            <span class="value">${call.date || new Date().toLocaleDateString('pt-BR')} - ${call.timestamp}</span>
          </div>

          <div class="item">
            <span class="label">Viatura:</span>
            <span class="value">${unitInfo}</span>
          </div>

          <div class="item">
            <span class="label">Solicitante:</span>
            <span class="value">${call.solicitante}</span>
          </div>

          <div class="item">
            <span class="label">Telefone:</span>
            <span class="value">${call.telefone}</span>
          </div>

          <div class="item">
            <span class="label">Endereço:</span>
            <span class="value">${call.endereco}</span>
          </div>

          <div class="item">
            <span class="label">Motivo/Queixa:</span>
            <span class="value">${call.motivo}</span>
          </div>

          ${call.medicalClassification ? `
            <div class="item">
              <span class="label">Regulação Médica:</span>
              <span class="value">${call.medicalClassification.natureza}</span>
              <span class="value">Complexidade: ${call.medicalClassification.complexidade}</span>
              ${call.medicalClassification.tipoViatura ? `<span class="value">VTR Solicitada: ${call.medicalClassification.tipoViatura}</span>` : ''}
              ${call.medicalClassification.sinaisVitais ? `<span class="value">Sinais Vitais: ${call.medicalClassification.sinaisVitais}</span>` : ''}
              ${call.medicalClassification.origem ? `<span class="value">Origem: ${call.medicalClassification.origem}</span>` : ''}
              ${call.medicalClassification.destino ? `<span class="value">Destino: ${call.medicalClassification.destino}</span>` : ''}
            </div>
            ${call.medicalClassification.triagemMedica ? `
              <div class="item">
                <span class="label">Triagem/Conduta:</span>
                <div class="observations">${call.medicalClassification.triagemMedica}</div>
              </div>
            ` : ''}
          ` : ''}

          <div class="item">
            <span class="label">Observações Atendente:</span>
            <div class="observations">${call.observacoes || 'Nenhuma observação'}</div>
          </div>

          <div class="footer">
            <div>GERADO EM: ${new Date().toLocaleString('pt-BR')}</div>
            <div>SISTEMA SAMU 192 DIGITAL</div>
          </div>

          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(content);
    printWindow.document.close();
  };

  // Função para enviar atualização do médico para o motorista
  const handleSendDoctorUpdateToDriver = (notification: any) => {
    if (!user) return;
    
    // Marcar notificação como entregue
    notificationService.markAsDelivered(notification.id);
    
    // Encontrar a ocorrência correspondente
    const call = calls.find(c => c.id === notification.callId);
    if (!call) return;
    
    // Notificar o motorista sobre a atualização
    notificationService.notifyDriverUpdate(call, user.nome);
    
    // Fechar o modal
    setShowDoctorUpdateModal(false);
    setSelectedDoctorUpdate(null);
    
    // Mostrar confirmação
    setNotification({
      message: `Atualização enviada para a viatura ${notification.plate || notification.unitId}`,
      type: 'success'
    });
  };

  const handleSendWhatsApp = (call: CallRecord) => {
    if (!call.assignedUnitId) {
      setNotification({ message: 'Viatura não atribuída a este chamado.', type: 'error' });
      return;
    }

    const unit = activeUnits.find(u => u.id === call.assignedUnitId);
    if (!unit || !unit.phone) {
      setNotification({ message: 'Telefone da viatura não encontrado.', type: 'error' });
      return;
    }

    const unitInfo = `${unit.type} ${unit.plate}`;
    const message = `*SAMU 192 - TICKET DE OCORRÊNCIA*%0A` +
      `--------------------------------%0A` +
      `*ID:* %23${call.id.slice(0, 8)}%0A` +
      `*DATA/HORA:* ${call.date || new Date().toLocaleDateString('pt-BR')} - ${call.timestamp}%0A` +
      `*VIATURA:* ${unitInfo}%0A` +
      `--------------------------------%0A` +
      `*SOLICITANTE:* ${call.solicitante}%0A` +
      `*TELEFONE:* ${call.telefone}%0A` +
      `*ENDEREÇO:* ${call.endereco}%0A` +
      `*MOTIVO:* ${call.motivo}%0A` +
      `--------------------------------%0A` +
      `*REGULAÇÃO MÉDICA*%0A` +
      `${call.medicalClassification ? (
        `*Natureza:* ${call.medicalClassification.natureza}%0A` +
        `*Complexidade:* ${call.medicalClassification.complexidade}%0A` +
        (call.medicalClassification.tipoViatura ? `*VTR Solicitada:* ${call.medicalClassification.tipoViatura}%0A` : '') +
        (call.medicalClassification.sinaisVitais ? `*Sinais Vitais:* ${call.medicalClassification.sinaisVitais}%0A` : '') +
        (call.medicalClassification.origem ? `*Origem:* ${call.medicalClassification.origem}%0A` : '') +
        (call.medicalClassification.destino ? `*Destino:* ${call.medicalClassification.destino}%0A` : '') +
        (call.medicalClassification.triagemMedica ? `*Triagem/Conduta:* ${call.medicalClassification.triagemMedica}%0A` : '')
      ) : 'Aguardando Regulação...%0A'}` +
      `--------------------------------%0A` +
      `*OBSERVAÇÕES ATENDENTE:*%0A${call.observacoes || 'Nenhuma'}%0A` +
      `--------------------------------%0A` +
      `_Gerado pelo Sistema SAMU 192 Digital Gestão de Emergências_`;

    const cleanPhone = unit.phone.replace(/\D/g, '');
    const whatsappUrl = `https://wa.me/55${cleanPhone}?text=${message}`;
    window.open(whatsappUrl, '_blank');
  };

  // Desbloqueia o áudio na primeira interação do usuário
  const [hasInteracted, setHasInteracted] = useState(false);
  useEffect(() => {
    const unlockAudio = () => {
      if (sirenAudioRef.current && !hasInteracted) {
        sirenAudioRef.current.load();
        setHasInteracted(true);
      }
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [hasInteracted]);

  useEffect(() => {
    if (fastTrackCall) {
      // Verifica se é um NOVO chamado de Fast Track para resetar a seleção e tocar sirene
      // Isso evita o loop onde a seleção é limpa a cada atualização do polling
      if (fastTrackCall.id !== lastFastTrackCallIdRef.current) {
        setSelectedFastTrackUnitId('');
        lastFastTrackCallIdRef.current = fastTrackCall.id;
        
        const complexity = getComplexity(fastTrackCall.motivo);
        
        if (complexity === 'ALTA' && sirenAudioRef.current) {
          sirenAudioRef.current.volume = 1.0;
          sirenAudioRef.current.currentTime = 0;
          sirenAudioRef.current.loop = true;
          sirenAudioRef.current.play().catch(e => console.log("Audio autoplay prevented:", e));
        } else if (sirenAudioRef.current) {
          sirenAudioRef.current.pause();
          sirenAudioRef.current.currentTime = 0;
        }
      }
    } else {
      lastFastTrackCallIdRef.current = null;
      if (sirenAudioRef.current) {
        sirenAudioRef.current.pause();
        sirenAudioRef.current.currentTime = 0;
      }
    }
  }, [fastTrackCall]);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => {
        setNotification(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  useEffect(() => {
    console.log('RadioDashboard mounted');
    const loadData = () => {
      let freshUnits: any[] = [];

      // Check for login notifications
      try {
        const loginNotifs = JSON.parse(localStorage.getItem('samu_login_notifications') || '[]');
        if (loginNotifs.length > 0) {
          const lastNotif = loginNotifs[loginNotifs.length - 1];
          // Check if we already showed this notification in the last 10 seconds to avoid duplicates
          const lastShownId = localStorage.getItem('samu_last_login_notif_id');
          if (lastNotif.id !== lastShownId) {
            setNotification({
              message: `Viatura ${lastNotif.plate} (${lastNotif.driverName}) logou no sistema`,
              type: 'success'
            });
            localStorage.setItem('samu_last_login_notif_id', lastNotif.id);
            
            // Clean up old notifications (keep only last 5)
            if (loginNotifs.length > 5) {
              localStorage.setItem('samu_login_notifications', JSON.stringify(loginNotifs.slice(-5)));
            }
          }
        }
      } catch (e) {
        console.error("Erro ao processar notificações de login", e);
      }

      try {
        const savedCalls = localStorage.getItem('samu_calls_db');
        if (savedCalls) {
          const parsedCalls = JSON.parse(savedCalls);
          if (Array.isArray(parsedCalls)) {
            setCalls(parsedCalls);
            
            // Check for Fast Track
            const pendingFastTrack = parsedCalls.find((c: any) => c.fastTrack === true && c.fastTrackStatus === 'pending_radio');
            setFastTrackCall(pendingFastTrack || null);
          }
        }
      } catch (error) {
        console.error('Error loading calls:', error);
      }

      try {
        const savedUnits = localStorage.getItem('samu_active_units');
        if (savedUnits) {
          freshUnits = JSON.parse(savedUnits);
          if (Array.isArray(freshUnits)) {
            // Detect re-login: if unit was BAIXADA by logout but is now active in registry
            const updatedUnits = freshUnits.map((u: any) => {
              if (u.status === 'BAIXADA' && u.reason === 'Socorrista deslogou') {
                return u;
              }
              return u;
            });
            setActiveUnits(updatedUnits);
          }
        }
      } catch (error) {
        console.error('Error loading units:', error);
      }

      try {
        const notifications = JSON.parse(localStorage.getItem('samu_logout_notifications') || '[]');
        const now = Date.now();
        let changed = false;
        
        // Check for auto-resolves on ALL pending notifications
        const updatedNotifications = notifications.map((n: any) => {
          if (n.status === 'pending') {
            const notifTime = new Date(n.timestamp).getTime();
            const unitIsBack = freshUnits.find((u: any) => 
              u.id === n.unitId && 
              (u.status === 'DISPONÍVEL' || u.status === 'OCUPADA') &&
              (now - notifTime > 5000)
            );
            if (unitIsBack) {
              changed = true;
              return { ...n, status: 'accepted' };
            }
          }
          return n;
        });

        if (changed) {
          localStorage.setItem('samu_logout_notifications', JSON.stringify(updatedNotifications));
        }

        // Find notification to show (pending and not snoozed)
        const pendingToShow = updatedNotifications.find((n: any) => 
          n.status === 'pending' && 
          (!n.snoozeUntil || now >= n.snoozeUntil)
        );

        setLogoutNotification(pendingToShow || null);
      } catch (error) {
        console.error('Error loading logout notifications:', error);
      }
    };

    loadData();
    const interval = setInterval(loadData, 1000); // Polling faster for better sync
    const timeInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    
    // Monitorar notificações de atualização do médico
    const checkDoctorUpdates = () => {
      const notifications = notificationService.getNotificationsByType('doctor_update');
      const pendingNotifications = notifications.filter(n => n.status === 'pending');
      
      if (pendingNotifications.length > 0) {
        setDoctorUpdateNotifications(pendingNotifications);
        
        // Mostrar modal apenas se houver notificações pendentes
        if (pendingNotifications.length > 0 && !showDoctorUpdateModal) {
          setShowDoctorUpdateModal(true);
          setSelectedDoctorUpdate(pendingNotifications[0]);
        }
      } else {
        setDoctorUpdateNotifications([]);
      }
    };
    
    const doctorUpdateInterval = setInterval(checkDoctorUpdates, 2000);
    checkDoctorUpdates();

    // Smooth refresh on storage changes
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'samu_calls_db' || 
          e.key === 'samu_active_units' || 
          e.key === 'samu_logout_notifications' ||
          e.key === 'samu_login_notifications' ||
          e.key === 'samu_qta_notifications') {
        loadData();
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      clearInterval(interval);
      clearInterval(timeInterval);
      clearInterval(doctorUpdateInterval);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const handleDragStart = (e: React.DragEvent, unit: MobileUnit) => {
    setDraggedUnit(unit);
    e.dataTransfer.setData('text/plain', unit.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, newStatus: 'DISPONÍVEL' | 'OCUPADA' | 'BAIXADA') => {
    e.preventDefault();
    if (!draggedUnit) return;

    if (draggedUnit.status === newStatus) return;

    // Se a unidade está EM OCORRÊNCIA (OCUPADA) e tentamos mover para outro status
    if (draggedUnit.status === 'OCUPADA' && newStatus !== 'OCUPADA') {
      setUnitToMove(draggedUnit);
      setTargetStatus(newStatus);
      setIsMoveConflictModalOpen(true);
      setDraggedUnit(null);
      return;
    }

    const updatedUnits = activeUnits.map(u =>
      u.id === draggedUnit.id ? { ...u, status: newStatus } : u
    );

    setActiveUnits(updatedUnits);
    localStorage.setItem('samu_active_units', JSON.stringify(updatedUnits));
    setDraggedUnit(null);
  };

  const handleQTA = () => {
    if (!unitToMove) return;

    // 1. Atualiza o status da unidade para DISPONÍVEL
    const updatedUnits = activeUnits.map(u =>
      u.id === unitToMove.id ? { ...u, status: 'DISPONÍVEL', reason: undefined } : u
    );
    setActiveUnits(updatedUnits);
    localStorage.setItem('samu_active_units', JSON.stringify(updatedUnits));

    // 2. Encontra a ocorrência ativa desta unidade e atualiza para QTA
    const currentCall = calls.find(c => 
      (c.assignedUnitId === unitToMove.id || c.assignedUnitId === unitToMove.plate) && 
      (c.status === 'Despachado' || c.status === 'Em Atendimento')
    );
    
    const occurrenceId = currentCall ? currentCall.id : "S/N";

    if (currentCall) {
        const updatedCalls = calls.map(c => 
            c.id === currentCall.id ? { ...c, status: 'QTA' as any } : c
        );
        setCalls(updatedCalls);
        localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    }

    // 3. Enviar aviso para a tela do socorrista (via localStorage)
    const qtaNotification = {
      id: Date.now().toString(),
      unitId: unitToMove.id,
      plate: unitToMove.plate,
      occurrenceId: occurrenceId,
      message: `OCORRÊNCIA NÚMERO ${occurrenceId} - QTA`,
      timestamp: new Date().toLocaleTimeString('pt-BR')
    };

    const existingNotifications = JSON.parse(localStorage.getItem('samu_qta_notifications') || '[]');
    localStorage.setItem('samu_qta_notifications', JSON.stringify([...existingNotifications, qtaNotification]));

    // 4. Fechar modal e limpar estados
    setIsMoveConflictModalOpen(false);
    setUnitToMove(null);
    setTargetStatus(null);

    setNotification({
      message: `Unidade ${unitToMove.plate} retornou para DISPONÍVEL. QTA enviado.`,
      type: 'success'
    });
  };

  const handleTransfer = () => {
    if (!unitToMove) return;

    // Fechar o modal de conflito
    setIsMoveConflictModalOpen(false);

    // Abrir o modal de despacho para selecionar outra ambulância
    // Vamos usar o primeiro chamado despachado encontrado como exemplo
    const currentCall = calls.find(c => c.status === 'Despachado');
    if (currentCall) {
      setSelectedCallForDispatch(currentCall);
      setAtendimentoStartTime(new Date());
      setIsDispatchModalOpen(true);
    } else {
      alert("Nenhuma ocorrência ativa encontrada para transferir.");
    }
  };

  const openWhatsApp = (unit: MobileUnit) => {
    if (unit.phone && unit.phone2) {
      setSelectedWhatsAppUnit(unit);
      setShowWhatsAppModal(true);
    } else {
      const phoneToUse = unit.phone || unit.phone2;
      if (phoneToUse) {
        sendWhatsAppMessage(phoneToUse, unit);
      } else {
        alert("Número de telefone não disponível");
      }
    }
  };

  const sendWhatsAppMessage = (phone: string, unit: MobileUnit) => {
    const formatted = phone.replace(/\D/g, '');
    if (formatted) {
      const unitNumber = unit.plate || unit.id.replace('VTR-', '');
      const message = `Atenção *${unit.type}* ${unitNumber}, por favor entre em contato com a central 192.`;
      const encodedMessage = encodeURIComponent(message);
      window.open(`https://wa.me/55${formatted}?text=${encodedMessage}`, '_blank');
      setShowWhatsAppModal(false);
    } else {
      alert("Número de telefone inválido");
    }
  };

  const openWhatsAppForCall = (call: CallRecord) => {
    // Tenta encontrar a viatura pelo ID atribuído no chamado
    let unit = activeUnits.find(u => u.id === call.assignedUnitId);
    
    // Se não encontrar, tenta encontrar pela ocorrência atual da viatura
    if (!unit) {
      unit = activeUnits.find(u => u.current_incident_id === call.id);
    }

    if (unit) {
      openWhatsApp(unit);
    } else {
      setShowNoUnitModal(true);
    }
  };

  const updateCallStatus = (id: string, newStatus: 'Pendente' | 'Em Regulação' | 'Despachado', unit?: MobileUnit) => {
    const duration = formatDuration(atendimentoStartTime, new Date());
    const updated = calls.map(c => {
      if (c.id === id) {
        return {
          ...c,
          status: newStatus,
          assignedUnitId: unit ? unit.id : c.assignedUnitId,
          assignedUnitType: unit ? unit.type : c.assignedUnitType,
          radioTime: newStatus === 'Despachado' ? duration : c.radioTime
        };
      }
      return c;
    });
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));
  };

  const openMap = (call: CallRecord) => {
    setSelectedMapCall(call);
    setShowGoogleMapsModal(true);
  };

  const getComplexity = (motivo: string) => {
    if (!motivo) return 'BAIXA';
    const motiveUpper = motivo.toUpperCase();

    // Lista expandida de palavras-chave para ALTA complexidade (Urgência Crítica)
    const high = [
      'PCR', 'AVC', 'INFARTO', 'ACIDENTE', 'AFOGAMENTO', 'CHOQUE ELÉTRICO',
      'TIRO', 'FACA', 'CONVULSÃO', 'INCONSCIENTE', 'HEMORRAGIA GRAVE',
      'QUEIMADURA', 'ESMAGAMENTO', 'AMPUTAÇÃO', 'POLITRAUMA'
    ];

    // Lista expandida de palavras-chave para MÉDIA complexidade
    const medium = [
      'TRAUMA', 'OBSTETRÍCIA', 'MAL SÚBITO', 'QUEDA', 'DOR NO PEITO',
      'FALTA DE AR', 'DISPNEIA', 'CRISE CONVULSIVA', 'SURTO'
    ];

    if (high.some(h => motiveUpper.includes(h))) return 'ALTA';
    if (medium.some(m => motiveUpper.includes(m))) return 'MÉDIA';
    return 'BAIXA';
  };

  const handleLogoutRequest = () => {
    setShowLogoutConfirmation(true);
  };

  const confirmLogout = () => {
    setShowLogoutConfirmation(false);
    setIsLoggingOut(true);

    // Simula salvamento de dados
    setTimeout(() => {
      setIsLoggingOut(false);
      setShowGoodbyeModal(true);

      // Finaliza logout após mensagem de despedida
      setTimeout(() => {
        logout();
      }, 2000);
    }, 2000);
  };

  const handleWaitLogout = () => {
    if (!logoutNotification) return;

    // Atualiza notificação com snoozeUntil
    const notifications = JSON.parse(localStorage.getItem('samu_logout_notifications') || '[]');
    const updatedNotifications = notifications.map((n: any) =>
      n.id === logoutNotification.id ? { ...n, snoozeUntil: Date.now() + 3 * 60 * 1000 } : n
    );
    localStorage.setItem('samu_logout_notifications', JSON.stringify(updatedNotifications));
    
    setLogoutNotification(null);
    
    setNotification({
      message: `Alerta adiado por 3 minutos.`,
      type: 'info'
    });
  };

  const handleAcceptLogout = () => {
    if (!logoutNotification) return;

    // Atualiza status da viatura para BAIXADA
    const updatedUnits = activeUnits.map(u =>
      u.id === logoutNotification.unitId ? { ...u, status: 'BAIXADA', reason: 'Socorrista deslogou' } : u
    );
    setActiveUnits(updatedUnits as MobileUnit[]); // Cast to fix potential type mismatch if MobileUnit is strict
    localStorage.setItem('samu_active_units', JSON.stringify(updatedUnits));

    // Marca notificação como tratada
    const notifications = JSON.parse(localStorage.getItem('samu_logout_notifications') || '[]');
    const updatedNotifications = notifications.map((n: any) =>
      n.id === logoutNotification.id ? { ...n, status: 'handled' } : n
    );
    localStorage.setItem('samu_logout_notifications', JSON.stringify(updatedNotifications));

    setLogoutNotification(null);
    
    setNotification({
      message: `Viatura ${logoutNotification.plate} baixada com sucesso.`,
      type: 'info'
    });
  };

  const handleCallLogout = () => {
    if (!logoutNotification) return;

    const message = `Olá ${logoutNotification.driverName}, notamos que você deslogou do sistema. Houve algum problema ou o plantão encerrou? Por favor, informe a central.`;
    const encoded = encodeURIComponent(message);
    const phone = logoutNotification.phone.replace(/\D/g, '');
    window.open(`https://wa.me/55${phone}?text=${encoded}`, '_blank');
  };

  const handleFastTrackDispatch = (unit: MobileUnit) => {
    if (!fastTrackCall) return;

    const duration = formatDuration(atendimentoStartTime, new Date());
    const updatedCalls = calls.map(c => {
      if (c.id === fastTrackCall.id) {
        return {
          ...c,
          status: 'Despachado',
          assignedUnitId: unit.id,
          assignedUnitType: unit.type,
          fastTrackStatus: 'dispatched',
          observations: (c.observations || '') + '\n\n[ALERTA RÁPIDO]: OCORRÊNCIA SENDO REGULADA. PROSSEGUIR PARA O DESTINO.',
          radioTime: duration
        };
      }
      return c;
    });

    setCalls(updatedCalls as CallRecord[]);
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));

    // Update Unit Status to OCUPADA
    const updatedUnits = activeUnits.map(u => 
      u.id === unit.id ? { ...u, status: 'OCUPADA', current_incident_id: fastTrackCall.id } : u
    );
    setActiveUnits(updatedUnits as MobileUnit[]);
    localStorage.setItem('samu_active_units', JSON.stringify(updatedUnits));

    setFastTrackCall(null);
    setNotification({ message: 'Viatura despachada via Fast Track com sucesso!', type: 'success' });
  };

  const handleFastTrackFinalizeClick = (call: CallRecord) => {
    setCallToFinalize(call);
    // Preenche com dados do médico se houver
    const initialData = {
      natureza: call.medicalClassification?.natureza || call.motivo || '',
      complexidade: call.medicalClassification?.complexidade || 'ALTA',
      triagemMedica: call.medicalClassification?.triagemMedica || '',
      sinaisVitais: call.medicalClassification?.sinaisVitais || '',
      observacoes: call.medicalClassification?.observacoes || '',
      ...call.medicalClassification // Espalha outros campos possíveis
    };
    setFinalizeFormData(initialData);
    setIsFinalizeModalOpen(true);
  };

  const handleFinalizeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!callToFinalize) return;

    const duration = formatDuration(atendimentoStartTime, new Date());
    const updatedCalls = calls.map(c => {
      if (c.id === callToFinalize.id) {
        return {
          ...c,
          // Não marcamos como 'Realizado' aqui, pois o fluxo continua com o socorrista
          // Apenas atualizamos os dados médicos que o rádio operador preencheu/confirmou
          medicalClassification: {
            ...c.medicalClassification,
            ...finalizeFormData
          },
          // Opcional: Marcar que o rádio já "passou o bastão" ou apenas manter despachado
          // Se o usuário quiser que o botão suma, podemos mudar o status do fast track
          fastTrackStatus: 'finalized' as const,
          radioTime: duration
        };
      }
      return c;
    });

    setCalls(updatedCalls);
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    
    setIsFinalizeModalOpen(false);
    setCallToFinalize(null);
    setNotification({ message: 'Dados da ocorrência atualizados com sucesso!', type: 'success' });
  };


  return (
    <div className="min-h-screen bg-slate-300 flex flex-col font-sans">
      {/* Audio Element for Siren - Usando mesmo link do DoctorDashboard para consistência */}
      <audio ref={sirenAudioRef} src="https://www.myinstants.com/media/sounds/campainha-do-roda-roda.mp3" preload="auto" loop />

      {/* Header - Identical to AttendantDashboard */}
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center shrink-0 sticky top-0 z-50 shadow-sm">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-black text-slate-800 tracking-tight">LOGÍSTICA DE FROTA (RÁDIO)</h1>
          <div className="w-1.5 h-1.5 bg-blue-600 rounded-full animate-pulse"></div>

          <div className="hidden md:flex items-center gap-3 ml-4 bg-slate-100 px-4 py-2 rounded-full border border-slate-200">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">
              {currentTime.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
            <div className="w-1 h-1 bg-slate-300 rounded-full"></div>
            <span className="text-xs font-black text-slate-700 tabular-nums">
              {currentTime.toLocaleTimeString('pt-BR')}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right mr-4">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Operador</p>
            <p className="text-sm font-bold text-slate-800">{user?.nome}</p>
          </div>
          <button onClick={handleLogoutRequest} className="bg-red-600 text-white hover:bg-red-700 font-bold text-[11px] uppercase tracking-widest px-4 py-2 rounded-lg transition-colors shadow-sm">SAIR</button>
        </div>
      </header>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirmation && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95">
            <div className="p-8 text-center space-y-6">
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto text-4xl animate-bounce">
                🚑
              </div>
              <div>
                <h3 className="text-xl font-black uppercase tracking-tight text-slate-800">Encerrar Plantão?</h3>
                <p className="text-xs font-bold text-slate-400 mt-2 leading-relaxed">Você tem certeza que deseja sair do sistema agora?</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowLogoutConfirmation(false)} className="flex-1 bg-slate-100 text-slate-500 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all">Cancelar</button>
                <button onClick={confirmLogout} className="flex-1 bg-red-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-red-200 hover:bg-red-700 active:scale-95 transition-all">Sim, Sair</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Notificações de Atualização do Médico */}
      {showDoctorUpdateModal && (
        <DoctorUpdateModal
          notification={selectedDoctorUpdate}
          onSendToDriver={handleSendDoctorUpdateToDriver}
          onClose={() => setShowDoctorUpdateModal(false)}
        />
      )}

      {/* Socorrista Logout Notification Modal */}
      {logoutNotification && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[2.5rem] p-8 max-w-2xl w-full text-center shadow-2xl border-4 border-orange-500 animate-in zoom-in-95 relative">
            <button 
              onClick={() => setLogoutNotification(null)}
              className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-all font-black"
            >
              ✕
            </button>
            <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto text-4xl mb-6 text-orange-600 animate-pulse">
              ⚠️
            </div>
            <h3 className="text-xl font-black uppercase tracking-tight text-slate-800 mb-2">
              Socorrista Deslogou
            </h3>
            <p className="text-sm font-bold text-slate-500 mb-6">
              O socorrista <span className="text-slate-800">{logoutNotification.driverName}</span> da unidade <span className="text-slate-800">{logoutNotification.plate}</span> saiu do sistema.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleCallLogout}
                className="flex-1 bg-green-500 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-green-600 transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-200"
              >
                📞 Telefone
              </button>
              <button
                onClick={handleWaitLogout}
                className="flex-1 bg-yellow-500 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-yellow-600 transition-all shadow-lg shadow-yellow-200"
              >
                Aguardar (3 min)
              </button>
              <button
                onClick={handleAcceptLogout}
                className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-800 transition-all shadow-lg shadow-slate-400"
              >
                Aceitar (Baixar VTR)
              </button>
            </div>
          </div>
        </div>
      )}

      {isLoggingOut && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#800000]/95 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-[#990000] rounded-[3rem] p-10 max-w-sm w-full text-center shadow-2xl border-4 border-white/20 flex flex-col items-center animate-in zoom-in-95 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-red-900/50 via-transparent to-red-900/50 animate-pulse"></div>
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-16 h-16 border-4 border-white/10 border-t-white rounded-full animate-spin mb-6"></div>
              <h2 className="text-xl font-black uppercase tracking-tight text-white animate-pulse">Salvando Dados...</h2>
              <p className="text-xs font-bold text-red-100 mt-2 uppercase tracking-widest">Sincronizando com a base nacional</p>
            </div>
          </div>
        </div>
      )}

      {/* Goodbye Modal */}
      {showGoodbyeModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4">
          <div className="bg-white rounded-[3rem] p-10 max-w-md w-full text-center shadow-2xl border-4 border-emerald-500 animate-in zoom-in-95 duration-500">
            <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-5xl mb-6 shadow-inner">
              👋
            </div>
            <h2 className="text-2xl font-black text-slate-800 mb-2">Até logo, {user?.nome?.split(' ')[0] || 'Guerreiro(a)'}!</h2>
            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Bom descanso e obrigado pelo serviço.</p>
            <div className="mt-8 w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 animate-[progress_2s_ease-in-out_forwards] w-full"></div>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch Modal */}
      {isDispatchModalOpen && selectedCallForDispatch && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-lg w-full shadow-2xl border-4 border-blue-200 animate-in zoom-in-95">
            <div className="bg-blue-50 p-6 border-b border-blue-100 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center text-3xl shrink-0 text-blue-600 shadow-sm mb-2">
                🚨
              </div>
              <div>
                <h3 className="text-xl font-black uppercase tracking-tight text-blue-900 mb-2">Despachar Ocorrência</h3>
                <span className="bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest shadow-md shadow-blue-200">
                  Ocorrência #{selectedCallForDispatch.id.slice(0, 8)}
                </span>
              </div>
            </div>

            <div className="p-8 space-y-6">
              {/* Prévia da Ocorrência */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">Natureza</span>
                    <p className="text-sm font-bold text-slate-800">{selectedCallForDispatch.medicalClassification?.natureza || 'Não informada'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">Complexidade</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide ${selectedCallForDispatch.medicalClassification?.complexidade === 'ALTA' ? 'bg-red-100 text-red-600' :
                      selectedCallForDispatch.medicalClassification?.complexidade === 'MÉDIA' ? 'bg-yellow-100 text-yellow-600' :
                        'bg-green-100 text-green-600'
                      }`}>
                      {selectedCallForDispatch.medicalClassification?.complexidade || 'N/A'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">Triagem Médica</span>
                  <div className="bg-yellow-50 p-4 rounded-xl border-2 border-yellow-100">
                    <p className="text-sm font-bold text-slate-800 leading-relaxed">
                      {selectedCallForDispatch.medicalClassification?.triagemMedica || 'Sem observações médicas.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-left">
                <label htmlFor="availableUnit" className="text-[10px] font-black text-slate-400 uppercase block mb-1">
                  Selecionar Viatura Disponível
                </label>
                <div className="relative">
                  <select
                    id="availableUnit"
                    className="w-full p-4 rounded-xl border-2 border-slate-300 font-bold text-slate-700 outline-none focus:border-blue-500 appearance-none bg-white"
                    value={selectedUnitForDispatch?.id || ''}
                    onChange={(e) => {
                      const unit = activeUnits.find(u => u.id === e.target.value);
                      setSelectedUnitForDispatch(unit || null);
                    }}
                  >
                    <option value="">Selecione uma viatura...</option>
                    {activeUnits.filter(unit => unit.status === 'DISPONÍVEL' || unit.id === selectedUnitForDispatch?.id).map(unit => (
                      <option key={unit.id} value={unit.id}>
                        {unit.type} {unit.plate} - {unit.status}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    ▼
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => {
                    setIsDispatchModalOpen(false);
                    setSelectedCallForDispatch(null);
                    setSelectedUnitForDispatch(null);
                  }}
                  className="flex-1 bg-slate-100 text-slate-500 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (selectedCallForDispatch && selectedUnitForDispatch) {
                      updateCallStatus(selectedCallForDispatch.id, 'Despachado', selectedUnitForDispatch);
                      const updatedUnits = activeUnits.map(u =>
                        u.id === selectedUnitForDispatch.id ? { ...u, status: 'OCUPADA', current_incident_id: selectedCallForDispatch.id } : u
                      );
                      setActiveUnits(updatedUnits);
                      localStorage.setItem('samu_active_units', JSON.stringify(updatedUnits));

                      setNotification({
                        message: `Ocorrência despachada para ${selectedUnitForDispatch.plate}`,
                        type: 'success'
                      });

                      setIsDispatchModalOpen(false);
                      setSelectedCallForDispatch(null);
                      setSelectedUnitForDispatch(null);
                    } else {
                      setNotification({
                        message: 'Nenhuma viatura selecionada. Abrindo painel de todas as viaturas...',
                        type: 'info'
                      });
                      setShowAllUnitsModal(true);
                    }
                  }}
                  className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all"
                >
                  ENVIAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move Conflict Modal - Redesigned */}
      {isMoveConflictModalOpen && unitToMove && targetStatus && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl overflow-hidden max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200 ring-1 ring-slate-900/5">
            <div className="bg-orange-50 p-6 border-b border-orange-100 flex items-center gap-4">
              <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center text-2xl shrink-0 text-orange-600 shadow-sm">
                ⚠️
              </div>
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight text-orange-900">Atenção: Viatura em Ocorrência</h3>
                <p className="text-xs font-medium text-orange-700/80">Confirme a ação para a unidade {unitToMove.plate}</p>
              </div>
            </div>

            <div className="p-8 space-y-6">
              <p className="text-sm font-medium text-slate-600 leading-relaxed text-center">
                A viatura <span className="font-black text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">{unitToMove.plate}</span> consta como <span className="font-bold text-orange-500">OCUPADA</span>.
                <br />
                Para alterar o status, você deve escolher uma das ações abaixo:
              </p>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={handleQTA}
                  className="group relative flex flex-col items-center justify-center p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-100 hover:border-emerald-500 hover:bg-emerald-100 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 bg-emerald-200 rounded-full flex items-center justify-center text-xl mb-2 group-hover:scale-110 transition-transform text-emerald-700">
                    ✅
                  </div>
                  <span className="text-xs font-black uppercase tracking-widest text-emerald-700">Realizar QTA</span>
                  <span className="text-[10px] font-medium text-emerald-600/70 text-center mt-1">Liberar viatura e encerrar atendimento</span>
                </button>

                <button
                  onClick={handleTransfer}
                  className="group relative flex flex-col items-center justify-center p-4 rounded-2xl bg-blue-50 border-2 border-blue-100 hover:border-blue-500 hover:bg-blue-100 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 bg-blue-200 rounded-full flex items-center justify-center text-xl mb-2 group-hover:scale-110 transition-transform text-blue-700">
                    🔄
                  </div>
                  <span className="text-xs font-black uppercase tracking-widest text-blue-700">Transferir</span>
                  <span className="text-[10px] font-medium text-blue-600/70 text-center mt-1">Passar ocorrência para outra viatura</span>
                </button>
              </div>

              <button
                onClick={() => {
                  setIsMoveConflictModalOpen(false);
                  setUnitToMove(null);
                  setTargetStatus(null);
                }}
                className="w-full py-3 text-xs font-bold text-slate-400 hover:text-slate-600 uppercase tracking-widest transition-colors"
              >
                Cancelar Ação
              </button>
            </div>
          </div>
        </div>
      )}


      <style>{`
        /* Custom Scrollbar Styles */
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
      `}</style>

      {/* Fixed Stats Area */}
      <div className="bg-slate-300 px-6 pt-6 shrink-0 z-30">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 animate-in slide-in-from-top-4 duration-500">
          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-blue-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center text-xl text-blue-600">🚑</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total de Viaturas</p>
                  <p className="text-[10px] font-bold text-slate-400">Frota ativa</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">{activeUnits.length}</p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-emerald-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center text-xl text-emerald-600">✅</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Disponíveis</p>
                  <p className="text-[10px] font-bold text-slate-400">Prontas para despacho</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {activeUnits.filter(u => u.status === 'DISPONÍVEL').length}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-orange-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-xl text-orange-600">💨</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Em Ocorrência</p>
                  <p className="text-[10px] font-bold text-slate-400">Atendendo chamados</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {activeUnits.filter(u => u.status === 'OCUPADA').length}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-red-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center text-xl text-red-600">⚡</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Pendentes</p>
                  <p className="text-[10px] font-bold text-slate-400">Aguardando despacho</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {calls.filter(c => c.status !== 'Despachado' && c.status !== 'Realizado').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 p-6 flex flex-col gap-6">
        {/* Tab Navigation */}
        <div className="flex bg-white p-2 rounded-2xl border border-slate-200 shadow-sm w-fit shrink-0">
          <button
            onClick={() => setActiveTab('OCORRENCIAS')}
            className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'OCORRENCIAS' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <span>📋</span> Painel de Ocorrências
            <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'OCORRENCIAS' ? 'bg-white text-red-600' : 'bg-slate-100 text-slate-500'}`}>
              {calls.filter(c => c.status !== 'Realizado' && c.status !== 'QTA').length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('VIATURAS')}
            className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'VIATURAS' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <span>🚑</span> Logística de Frota
            <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'VIATURAS' ? 'bg-white text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
              {activeUnits.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('HISTORICO')}
            className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'HISTORICO' ? 'bg-slate-800 text-white shadow-lg shadow-slate-400' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <span>clock</span> Histórico
            <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'HISTORICO' ? 'bg-white text-slate-800' : 'bg-slate-100 text-slate-500'}`}>
              {calls.filter(c => c.status === 'Realizado' || c.status === 'QTA').length}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {activeTab === 'VIATURAS' && (
            <div className="xl:col-span-12 flex flex-col gap-6">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                  <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest">Viaturas Cadastradas</h2>
                  <div className="flex bg-slate-100 p-1 rounded-lg">
                    <button
                      onClick={() => setViewMode('LIST')}
                      className={`px-3 py-1 text-[10px] font-black uppercase rounded-md transition-all ${viewMode === 'LIST' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Lista
                    </button>
                    <button
                      onClick={() => setViewMode('KANBAN')}
                      className={`px-3 py-1 text-[10px] font-black uppercase rounded-md transition-all ${viewMode === 'KANBAN' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Kanban
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-2 w-2 rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-[10px] font-black border border-emerald-200 shadow-sm uppercase tracking-tighter">
                    {activeUnits.length} Online
                  </span>
                </div>
              </div>

              {viewMode === 'LIST' ? (
                <div className="space-y-3 pr-2 flex-1">
                  {activeUnits.length === 0 ? (
                    <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50">
                      <p className="text-xs font-black uppercase tracking-widest text-slate-400">Nenhuma Viatura Online</p>
                    </div>
                  ) : (
                    activeUnits.map((unit) => (
                      <div key={unit.id} className={`p-4 rounded-xl border-2 transition-all cursor-pointer group shadow-sm bg-slate-50 ${unit.status === 'BAIXADA' ? 'border-red-200 hover:border-red-300' :
                        unit.status === 'OCUPADA' ? 'border-orange-200 hover:border-orange-300' :
                          'border-slate-300 hover:border-blue-400'
                        }`}>
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex self-start px-2 py-0.5 bg-green-900 text-white text-xs font-black rounded-md shadow-sm">
                                {unit.type} {unit.plate}
                              </span>
                              <button
                                onClick={(e) => { e.stopPropagation(); setSelectedUnit(unit); setIsUnitModalOpen(true); }}
                                className="p-1 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded-md transition-colors"
                                title="Ver Equipe"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                  <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                                </svg>
                              </button>
                            </div>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                              {unit.base === 'BASE DECENTRALIZADA' ? unit.baseName || unit.base : unit.base}
                            </span>
                            <div className="flex flex-col mt-1">
                              {unit.phone && (
                                <span className="text-xs font-black text-slate-600 tracking-wide">{unit.phone}</span>
                              )}
                            </div>
                          </div>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-widest ${unit.status === 'DISPONÍVEL' ? 'bg-emerald-100 text-emerald-600 border border-emerald-200' :
                            unit.status === 'OCUPADA' ? 'bg-orange-100 text-orange-600 border border-orange-200' :
                              'bg-red-100 text-red-600 border border-red-200'
                            }`}>
                            {unit.status}
                          </span>
                          {calls.find(c => c.id === unit.current_incident_id)?.status === 'Realizado' && (
                            <span className="ml-2 w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold shadow-sm">
                              ✓
                            </span>
                          )}
                        </div>

                        {unit.status === 'BAIXADA' && (
                          <div className="mb-3 bg-red-50 p-2 rounded-lg border border-red-100">
                            <p className="text-[9px] text-red-500 font-bold uppercase">Motivo: {unit.reason}</p>
                          </div>
                        )}

                        <div className="flex gap-2 mt-3">
                          <button
                            onClick={() => openWhatsApp(unit)}
                            className="flex-1 bg-green-600 text-white text-[10px] font-black py-2 rounded-lg hover:bg-green-700 shadow-sm transition-all flex items-center justify-center"
                          >
                            WHATSAPP
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-4 h-full pr-2 pb-4 custom-scrollbar">
                  {/* Available Column */}
                  <div
                    className="bg-white rounded-xl border-2 border-emerald-100 overflow-hidden shadow-sm shrink-0"
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, 'DISPONÍVEL')}
                  >
                    <div className="bg-emerald-50 px-3 py-2 border-b-2 border-emerald-100 flex items-center justify-between">
                      <h3 className="text-xs font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-sm"></span>
                        Disponíveis
                      </h3>
                      <span className="bg-emerald-500 text-white px-3 py-1 rounded-full text-[10px] font-black shadow-lg shadow-emerald-100 border border-emerald-400">
                        {activeUnits.filter(u => u.status === 'DISPONÍVEL').length}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 min-h-[80px]">
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        {activeUnits.filter(u => u.status === 'DISPONÍVEL').map(unit => (
                          <div
                            key={unit.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, unit)}
                            className="bg-white rounded-lg shadow-sm border-4 border-emerald-400 hover:border-emerald-500 transition-all cursor-move active:cursor-grabbing active:scale-95 overflow-hidden"
                          >
                            <div className="bg-emerald-600 text-white px-3 py-1.5 flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                <span className="bg-black text-white px-2 py-0.5 rounded text-[10px] font-black uppercase shadow-sm">
                                  {unit.type} {unit.plate}
                                </span>
                                <button
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelectedUnit(unit); setIsUnitModalOpen(true); }}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="p-0.5 bg-white/20 hover:bg-white/30 text-white rounded transition-colors"
                                title="Ver Equipe"
                              >
                                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                                  </svg>
                                </button>
                              </div>
                              <span className="text-xs">✅</span>
                            </div>
                            <div className="p-3">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-2 truncate">
                                {unit.base === 'BASE DECENTRALIZADA' ? unit.baseName || unit.base : unit.base}
                              </p>
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => openWhatsApp(unit)}
                                  className="flex-1 bg-green-600 text-white border border-green-700 text-[9px] font-black py-1.5 rounded hover:bg-green-700 transition-colors flex items-center justify-center shadow-sm"
                                  title="WhatsApp"
                                >
                                  WHATSAPP
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                        {activeUnits.filter(u => u.status === 'DISPONÍVEL').length === 0 && (
                          <div className="col-span-full py-4 text-center border-2 border-dashed border-emerald-200/50 rounded-lg">
                            <p className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Vazio</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Occupied Column */}
                  <div
                    className="bg-white rounded-xl border-2 border-orange-100 overflow-hidden shadow-sm shrink-0"
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, 'OCUPADA')}
                  >
                    <div className="bg-orange-50 px-3 py-2 border-b-2 border-orange-100 flex items-center justify-between">
                      <h3 className="text-xs font-black text-orange-600 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-orange-500 shadow-sm"></span>
                        Em Ocorrência
                      </h3>
                      <span className="bg-orange-500 text-white px-3 py-1 rounded-full text-[10px] font-black shadow-lg shadow-orange-100 border border-orange-400">
                        {activeUnits.filter(u => u.status === 'OCUPADA').length}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 min-h-[80px]">
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        {activeUnits.filter(u => u.status === 'OCUPADA').map(unit => (
                          <div
                            key={unit.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, unit)}
                            className="bg-white rounded-lg shadow-[0_0_15px_rgba(239,68,68,0.6)] border-4 border-red-500 hover:border-red-600 transition-all cursor-move active:cursor-grabbing active:scale-95 animate-[pulse_1.5s_ease-in-out_infinite] overflow-hidden"
                          >
                            <div className="bg-red-600 text-white px-3 py-1.5 flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                <span className="bg-black text-white px-2 py-0.5 rounded text-[10px] font-black uppercase shadow-sm">
                                  {unit.type} {unit.plate}
                                </span>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setSelectedUnit(unit); setIsUnitModalOpen(true); }}
                                  className="p-0.5 bg-white/20 hover:bg-white/30 text-white rounded transition-colors"
                                  title="Ver Equipe"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                                  </svg>
                                </button>
                              </div>
                              {calls.find(c => c.id === unit.current_incident_id)?.status === 'Realizado' ? (
                                <div className="bg-emerald-500 p-0.5 rounded-full shadow-lg shadow-emerald-500/50">
                                  <span className="text-xs font-bold text-white">✓</span>
                                </div>
                              ) : (
                                <div className="bg-red-500 p-0.5 rounded-full animate-pulse">
                                  <span className="text-xs">🚨</span>
                                </div>
                              )}
                            </div>
                            <div className="p-3">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-2 truncate">
                                {unit.base === 'BASE DECENTRALIZADA' ? unit.baseName || unit.base : unit.base}
                              </p>
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => openWhatsApp(unit)}
                                  className="flex-1 bg-green-600 text-white border border-green-700 text-[9px] font-black py-1.5 rounded hover:bg-green-700 transition-colors flex items-center justify-center shadow-sm"
                                  title="WhatsApp"
                                >
                                  WHATSAPP
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                        {activeUnits.filter(u => u.status === 'OCUPADA').length === 0 && (
                          <div className="col-span-full py-4 text-center border-2 border-dashed border-orange-200/50 rounded-lg">
                            <p className="text-[9px] font-black text-orange-400 uppercase tracking-widest">Vazio</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Down/Baixada Column */}
                  <div
                    className="bg-white rounded-xl border-2 border-red-100 overflow-hidden shadow-sm shrink-0"
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, 'BAIXADA')}
                  >
                    <div className="bg-red-50 px-3 py-2 border-b-2 border-red-100 flex items-center justify-between">
                      <h3 className="text-xs font-black text-red-600 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500 shadow-sm"></span>
                        Baixadas
                      </h3>
                      <span className="bg-red-600 text-white px-3 py-1 rounded-full text-[10px] font-black shadow-lg shadow-red-100 border border-red-400">
                        {activeUnits.filter(u => u.status === 'BAIXADA').length}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 min-h-[80px]">
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        {activeUnits.filter(u => u.status === 'BAIXADA').map(unit => (
                          <div
                            key={unit.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, unit)}
                            className="bg-white rounded-lg shadow-sm border-4 border-slate-200 opacity-60 hover:opacity-100 transition-all cursor-move active:cursor-grabbing grayscale hover:grayscale-0 overflow-hidden"
                          >
                            <div className="bg-neutral-900 text-white px-3 py-1.5 flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                <span className="bg-black text-white px-2 py-0.5 rounded text-[10px] font-black uppercase shadow-sm border border-slate-700">
                                  {unit.type} {unit.plate}
                                </span>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setSelectedUnit(unit); setIsUnitModalOpen(true); }}
                                  className="p-0.5 bg-white/20 hover:bg-white/30 text-white rounded transition-colors"
                                  title="Ver Equipe"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                            <div className="p-3">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-2 truncate">
                                {unit.base === 'BASE DECENTRALIZADA' ? unit.baseName || unit.base : unit.base}
                              </p>
                              {unit.reason && (
                                <div className="mb-2 bg-red-50 p-1 rounded border border-red-100">
                                  <p className="text-[8px] text-red-500 font-bold uppercase truncate">Motivo: {unit.reason}</p>
                                </div>
                              )}
                              <div className="flex gap-1.5 pointer-events-none opacity-50">
                                <button className="flex-1 bg-slate-100 text-slate-400 border-2 border-slate-300 text-[9px] font-black py-1.5 rounded flex items-center justify-center">
                                  WHATSAPP
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                        {activeUnits.filter(u => u.status === 'BAIXADA').length === 0 && (
                          <div className="col-span-full py-4 text-center border-2 border-dashed border-red-200/50 rounded-lg">
                            <p className="text-[9px] font-black text-red-400 uppercase tracking-widest">Vazio</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'OCORRENCIAS' && (
            <div className="xl:col-span-12 flex flex-col gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
                <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest">Painel de Ocorrências</h2>
                <span className="bg-red-600 text-white px-4 py-1.5 rounded-full text-[10px] font-black shadow-lg shadow-red-200 animate-pulse border-2 border-white">
                  {calls.length} ATIVAS
                </span>
              </div>

              <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 to-red-600"></div>
                <div className="flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-red-600 border-b border-red-700 text-[10px] font-black uppercase text-white shadow-sm">
                        <th className="py-5 px-6 border-r border-red-500/30">N.º OCORRÊNCIA</th>
                        <th className="py-5 px-6 border-r border-red-500/30">MOTIVO / SOLICITANTE</th>
                        <th className="py-5 px-6 border-r border-red-500/30">LOCAL DA OCORRÊNCIA</th>
                        <th className="py-5 px-6 text-center border-r border-red-500/30">PRIORIDADE</th>
                        <th className="py-5 px-6 text-center border-r border-red-500/30">VIATURA</th>
                        <th className="py-5 px-6 text-center border-r border-red-500/30">TEMPO ATEND.</th>
                        <th className="py-5 px-6 text-right">AÇÕES</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {calls.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-20 text-center">
                            <div className="flex flex-col items-center justify-center gap-4">
                              <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-4xl shadow-inner mb-2">🔍</div>
                              <div>
                                <p className="text-slate-400 font-black uppercase tracking-widest text-sm">Nenhuma ocorrência ativa</p>
                                <p className="text-slate-300 font-bold text-xs mt-1 uppercase tracking-tighter">Aguardando novos chamados do sistema</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        calls.map((call, index) => (
                          <tr key={call.id} className={`transition-colors border-b border-slate-200 hover:bg-blue-50 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                            <td className="py-4 px-6 border-r border-slate-200">
                              <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-black text-xs">#{call.id}</span>
                              <div className="text-[10px] font-bold text-slate-400 mt-2 flex items-center gap-1">
                                <span>🕒</span> {call.timestamp}
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase mt-2 block w-fit ${call.status === 'Despachado' ? 'bg-orange-100 text-orange-600' :
                                call.status === 'VTR NO QTH' ? 'bg-emerald-100 text-emerald-600' :
                                call.status === 'Em Atendimento' ? 'bg-green-100 text-green-600' :
                                  'bg-blue-100 text-blue-600'
                                }`}>
                                {call.status === 'Em Regulação' ? 'COM MÉDICO' : call.status}
                              </span>
                            </td>
                            <td className="py-4 px-6 border-r border-slate-200">
                              <p className="font-black text-slate-800 text-sm">{call.motivo}</p>
                              <div className="flex items-center justify-between group mt-1">
                                <p className="text-[10px] text-slate-500 uppercase font-bold">{call.solicitante}</p>
                                <button 
                                  onClick={() => {
                                    setSelectedCallForContact(call);
                                    setContactModalOpen(true);
                                  }}
                                  className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center"
                                  title="Contatar Solicitante"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                                  </svg>
                                </button>
                              </div>
                            </td>
                            <td className="py-4 px-4 text-xs text-slate-500 border-r border-slate-200 min-w-[120px]">
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => toggleAddressExpand(call.id)}
                                  className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${expandedAddressIds.has(call.id) ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                                  title={expandedAddressIds.has(call.id) ? "Fechar Endereço" : "Abrir Endereço"}
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-300 ${expandedAddressIds.has(call.id) ? 'rotate-90' : ''}`}>
                                    <polyline points="9 18 15 12 9 6"></polyline>
                                  </svg>
                                </button>

                                <div className={`transition-all duration-300 font-mono truncate max-w-[100px] ${expandedAddressIds.has(call.id) ? 'max-w-none text-slate-800 font-bold' : 'text-slate-300'}`}>
                                  {expandedAddressIds.has(call.id) 
                                    ? (revealedAddressIds.has(call.id) ? call.endereco : '••••••••••••••••••••') 
                                    : '••••••••'}
                                </div>

                                {expandedAddressIds.has(call.id) && (
                                  <button 
                                    onClick={() => toggleAddressReveal(call.id)}
                                    className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${revealedAddressIds.has(call.id) ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                                    title={revealedAddressIds.has(call.id) ? "Ocultar" : "Mostrar"}
                                  >
                                    {revealedAddressIds.has(call.id) ? (
                                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
                                        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
                                        <path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
                                        <line x1="2" y1="2" x2="22" y2="22"/>
                                      </svg>
                                    ) : (
                                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                                        <circle cx="12" cy="12" r="3"/>
                                      </svg>
                                    )}
                                  </button>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 mt-1 italic">{call.referencia || 'Sem referência'}</p>
                              {call.endereco && (
                                <button
                                  onClick={() => openMap(call)}
                                  className="mt-2 text-[9px] font-black text-blue-600 uppercase hover:underline flex items-center gap-1"
                                >
                                  📍 ABRIR MAPA
                                </button>
                              )}
                            </td>
                            <td className="py-4 px-6 text-center border-r border-slate-200">
                              {(() => {
                                const complexity = getComplexity(call.motivo);
                                if (complexity === 'ALTA') {
                                  return (
                                    <span className="px-3 py-1 bg-red-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest border border-red-700 shadow-sm animate-pulse block w-20 mx-auto">
                                      ALTA
                                    </span>
                                  );
                                }
                                if (complexity === 'MÉDIA') {
                                  return (
                                    <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-200 block w-20 mx-auto">
                                      MÉDIA
                                    </span>
                                  );
                                }
                                return (
                                  <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-green-200 block w-20 mx-auto">
                                    BAIXA
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="py-4 px-6 text-center border-r border-slate-200">
                              {(() => {
                                // Prioridade para dados salvos no chamado
                                if (call.assignedUnitId) {
                                  return (
                                    <div className="flex items-center justify-center">
                                      <div className="relative group cursor-help">
                                        <span className="px-3 py-1 bg-slate-900 text-white rounded-lg text-[10px] font-black uppercase tracking-widest border border-slate-800 shadow-sm">
                                          {call.assignedUnitType} {call.assignedUnitId.replace('VTR-', '')}
                                        </span>
                                        {call.status === 'Despachado' && (
                                          <div 
                                            className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                            title="Ocorrência não aceita"
                                          >
                                            ✕
                                          </div>
                                        )}
                                        {call.status === 'Em Atendimento' && (
                                          <div 
                                            className="absolute -top-2 -right-2 w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                            title="Ocorrência aceita"
                                          >
                                            ✓
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                }

                                // Fallback para busca nas unidades ativas
                                const assignedUnit = activeUnits.find(u => u.current_incident_id === call.id);
                                if (assignedUnit) {
                                  return (
                                    <div className="flex items-center justify-center">
                                      <div className="relative group cursor-help">
                                        <span className="px-3 py-1 bg-slate-900 text-white rounded-lg text-[10px] font-black uppercase tracking-widest border border-slate-800 shadow-sm">
                                          {assignedUnit.type} {assignedUnit.id.replace('VTR-', '')}
                                        </span>
                                        {call.status === 'Despachado' && (
                                          <div 
                                            className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                            title="Ocorrência não aceita"
                                          >
                                            ✕
                                          </div>
                                        )}
                                        {call.status === 'Em Atendimento' && (
                                          <div 
                                            className="absolute -top-2 -right-2 w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                            title="Ocorrência aceita"
                                          >
                                            ✓
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                }
                                if (call.status === 'VTR NO QTH') {
                                  return (
                                    <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-lg text-[9px] font-black uppercase tracking-widest border border-emerald-200 animate-pulse">
                                      VTR NO QTH
                                    </span>
                                  );
                                }
                                if (call.status !== 'Realizado') {
                                  return <span className="px-2 py-1 bg-orange-50 text-orange-600 rounded-lg text-[9px] font-black uppercase tracking-widest border border-orange-100 animate-pulse">AGUARDANDO</span>;
                                }
                                return <span className="text-slate-300 text-xs">-</span>;
                              })()}
                            </td>
                            <td className="py-4 px-6 text-center border-r border-slate-200">
                              <div className="flex flex-col items-center justify-center">
                                <span className="text-xs font-black text-slate-700 font-mono bg-slate-100 px-2 py-1 rounded border border-slate-200">
                                  {call.radioTime || '00:00:00'}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => { setSelectedCall(call); setIsDetailsModalOpen(true); }}
                                  className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition-all shadow-sm"
                                  title="Dados Ocorrência"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                                </button>
                                <button
                                  onClick={() => openWhatsAppForCall(call)}
                                  className="w-8 h-8 rounded-xl bg-green-50 text-green-600 hover:bg-green-100 flex items-center justify-center transition-all shadow-sm"
                                  title="WhatsApp da Viatura"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                </button>
                                {call.status === 'Realizado' ? null : call.fastTrack === true && call.fastTrackStatus === 'dispatched' ? (
                                  !call.regulationFinished ? (
                                    <span className="px-4 py-2 rounded-xl text-slate-500 bg-slate-200 border border-slate-300 font-black text-[10px] uppercase flex items-center cursor-not-allowed gap-1" title="Aguardando finalização do médico">
                                      <span>⏳</span> Aguardando Médico
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() => handleFastTrackFinalizeClick(call)}
                                      className="px-4 py-2 rounded-xl text-white bg-blue-600 hover:bg-blue-700 font-black text-[10px] uppercase transition-all shadow-lg shadow-blue-200 flex items-center gap-1"
                                    >
                                      <span>📝</span> Finalizar
                                    </button>
                                  )
                                ) : call.fastTrack === true && call.fastTrackStatus === 'pending_radio' ? (
                                   <button
                                    onClick={() => {
                                      setFastTrackCall(call); // Reabre o modal de sirene se estiver pendente
                                      setAtendimentoStartTime(new Date());
                                    }}
                                    className="px-4 py-2 rounded-xl text-white bg-red-600 hover:bg-red-700 font-black text-[10px] uppercase transition-all shadow-lg shadow-red-200 animate-pulse"
                                  >
                                    🚨 Despachar
                                  </button>
                                ) : call.status === 'Despachado' ? (
                                  <span className="px-4 py-2 rounded-xl text-orange-600 bg-orange-100 border border-orange-200 font-black text-[10px] uppercase flex items-center">
                                    Aguardando Aceite
                                  </span>
                                ) : call.status === 'Em Atendimento' ? (
                                  <span className="px-4 py-2 rounded-xl text-green-600 bg-green-100 border border-green-200 font-black text-[10px] uppercase flex items-center">
                                    Em Atendimento
                                  </span>
                                ) : call.status === 'VTR NO QTH' ? (
                                  <span className="px-4 py-2 rounded-xl text-emerald-600 bg-emerald-100 border border-emerald-200 font-black text-[10px] uppercase flex items-center">
                                    VTR no QTH
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => { 
                                      setSelectedCallForDispatch(call); 
                                      setAtendimentoStartTime(new Date());
                                      setIsDispatchModalOpen(true); 
                                    }}
                                    className="px-4 py-2 rounded-xl text-white bg-red-600 hover:bg-red-700 font-black text-[10px] uppercase transition-all shadow-lg shadow-red-200"
                                  >
                                    Despachar
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'HISTORICO' && (
            <div className="xl:col-span-12 flex flex-col gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
                <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest">Histórico de Ocorrências</h2>
                <span className="bg-slate-800 text-white px-4 py-1.5 rounded-full text-[10px] font-black shadow-lg shadow-slate-400 border-2 border-white">
                  {calls.filter(c => c.status === 'Realizado' || c.status === 'QTA').length} REGISTROS
                </span>
              </div>

              <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-slate-700 to-slate-800"></div>
                <div className="flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-800 border-b border-slate-700 text-[10px] font-black uppercase text-white shadow-sm">
                        <th className="py-5 px-6 border-r border-slate-600/30">N.º OCORRÊNCIA</th>
                        <th className="py-5 px-6 border-r border-slate-600/30">MOTIVO / SOLICITANTE</th>
                        <th className="py-5 px-6 border-r border-slate-600/30">STATUS FINAL</th>
                        <th className="py-5 px-6 text-center border-r border-slate-600/30">VIATURA</th>
                        <th className="py-5 px-6 text-center border-r border-slate-600/30">TEMPO ATEND.</th>
                        <th className="py-5 px-6 text-right">AÇÕES</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {calls.filter(c => c.status === 'Realizado' || c.status === 'QTA').length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-20 text-center">
                            <div className="flex flex-col items-center justify-center gap-4">
                              <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-4xl shadow-inner mb-2">📂</div>
                              <div>
                                <p className="text-slate-400 font-black uppercase tracking-widest text-sm">Histórico Vazio</p>
                                <p className="text-slate-300 font-bold text-xs mt-1 uppercase tracking-tighter">Nenhuma ocorrência finalizada ou QTA</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        calls.filter(c => c.status === 'Realizado' || c.status === 'QTA').map((call, index) => (
                          <tr key={call.id} className={`transition-colors border-b border-slate-200 hover:bg-slate-50 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                            <td className="py-4 px-6 border-r border-slate-200">
                              <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-black text-xs">#{call.id}</span>
                              <div className="text-[10px] font-bold text-slate-400 mt-2 flex items-center gap-1">
                                <span>🕒</span> {call.timestamp}
                              </div>
                            </td>
                            <td className="py-4 px-6 border-r border-slate-200">
                              <p className="font-black text-slate-800 text-sm">{call.motivo}</p>
                              <div className="flex items-center justify-between group mt-1">
                                <p className="text-[10px] text-slate-500 uppercase font-bold">{call.solicitante}</p>
                                <button 
                                  onClick={() => {
                                    setSelectedCallForContact(call);
                                    setContactModalOpen(true);
                                  }}
                                  className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center"
                                  title="Contatar Solicitante"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                                  </svg>
                                </button>
                              </div>
                            </td>
                            <td className="py-4 px-6 border-r border-slate-200">
                                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                                    call.status === 'Realizado' 
                                    ? 'bg-emerald-100 text-emerald-600 border-emerald-200' 
                                    : 'bg-slate-100 text-slate-600 border-slate-300'
                                }`}>
                                    {call.status}
                                </span>
                            </td>
                            <td className="py-4 px-6 text-center border-r border-slate-200">
                                {call.assignedUnitId ? (
                                    <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-widest border border-slate-200">
                                        {call.assignedUnitType} {call.assignedUnitId.replace('VTR-', '')}
                                    </span>
                                ) : (
                                    <span className="text-slate-300 text-xs">-</span>
                                )}
                              </td>
                              <td className="py-4 px-6 text-center border-r border-slate-200">
                                <div className="flex flex-col items-center justify-center">
                                  <span className="text-xs font-black text-slate-700 font-mono bg-slate-100 px-2 py-1 rounded border border-slate-200">
                                    {call.radioTime || '00:00:00'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-6 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setSelectedCallForPrint(call);
                                    setShowPrintModal(true);
                                  }}
                                  className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition-all shadow-sm border border-blue-100"
                                  title="Imprimir"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                                </button>
                                <button
                                  onClick={() => handleSendWhatsApp(call)}
                                  className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 flex items-center justify-center transition-all shadow-sm border border-emerald-100"
                                  title="Enviar via WhatsApp"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                </button>
                                <button
                                  onClick={() => { setSelectedCall(call); setIsDetailsModalOpen(true); }}
                                  className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center transition-all shadow-sm"
                                  title="Dados Ocorrência"
                                >
                                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal de Dados Ocorrência */}
      {
        isDetailsModalOpen && selectedCall && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-4xl rounded-[2.5rem] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="bg-slate-50 p-6 flex justify-between items-center border-b border-slate-100">
                <h2 className="text-lg font-black uppercase tracking-widest text-slate-800 flex items-center gap-3">
                  <span className="text-2xl">📋</span> Dados Ocorrência #{selectedCall.id}
                </h2>
                <button onClick={() => setIsDetailsModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-red-600 transition-all font-bold">✕</button>
              </div>

              <div className="p-8 overflow-y-auto space-y-8 bg-white">
                {/* Dados Básicos */}
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                  <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-600 rounded-full"></span>
                    Dados do Solicitante
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Solicitante</p>
                      <p className="font-bold text-slate-800">{selectedCall.solicitante}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Telefone</p>
                      <p className="font-bold text-slate-800">{selectedCall.telefone}</p>
                    </div>
                    <div className="md:col-span-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Motivo/Queixa</p>
                      <p className="font-bold text-slate-800 text-lg">{selectedCall.motivo}</p>
                    </div>
                    <div className="md:col-span-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Local</p>
                      <p className="font-bold text-slate-800">{selectedCall.endereco}</p>
                      <p className="text-xs text-slate-500 mt-1 italic">Ref: {selectedCall.referencia}</p>
                    </div>
                  </div>
                </div>

                {/* Classificação Médica */}
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                  <h3 className="text-xs font-black text-red-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-red-600 rounded-full"></span>
                    Classificação Médica Oficial
                  </h3>

                  {selectedCall.medicalClassification ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Natureza</p>
                          <p className="font-black text-slate-800 text-sm">{selectedCall.medicalClassification.natureza}</p>
                        </div>
                        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Complexidade</p>
                          <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase mt-1 ${selectedCall.medicalClassification.complexidade === 'ALTA' ? 'bg-red-100 text-red-600 border border-red-200' :
                            selectedCall.medicalClassification.complexidade === 'MÉDIA' ? 'bg-orange-100 text-orange-600 border border-orange-200' :
                              'bg-emerald-100 text-emerald-600 border border-emerald-200'
                            }`}>
                            {selectedCall.medicalClassification.complexidade}
                          </span>
                        </div>
                        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Tipo de Serviço</p>
                          <p className="font-black text-slate-800 text-sm">{selectedCall.medicalClassification.tipoServico}</p>
                        </div>
                      </div>

                      {selectedCall.medicalClassification.tipoServico === 'Atendimento' && (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Viatura Solicitada</p>
                              <p className="font-black text-slate-800 text-lg">{selectedCall.medicalClassification.tipoViatura}</p>
                            </div>
                          </div>

                          {selectedCall.medicalClassification.triagemMedica && (
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Triagem Médica</p>
                              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.triagemMedica}</p>
                            </div>
                          )}

                          {(selectedCall.medicalClassification.sinaisVitais) && (
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Sinais Vitais</p>
                              <p className="text-sm text-slate-600 leading-relaxed">{selectedCall.medicalClassification.sinaisVitais}</p>
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {selectedCall.medicalClassification.origem && (
                              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Origem</p>
                                <p className="text-sm text-slate-800">{selectedCall.medicalClassification.origem}</p>
                              </div>
                            )}
                            {selectedCall.medicalClassification.destino && (
                              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Destino</p>
                                <p className="text-sm text-slate-800">{selectedCall.medicalClassification.destino}</p>
                              </div>
                            )}
                          </div>

                          {selectedCall.medicalClassification.observacoes && (
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Observações Médicas</p>
                              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.observacoes}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50">
                      <p className="text-slate-400 font-bold italic">Aguardando classificação do médico regulador.</p>
                    </div>
                  )}
                </div>

                {/* DADOS RÁDIO (LOGÍSTICA) */}
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                  <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-600 rounded-full"></span>
                    Logística (Rádio)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Viatura Atribuída</p>
                      <p className="font-black text-slate-800 text-lg">
                        {selectedCall.assignedUnitId ? `${selectedCall.assignedUnitType || 'VTR'} ${selectedCall.assignedUnitId}` : 'AGUARDANDO DESPACHO'}
                      </p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Status Logístico</p>
                      <p className="font-bold text-slate-800">{selectedCall.status}</p>
                    </div>
                  </div>
                </div>

                {/* DADOS SOCORRISTA (ATENDIMENTO) */}
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                  <h3 className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-emerald-600 rounded-full"></span>
                    Atendimento (Socorrista)
                  </h3>
                  {selectedCall.relatorioAtendimento ? (
                    <div className="space-y-4">
                      <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm">
                        <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-2 border-b border-emerald-100 pb-1">Sinais Vitais</p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold text-slate-700">
                          <div><span className="text-emerald-500">PA:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.paSistolica || '--'}x{selectedCall.relatorioAtendimento.sinaisVitais?.paDiastolica || '--'}</div>
                          <div><span className="text-emerald-500">FC:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.fc || '--'} bpm</div>
                          <div><span className="text-emerald-500">SpO2:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.spo2 || '--'}%</div>
                          <div><span className="text-emerald-500">GCS:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.glasgow || '--'}</div>
                        </div>
                      </div>
                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Relatório da Equipe</p>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{selectedCall.relatorioAtendimento.relatorio || 'Sem relatório textual.'}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-xl">
                       <p className="text-xs font-bold text-slate-400 italic">Relatório de atendimento não preenchido.</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 p-6 border-t border-slate-200">
                <button
                  onClick={() => setIsDetailsModalOpen(false)}
                  className="w-full bg-slate-200 hover:bg-slate-300 text-slate-700 p-4 rounded-xl font-black uppercase text-xs tracking-widest transition-all"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Modal de Equipe (Unit Modal) */}
      {
        isUnitModalOpen && selectedUnit && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-md rounded-[3rem] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300 border-4 border-white">
              {/* Header do Modal */}
              <div className="relative h-32 bg-gradient-to-br from-slate-800 to-slate-900 p-8 flex flex-col justify-end overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-bl-full -mr-10 -mt-10"></div>
                <div className="absolute top-6 right-6">
                  <button
                    onClick={(e) => { e.stopPropagation(); setIsUnitModalOpen(false); }}
                    className="w-10 h-10 flex items-center justify-center rounded-2xl bg-white/10 hover:bg-white/20 text-white transition-all backdrop-blur-md group z-50 cursor-pointer relative"
                  >
                    <span className="text-xl group-hover:rotate-90 transition-transform duration-300">✕</span>
                  </button>
                </div>
                <div className="relative">
                  <span className="inline-block px-3 py-1 bg-blue-500 text-white text-[10px] font-black rounded-lg uppercase tracking-widest mb-2 shadow-lg shadow-blue-500/20">
                    {selectedUnit.type}
                  </span>
                  <h2 className="text-2xl font-black text-white tracking-tight">
                    Viatura {selectedUnit.plate}
                  </h2>
                </div>
              </div>

              {/* Conteúdo do Modal */}
              <div className="p-8 space-y-4 bg-slate-50/50">
                <div className="grid gap-4">
                  {selectedUnit.type === 'USA' && (
                    <>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">🩺</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Médico(a) de Plantão</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.doctor || 'Posto Vago'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">💊</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Enfermeiro(a)</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.nurse || 'Posto Vago'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">🚐</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Condutor Socorrista</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.driver || 'Posto Vago'}</p>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {selectedUnit.type === 'USB' && (
                    <>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">📋</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Técnico(a) de Enfermagem</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.tech || 'Posto Vago'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">🚐</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Condutor Socorrista</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.driver || 'Posto Vago'}</p>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {selectedUnit.type === 'MOTOLANCIA' && (
                    <>
                      <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">🏍️</div>
                          <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Identificação da Moto</p>
                            <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.motoNumber || 'N/A'}</p>
                          </div>
                        </div>
                      </div>
                      {selectedUnit.team.members && selectedUnit.team.members.length > 0 ? (
                        selectedUnit.team.members.map((member, idx) => (
                          <div key={idx} className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">👤</div>
                              <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Socorrista {idx + 1}</p>
                                <p className="font-bold text-slate-800 text-lg">{member || 'Não informado'}</p>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="group bg-white p-5 rounded-[2rem] border-2 border-slate-100 hover:border-blue-100 transition-all shadow-sm">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-xl group-hover:scale-110 transition-transform">👤</div>
                            <div>
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nome da Equipe</p>
                              <p className="font-bold text-slate-800 text-lg">{selectedUnit.team.teamName || 'Posto Vago'}</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <button
                  onClick={() => setIsUnitModalOpen(false)}
                  className="w-full bg-slate-900 text-white p-5 rounded-[1.5rem] font-black uppercase text-xs tracking-[0.2em] hover:bg-slate-800 active:scale-[0.98] transition-all shadow-xl shadow-slate-200"
                >
                  Fechar Painel
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Modal de Alerta de Viatura Não Encontrada */}
      {showNoUnitModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl p-6 shadow-2xl max-w-sm w-full mx-4 animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center text-red-500 shadow-sm">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-800">Viatura Não Vinculada</h3>
                <p className="text-sm font-medium text-slate-500 mt-2">
                  Nenhuma viatura despachada foi encontrada para esta ocorrência. Verifique se o despacho foi concluído corretamente.
                </p>
              </div>
              <button
                onClick={() => setShowNoUnitModal(false)}
                className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all active:scale-95"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Maps Modal */}
      {showGoogleMapsModal && selectedMapCall && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4">
          <div className="bg-white w-full h-full max-w-7xl max-h-[90vh] rounded-[3.5rem] shadow-2xl overflow-hidden border-4 border-emerald-500 flex flex-col">
            <div className="bg-emerald-600 p-6 text-white flex justify-between items-center">
              <h3 className="text-xl font-black uppercase tracking-tight">🗺️ Navegação Tática Google</h3>
              <button onClick={() => setShowGoogleMapsModal(false)} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/20 hover:bg-red-600 transition-all">✕</button>
            </div>
            <div className="flex-1 relative">
              <iframe src={`https://maps.google.com/maps?q=${encodeURIComponent(selectedMapCall.endereco)}&output=embed`} className="w-full h-full border-none" allowFullScreen loading="lazy"></iframe>
              <div className="absolute top-6 right-6 bg-white/95 backdrop-blur p-6 rounded-[2.5rem] border-2 border-emerald-100 shadow-2xl max-w-sm w-full space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="border-b border-emerald-50 pb-2 flex items-center gap-2 sticky top-0 bg-white/95 backdrop-blur pt-1 z-10">
                  <span className="text-xl">🚑</span>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Ficha de Triagem</p>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Solicitante</p>
                      <p className="text-xs font-black text-slate-900 leading-tight">{selectedMapCall.solicitante || 'NÃO IDENTIFICADO'}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Telefone</p>
                      <p className="text-xs font-black text-slate-900 leading-tight">{selectedMapCall.telefone || '-'}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase">Local do Resgate</p>
                    <p className="text-xs font-bold text-slate-800 leading-tight">{selectedMapCall.endereco}</p>
                  </div>

                  {selectedMapCall.referencia && (
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Ponto de Referência</p>
                      <p className="text-xs font-medium text-slate-600 italic">"{selectedMapCall.referencia}"</p>
                    </div>
                  )}

                  <div className="bg-red-50 p-3 rounded-xl border border-red-100">
                    <p className="text-[9px] font-black text-red-400 uppercase">Natureza</p>
                    <p className="text-sm font-black text-red-700">{selectedMapCall.motivo || 'NÃO INFORMADO'}</p>
                  </div>

                  {selectedMapCall.observacoes && (
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Observações</p>
                      <p className="text-xs font-medium text-slate-600">{selectedMapCall.observacoes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Seleção de Todas as Viaturas */}
      {showAllUnitsModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-4xl rounded-[3rem] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border-4 border-slate-200 animate-in zoom-in-95 duration-300">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🚑</span>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-widest">Selecionar Viatura</h2>
                  <p className="text-[10px] opacity-60 font-bold uppercase">Clique em uma viatura para selecioná-la para o despacho</p>
                </div>
              </div>
              <button
                onClick={() => setShowAllUnitsModal(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors font-black"
              >
                ✕
              </button>
            </div>

            <div className="p-8 overflow-y-auto grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 bg-slate-50">
              {activeUnits.map((unit) => (
                <div
                  key={unit.id}
                  onClick={() => {
                    setSelectedUnitForDispatch(unit);
                    setShowAllUnitsModal(false);
                    setNotification({
                      message: `Viatura ${unit.type} ${unit.plate} selecionada.`,
                      type: 'success'
                    });
                  }}
                  className={`p-5 rounded-2xl border-2 transition-all cursor-pointer group hover:scale-[1.02] active:scale-95 shadow-sm ${selectedUnitForDispatch?.id === unit.id
                    ? 'border-blue-500 bg-blue-50 ring-4 ring-blue-100'
                    : 'border-white bg-white hover:border-blue-200'
                    }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <span className="px-3 py-1 bg-slate-900 text-white text-[10px] font-black rounded-lg uppercase tracking-widest">
                      {unit.type} {unit.plate}
                    </span>
                    <span className={`text-[8px] px-2 py-0.5 rounded-full font-black uppercase tracking-widest border ${unit.status === 'DISPONÍVEL' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                      unit.status === 'OCUPADA' ? 'bg-orange-50 text-orange-600 border-orange-100' :
                        'bg-red-50 text-red-600 border-red-100'
                      }`}>
                      {unit.status}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">Base: {unit.baseName || unit.base}</p>
                    <p className="text-[10px] font-bold text-slate-600 truncate">
                      👤 {unit.team.driver || 'Sem condutor'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center">
                    <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">Selecionar</span>
                    <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-blue-500 group-hover:text-white transition-all">
                      →
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-6 bg-white border-t-2 border-slate-100 flex justify-center">
              <button
                onClick={() => setShowAllUnitsModal(false)}
                className="px-8 py-3 bg-slate-900 text-white rounded-xl font-black text-[10px] uppercase tracking-[0.2em] hover:bg-black transition-all shadow-lg"
              >
                Voltar ao Despacho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fast Track Modal - Estilo Visual Idêntico ao do Médico */}
      {fastTrackCall && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#990000]/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-[#990000] rounded-[3rem] overflow-hidden max-w-2xl w-full shadow-[0_0_100px_rgba(153,0,0,0.6)] border-8 border-white/20 animate-in zoom-in-95 flex flex-col max-h-[90vh] relative">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/30 animate-pulse"></div>
            
            {/* Siren Animation Header */}
            <div className="p-10 pb-0 text-center relative z-10">
                <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-6 animate-bounce shadow-xl border-4 border-white/10">
                  <span className="text-5xl">🚨</span>
                </div>
                <h2 className="text-3xl font-black text-white uppercase tracking-tighter mb-2 animate-pulse drop-shadow-lg">
                  SOLICITAÇÃO DE FAST TRACK!
                </h2>
                <p className="text-sm font-bold text-red-100 uppercase tracking-widest bg-red-900/50 px-4 py-2 rounded-full inline-block mt-2 border border-white/10">
                  Alta Complexidade - Ação Imediata Requerida
                </p>
            </div>

            <div className="p-8 overflow-y-auto space-y-6">
              {/* Call Details Card */}
              <div className="bg-white/10 p-6 rounded-3xl border-2 border-white/20 shadow-lg backdrop-blur-sm">
                <div className="flex flex-col items-center text-center mb-6">
                   <p className="text-[10px] font-black text-red-200 uppercase tracking-[0.2em] mb-1">NATUREZA DA OCORRÊNCIA</p>
                   <p className="text-3xl font-black text-white uppercase drop-shadow-md">{fastTrackCall.motivo}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-black/20 p-4 rounded-2xl border border-white/5">
                  <div>
                    <p className="text-[10px] font-black text-red-200 uppercase tracking-widest mb-1">Solicitante</p>
                    <p className="font-bold text-white text-lg truncate">{fastTrackCall.solicitante}</p>
                  </div>
                   <div>
                    <p className="text-[10px] font-black text-red-200 uppercase tracking-widest mb-1">Local</p>
                    <p className="font-bold text-white text-lg truncate">{fastTrackCall.endereco}</p>
                  </div>
                </div>
              </div>

              {/* Unit Selection */}
              <div className="bg-white p-6 rounded-3xl shadow-xl">
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse"></span>
                  Selecione uma Viatura para Despacho
                </h4>
                <div className="flex flex-col gap-4">
                  <select
                    value={selectedFastTrackUnitId}
                    onChange={(e) => setSelectedFastTrackUnitId(e.target.value)}
                    className="w-full p-4 rounded-xl bg-slate-100 border-2 border-slate-200 text-slate-800 font-bold uppercase focus:outline-none focus:border-red-500 focus:bg-white transition-all text-sm"
                  >
                    <option value="">-- Selecione a viatura --</option>
                    {activeUnits.filter(u => u.status === 'DISPONÍVEL').map(unit => (
                      <option key={unit.id} value={unit.id}>
                        {unit.type} {unit.plate} - {unit.baseName || unit.base}
                      </option>
                    ))}
                  </select>

                  <button
                    disabled={!selectedFastTrackUnitId}
                    onClick={() => {
                      const unit = activeUnits.find(u => u.id === selectedFastTrackUnitId);
                      if (unit) {
                         if (sirenAudioRef.current) {
                            sirenAudioRef.current.pause();
                            sirenAudioRef.current.currentTime = 0;
                          }
                          handleFastTrackDispatch(unit);
                      }
                    }}
                    className="w-full py-5 bg-red-600 text-white rounded-xl font-black text-sm uppercase tracking-widest hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-red-200 flex items-center justify-center gap-3 active:scale-95"
                  >
                    <span>🚀</span>
                    CONFIRMAR DESPACHO IMEDIATO
                  </button>
                  
                  {activeUnits.filter(u => u.status === 'DISPONÍVEL').length === 0 && (
                    <p className="text-center text-[10px] font-bold text-red-500 uppercase tracking-widest mt-2 bg-red-50 p-2 rounded-lg">
                      ⚠️ Nenhuma viatura disponível no momento
                    </p>
                  )}
                </div>
              </div>
            </div>
            
            <div className="p-6 pt-0 flex justify-center">
                <button 
                  onClick={() => {
                     if (sirenAudioRef.current) {
                        sirenAudioRef.current.pause();
                        sirenAudioRef.current.currentTime = 0;
                      }
                      setFastTrackCall(null);
                  }}
                  className="text-red-200/60 font-bold uppercase text-[10px] tracking-widest hover:text-white transition-colors px-4 py-2 hover:bg-white/10 rounded-full"
                >
                  Ignorar (Fechar Alerta)
                </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Finalização (Envio de Ocorrência) */}
      {/* Modal de Contato */}
      {contactModalOpen && selectedCallForContact && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-lg">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-xl font-bold">Contatar Solicitante</h3>
                  <p className="text-blue-100 text-sm">Ocorrência Nº {selectedCallForContact.numeroOcorrencia}</p>
                </div>
              </div>
              <button 
                onClick={() => setContactModalOpen(false)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="text-sm text-slate-500 mb-1">Nome do Solicitante</div>
                <div className="text-lg font-bold text-slate-800">{selectedCallForContact.solicitante}</div>
                <div className="text-sm text-slate-500 mt-3 mb-1">Telefone</div>
                <div className="text-lg font-mono font-bold text-blue-600">{selectedCallForContact.telefone}</div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <a 
                  href={`tel:${selectedCallForContact.telefone}`}
                  className="flex items-center justify-center gap-3 w-full py-4 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold transition-all shadow-lg shadow-slate-200"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                  Fazer Ligação
                </a>

                <button 
                  onClick={() => {
                    const msg = encodeURIComponent(`Olá ${selectedCallForContact.solicitante}, aqui é do SAMU 192 - Estou entrando em contato sobre a ocorrência aberta Nº ${selectedCallForContact.numeroOcorrencia}, preciso falar com o solicitante.`);
                    const phone = selectedCallForContact.telefone.replace(/\D/g, '');
                    window.open(`https://web.whatsapp.com/send?phone=55${phone}&text=${msg}`, '_blank');
                  }}
                  className="flex items-center justify-center gap-3 w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-100"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                  </svg>
                  Conversar via WhatsApp
                </button>
              </div>
            </div>
            
            <div className="p-4 bg-slate-50 text-center">
              <button 
                onClick={() => setContactModalOpen(false)}
                className="text-slate-500 hover:text-slate-700 font-medium text-sm transition-colors"
              >
                Voltar para o Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {isFinalizeModalOpen && callToFinalize && (
        <div className="fixed inset-0 z-[170] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-3xl w-full shadow-2xl border-4 border-blue-500 animate-in zoom-in-95 flex flex-col max-h-[90vh]">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-2xl">📝</span>
                <div>
                  <h2 className="text-lg font-black uppercase tracking-widest">Finalizar Despacho e Atualizar Dados</h2>
                  <p className="text-[10px] opacity-80 font-bold uppercase">Confirme as informações para a equipe de socorro</p>
                </div>
              </div>
              <button
                onClick={() => setIsFinalizeModalOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors font-black"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFinalizeSubmit} className="flex-1 overflow-y-auto p-8 bg-slate-50 space-y-6">
              
              {/* Seção 1: Classificação */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 border-b border-blue-100 pb-2">
                  Classificação Médica
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Natureza da Ocorrência</label>
                    <input
                      type="text"
                      value={finalizeFormData.natureza || ''}
                      onChange={(e) => setFinalizeFormData({ ...finalizeFormData, natureza: e.target.value })}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Complexidade</label>
                    <select
                      value={finalizeFormData.complexidade || 'ALTA'}
                      onChange={(e) => setFinalizeFormData({ ...finalizeFormData, complexidade: e.target.value })}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                    >
                      <option value="ALTA">ALTA (Vermelho)</option>
                      <option value="MÉDIA">MÉDIA (Amarelo)</option>
                      <option value="BAIXA">BAIXA (Verde)</option>
                    </select>
                  </div>
                </div>
              </div>

               {/* Seção 2: Dados Médicos */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 border-b border-blue-100 pb-2">
                  Dados Clínicos
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Triagem Médica / Queixa Principal</label>
                    <textarea
                      rows={3}
                      value={finalizeFormData.triagemMedica || ''}
                      onChange={(e) => setFinalizeFormData({ ...finalizeFormData, triagemMedica: e.target.value })}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none"
                    ></textarea>
                  </div>
                   <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Observações Gerais</label>
                    <textarea
                      rows={2}
                      value={finalizeFormData.observacoes || ''}
                      onChange={(e) => setFinalizeFormData({ ...finalizeFormData, observacoes: e.target.value })}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none"
                    ></textarea>
                  </div>
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                 <button
                  type="button"
                  onClick={() => setIsFinalizeModalOpen(false)}
                  className="flex-1 py-4 bg-slate-200 text-slate-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-slate-300 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-[2] py-4 bg-blue-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2"
                >
                  <span>💾</span> Atualizar e Enviar para Socorrista
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Modal de Seleção de WhatsApp */}
      {showWhatsAppModal && selectedWhatsAppUnit && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-green-500 animate-in zoom-in-95 flex flex-col">
            <div className="bg-green-600 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-2xl">📱</span>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-widest">Enviar WhatsApp</h2>
                  <p className="text-[10px] opacity-80 font-bold uppercase">
                    {selectedWhatsAppUnit.type} {selectedWhatsAppUnit.plate}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowWhatsAppModal(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors font-black"
              >
                ✕
              </button>
            </div>

            <div className="p-8 bg-slate-50 space-y-4">
              <p className="text-center text-[11px] font-black text-slate-400 uppercase tracking-widest mb-2">
                Selecione o número para contato:
              </p>
              
              <button
                onClick={() => sendWhatsAppMessage(selectedWhatsAppUnit.phone, selectedWhatsAppUnit)}
                className="w-full py-4 bg-white border-2 border-slate-200 hover:border-green-500 hover:bg-green-50 rounded-2xl flex items-center justify-between px-6 transition-all group"
              >
                <div className="flex flex-col items-start">
                  <span className="text-[10px] font-black text-slate-400 uppercase">Telefone Principal</span>
                  <span className="text-sm font-black text-slate-700 group-hover:text-green-700">{selectedWhatsAppUnit.phone}</span>
                </div>
                <span className="text-xl">📞</span>
              </button>

              {selectedWhatsAppUnit.phone2 && (
                <button
                  onClick={() => sendWhatsAppMessage(selectedWhatsAppUnit.phone2!, selectedWhatsAppUnit)}
                  className="w-full py-4 bg-white border-2 border-slate-200 hover:border-green-500 hover:bg-green-50 rounded-2xl flex items-center justify-between px-6 transition-all group"
                >
                  <div className="flex flex-col items-start">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Telefone Secundário</span>
                    <span className="text-sm font-black text-slate-700 group-hover:text-green-700">{selectedWhatsAppUnit.phone2}</span>
                  </div>
                  <span className="text-xl">📞</span>
                </button>
              )}

              <button
                onClick={() => setShowWhatsAppModal(false)}
                className="w-full py-3 mt-4 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Opções de Impressão */}
      {showPrintModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95 flex flex-col">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🖨️</span>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-widest">Opções de Impressão</h2>
                  <p className="text-[10px] opacity-80 font-bold uppercase">
                    Ocorrência #{selectedCallForPrint?.id}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors font-black"
              >
                ✕
              </button>
            </div>

            <div className="p-8 bg-slate-50 space-y-4">
              <button
                onClick={() => {
                  setIsVisualizing(true);
                  setShowPrintModal(false);
                }}
                className="w-full py-4 bg-white border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50 rounded-2xl flex items-center justify-between px-6 transition-all group"
              >
                <div className="flex flex-col items-start">
                  <span className="text-[10px] font-black text-slate-400 uppercase">Visualização</span>
                  <span className="text-sm font-black text-slate-700 group-hover:text-blue-700">Ver antes de imprimir</span>
                </div>
                <span className="text-xl">👁️</span>
              </button>

              <button
                onClick={() => {
                  setShowPrintModal(false);
                  setTimeout(() => window.print(), 100);
                }}
                className="w-full py-4 bg-white border-2 border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 rounded-2xl flex items-center justify-between px-6 transition-all group"
              >
                <div className="flex flex-col items-start">
                  <span className="text-[10px] font-black text-slate-400 uppercase">Imprimir Direto</span>
                  <span className="text-sm font-black text-slate-700 group-hover:text-emerald-700">Enviar para impressora</span>
                </div>
                <span className="text-xl">🖨️</span>
              </button>

              <button
                onClick={() => setShowPrintModal(false)}
                className="w-full py-3 mt-4 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISUALIZAÇÃO (PRÉ-IMPRESSÃO) */}
      {isVisualizing && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4 md:p-8 animate-in fade-in">
          <div className="bg-white w-full max-w-5xl h-full rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="bg-slate-900 p-4 flex justify-between items-center shrink-0">
               <div className="flex items-center gap-3 text-white">
                  <span className="text-xl">👁️</span>
                  <h2 className="text-sm font-black uppercase tracking-widest">Visualização de Impressão</h2>
               </div>
               <div className="flex gap-2">
                  <button 
                    onClick={() => window.print()}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2"
                  >
                    <span>🖨️</span> Imprimir
                  </button>
                  <button 
                    onClick={() => setIsVisualizing(false)}
                    className="bg-white/10 hover:bg-white/20 text-white w-10 h-10 rounded-full flex items-center justify-center transition-all"
                  >
                    ✕
                  </button>
               </div>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-100 p-8 flex justify-center">
               <div className="bg-white shadow-2xl w-full max-w-[21cm] min-h-[29.7cm] p-[2cm]">
                  <PrintLayoutSingle call={selectedCallForPrint} />
               </div>
            </div>
          </div>
        </div>
      )}

      {/* LAYOUT DE IMPRESSÃO (OCULTO NA TELA, VISÍVEL NO PRINT) */}
      <div className="hidden print:block fixed inset-0 bg-white z-[9999]">
        <div className="p-[1cm] w-full max-w-[21cm] mx-auto bg-white min-h-screen">
          <PrintLayoutSingle call={selectedCallForPrint} />
        </div>
      </div>

      {/* Notificações */}
      {notification && (
        <div className="fixed bottom-8 right-8 z-[300] animate-in slide-in-from-right-10">
          <div className={`px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border-2 ${notification.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
            notification.type === 'error' ? 'bg-red-50 border-red-200 text-red-700' :
              'bg-blue-50 border-blue-200 text-blue-700'
            }`}>
            <span className="text-xl">
              {notification.type === 'success' ? '✅' : notification.type === 'error' ? '❌' : 'ℹ️'}
            </span>
            <p className="font-black text-xs uppercase tracking-widest">{notification.message}</p>
          </div>
        </div>
      )}
      {/* Audio Element for Siren - Usando mesmo link do DoctorDashboard para consistência */}
      <audio ref={sirenAudioRef} src="https://www.myinstants.com/media/sounds/campainha-do-roda-roda.mp3" preload="auto" loop />

      {/* Inactivity Overlay */}
      <InactivityOverlay />
      
      {/* Chat Floating Button */}
      <ChatFloatingButton 
        onOpenChat={() => setShowChatModal(true)}
        unreadCount={unreadMessagesCount}
      />
      
      {/* Chat Interface Modal */}
      <ChatInterface 
        isOpen={showChatModal}
        onClose={() => setShowChatModal(false)}
      />
    </div>
  );
};

// --- COMPONENTES DE LAYOUT DE IMPRESSÃO (IGUAL AO ADMIN) ---

const PrintLayoutHeader = () => (
  <div className="flex justify-between items-center border-b-4 border-slate-900 pb-6 mb-8">
    <div className="flex items-center gap-4">
      <img src="/Samu192.png" alt="Logo SAMU 192" className="w-24 h-24 object-contain" />
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-none">SAMU 192</h1>
        <p className="text-[10px] font-black text-red-600 uppercase tracking-[0.2em]">Serviço de Atendimento Móvel de Urgência</p>
      </div>
    </div>
    <div className="text-right">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Documento Oficial</p>
      <p className="text-xs font-bold text-slate-800 italic">Emitido em: {new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR')}</p>
    </div>
  </div>
);

const PrintLayoutSingle: React.FC<{ call: any }> = ({ call }) => {
  if (!call) return null;
  return (
    <div className="space-y-8">
      <PrintLayoutHeader />
      
      <div className="flex justify-between items-start border-b-2 border-slate-100 pb-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Ficha de Ocorrência</h2>
          <p className="text-sm font-bold text-red-600">Protocolo: #{call.id}</p>
        </div>
        <div className="bg-slate-900 text-white px-4 py-2 rounded-xl text-center">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-60">Status Final</p>
          <p className="text-sm font-black uppercase">{call.status}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8">
        <div className="space-y-4">
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] border-b pb-1">Dados do Chamado</h3>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Solicitante</p>
            <p className="text-sm font-bold text-slate-800 uppercase">{call.solicitante}</p>
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Telefone de Contato</p>
            <p className="text-sm font-bold text-slate-800">{call.telefone}</p>
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Endereço da Ocorrência</p>
            <p className="text-sm font-bold text-slate-800 uppercase">{call.endereco}</p>
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Motivo do Chamado</p>
            <p className="text-sm font-bold text-slate-800 uppercase">{call.motivo}</p>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] border-b pb-1">Logística e Unidade</h3>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Data/Hora de Abertura</p>
            <p className="text-sm font-bold text-slate-800">{call.date ? call.date.split('-').reverse().join('/') : ''} às {call.timestamp}</p>
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Viatura Designada</p>
            <p className="text-sm font-bold text-slate-800 uppercase">{call.assignedUnitType} {call.assignedUnitId || 'N/A'}</p>
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Tipo de Serviço</p>
            <p className="text-sm font-bold text-slate-800 uppercase">{call.tipoServico || 'ATENDIMENTO'}</p>
          </div>
        </div>
      </div>

      {call.medicalClassification && (
        <div className="bg-slate-50 p-6 rounded-2xl border-2 border-slate-100">
          <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest mb-4 border-b border-slate-200 pb-2">🩺 Regulação Médica</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Natureza</p>
              <p className="text-xs font-bold text-slate-800 uppercase">{call.medicalClassification.natureza}</p>
            </div>
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Complexidade</p>
              <p className="text-xs font-bold text-slate-800 uppercase">{call.medicalClassification.complexidade}</p>
            </div>
            <div className="col-span-2">
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Conduta / Triagem</p>
              <p className="text-xs font-medium text-slate-700 leading-relaxed">{call.medicalClassification.triagemMedica || 'Não informado'}</p>
            </div>
          </div>
        </div>
      )}

      {call.relatorioAtendimento && (
        <div className="bg-red-50 p-6 rounded-2xl border-2 border-red-100">
          <h3 className="text-xs font-black text-red-900 uppercase tracking-widest mb-4 border-b border-red-200 pb-2">🚑 Relatório de Atendimento (Equipe)</h3>
          <div className="space-y-4">
            <div>
              <p className="text-[9px] font-black text-red-400 uppercase mb-1">Sinais Vitais</p>
              <div className="grid grid-cols-4 gap-2">
                {Object.entries(call.relatorioAtendimento.sinaisVitais || {}).map(([key, val]: any) => (
                  <div key={key} className="bg-white p-2 rounded-lg border border-red-100 text-center">
                    <p className="text-[7px] font-black text-slate-400 uppercase">{key}</p>
                    <p className="text-[10px] font-bold text-slate-800">{val || '--'}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[9px] font-black text-red-400 uppercase mb-1">Descrição do Atendimento</p>
              <p className="text-xs font-medium text-slate-700 leading-relaxed italic">"{call.relatorioAtendimento.relatorio}"</p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-12 grid grid-cols-2 gap-12 pt-12">
        <div className="border-t border-slate-900 pt-2 text-center">
          <p className="text-[10px] font-black text-slate-900 uppercase">Assinatura do Médico Regulador</p>
          <p className="text-[8px] text-slate-400">CRM/UF</p>
        </div>
        <div className="border-t border-slate-900 pt-2 text-center">
          <p className="text-[10px] font-black text-slate-900 uppercase">Assinatura do Responsável VTR</p>
          <p className="text-[8px] text-slate-400">COREN/UF ou CPF</p>
        </div>
      </div>
    </div>
  );
};

// Modal para notificações de atualização do médico
const DoctorUpdateModal: React.FC<{
  notification: any;
  onSendToDriver: (notification: any) => void;
  onClose: () => void;
}> = ({ notification, onSendToDriver, onClose }) => {
  if (!notification) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg p-6 max-w-md w-full">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900">🩺 Atualização Médica</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>
        
        <div className="space-y-3 mb-6">
          <p className="text-sm text-gray-600">
            O médico atualizou os dados da ocorrência:
          </p>
          
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm font-semibold text-blue-800">
              OCORRÊNCIA NÚMERO {notification.callId}
            </p>
            <p className="text-xs text-blue-600">
              Viatura: {notification.plate || notification.unitId}
            </p>
            <p className="text-xs text-blue-600">
              Atualizado em: {new Date(notification.timestamp).toLocaleString('pt-BR')}
            </p>
          </div>
          
          <p className="text-sm text-gray-600">
            Envie esta atualização para o motorista da viatura.
          </p>
        </div>
        
        <div className="flex gap-3">
          <button
            onClick={() => onSendToDriver(notification)}
            className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors"
          >
            Enviar para Motorista
          </button>
          <button
            onClick={onClose}
            className="bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default RadioDashboard;
