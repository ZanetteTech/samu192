import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { notificationService } from '../../services/notificationService';
import InactivityOverlay from '../../components/InactivityOverlay';
import { ChatFloatingButton } from '../../components/ChatFloatingButton';
import { ChatInterface } from '../../components/ChatInterface';

declare var L: any;

interface CallRecord {
  id: string;
  solicitante: string;
  telefone: string;
  endereco: string;
  quadra?: string;
  lote?: string;
  referencia: string;
  tipoResidencia?: 'Casa' | 'Apartamento' | 'Outros';
  nomeCondominio?: string;
  bloco?: string;
  apartamento?: string;
  cep?: string;
  linkLocalizacao: string;
  motivo: string;
  observacoes: string;
  equipeNoLocal: boolean;
  equipeTipo?: string;
  status: 'Pendente' | 'Em Regulação' | 'Despachado' | 'Realizado' | 'Em Atendimento' | 'QTA' | 'VTR NO QTH';
  timestamp: string; // HH:mm
  date: string; // YYYY-MM-DD
  coords?: { lat: number; lng: number };
  medicalClassification?: {
    natureza: string;
    complexidade: string;
    tipoServico: 'Atendimento' | 'Transporte';
    triagemMedica?: string;
    sinaisVitais?: string;
    origem?: string;
    destino?: string;
    tipoViatura?: 'USA' | 'USB' | 'MOTOLANCIA';
    observacoes?: string;
  };
  tipoServico?: 'Atendimento' | 'Transporte';
  assignedUnitId?: string;
  assignedUnitType?: string;
  transportDetails?: {
    solicitante?: string;
    origem: string;
    destino: string;
    tipoTransporte: 'Realização de Exames' | 'Internação' | 'Resgate';
    nomePaciente: string;
    idade: string;
    comorbidades: string;
    alergias: string;
    estadoPaciente: string;
    entubado: 'Sim' | 'Não';
    usoOxigenio: 'Sim' | 'Não';
    litrosOxigenio?: string;
    medicacoes: string;
    glasgow: string;
    temAcompanhante: 'Sim' | 'Não';
    nomeAcompanhante?: string;
    telefoneAcompanhante?: string;
    tipoAmbulancia: string;
  };
  createdBy?: string;
  attendantTime?: string;
  doctorTime?: string;
  radioTime?: string;
  driverTime?: string;
  regulationFinished?: boolean;
}

const DoctorDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'today' | 'history' | 'transports'>('today');
  const [recordingField, setRecordingField] = useState<string | null>(null);
  const [showAlreadyAttendedModal, setShowAlreadyAttendedModal] = useState(false);

  const medicalObservacoesRef = useRef<HTMLTextAreaElement>(null);

  const startSpeechRecognition = (field: 'observacoes' | 'triagemMedica' | 'medicalObservacoes') => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Seu navegador não suporta reconhecimento de voz.');
      return;
    }

    // Se já estiver gravando o mesmo campo, para. Se for outro, para o atual e começa o novo.
    if (recordingField === field) {
      setRecordingField(null);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.continuous = true;

    if (field === 'observacoes') {
      observacoesRef.current?.focus();
    } else if (field === 'triagemMedica') {
      triagemMedicaRef.current?.focus();
    } else if (field === 'medicalObservacoes') {
      medicalObservacoesRef.current?.focus();
    }

    const getInitialValue = () => {
      if (field === 'observacoes') return formData.observacoes || '';
      if (field === 'triagemMedica') return formData.medicalClassification?.triagemMedica || '';
      if (field === 'medicalObservacoes') return formData.medicalClassification?.observacoes || '';
      return '';
    };

    const initialText = getInitialValue();

    recognition.onstart = () => setRecordingField(field);
    recognition.onend = () => setRecordingField(null);
    recognition.onerror = () => setRecordingField(null);

    let finalTranscript = '';

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const fullTranscript = (finalTranscript + interimTranscript).trim().toUpperCase();

      if (field === 'observacoes') {
        setFormData(prev => ({ 
          ...prev, 
          observacoes: (initialText + (initialText ? ' ' : '') + fullTranscript).trim()
        }));
      } else if (field === 'triagemMedica') {
        setFormData(prev => ({
          ...prev,
          medicalClassification: {
            ...prev.medicalClassification!,
            triagemMedica: (initialText + (initialText ? ' ' : '') + fullTranscript).trim()
          }
        }));
      } else if (field === 'medicalObservacoes') {
        setFormData(prev => ({
          ...prev,
          medicalClassification: {
            ...prev.medicalClassification!,
            observacoes: (initialText + (initialText ? ' ' : '') + fullTranscript).trim()
          }
        }));
      }
    };

    recognition.start();
  };
  const [activeUnits, setActiveUnits] = useState<any[]>([]);

  useEffect(() => {
    const loadUnits = () => {
      const saved = localStorage.getItem('samu_active_units');
      if (saved) {
        setActiveUnits(JSON.parse(saved));
      }
    };
    loadUnits();
    const interval = setInterval(loadUnits, 5000);
    return () => clearInterval(interval);
  }, []);

  // Filtros
  const [filterId, setFilterId] = useState('');
  const [todayFilter, setTodayFilter] = useState('');
  const [filterPhone, setFilterPhone] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isServiceSelectionModalOpen, setIsServiceSelectionModalOpen] = useState(false);
  const [isStartCallModalOpen, setIsStartCallModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isTransportDetailsModalOpen, setIsTransportDetailsModalOpen] = useState(false);
  const [showEmptyWarning, setShowEmptyWarning] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [showGoogleMapsModal, setShowGoogleMapsModal] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showGoodbyeModal, setShowGoodbyeModal] = useState(false);
  const [showNatureCategoryModal, setShowNatureCategoryModal] = useState(false);
  const [natureSelectionSource, setNatureSelectionSource] = useState<'initial' | 'medical'>('initial');
  const [selectedNatureCategory, setSelectedNatureCategory] = useState<string | null>(null);
  const [showFastTrackSuccessModal, setShowFastTrackSuccessModal] = useState(false);
  const [showSaveSuccessModal, setShowSaveSuccessModal] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [atendimentoStartTime, setAtendimentoStartTime] = useState<Date | null>(null);
  
  // Estados para o chat
  const [showChatModal, setShowChatModal] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const formatDuration = (start: Date | null, end: Date) => {
    if (!start) return '00:00:00';
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };
  const [isSirenSilenced, setIsSirenSilenced] = useState(false);
  const [isFastTrackFinalizeModalOpen, setIsFastTrackFinalizeModalOpen] = useState(false);
  const [fastTrackFinalizeCall, setFastTrackFinalizeCall] = useState<CallRecord | null>(null);

  // High Complexity Alert States
  const [isHighComplexityAlertOpen, setIsHighComplexityAlertOpen] = useState(false);
  const [currentHighComplexityCall, setCurrentHighComplexityCall] = useState<CallRecord | null>(null);
  const sirenAudioRef = useRef<HTMLAudioElement | null>(null);
  const [alertedCallIds, setAlertedCallIds] = useState<Set<string>>(new Set());
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isAudioTestModalOpen, setIsAudioTestModalOpen] = useState(false);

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

  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [foundHistory, setFoundHistory] = useState<CallRecord[]>([]);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [selectedCallForContact, setSelectedCallForContact] = useState<CallRecord | null>(null);

  const mapRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<any>(null);

  // Refs para navegação
  const solicitanteRef = useRef<HTMLInputElement>(null);
  const telefoneRef = useRef<HTMLInputElement>(null);
  const referenciaRef = useRef<HTMLInputElement>(null);
  const enderecoRef = useRef<HTMLInputElement>(null);
  const quadraRef = useRef<HTMLInputElement>(null);
  const loteRef = useRef<HTMLInputElement>(null);
  const nomeCondominioRef = useRef<HTMLInputElement>(null);
  const blocoRef = useRef<HTMLInputElement>(null);
  const apartamentoRef = useRef<HTMLInputElement>(null);
  const motivoRef = useRef<HTMLSelectElement>(null);
  const observacoesRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const triagemMedicaRef = useRef<HTMLTextAreaElement>(null);

  const [activeModalTab, setActiveModalTab] = useState<'solicitante' | 'classificacao'>('solicitante');

  const [formData, setFormData] = useState<Omit<CallRecord, 'id' | 'equipeTipo' | 'medicalClassification'>>({
    solicitante: '',
    telefone: '',
    endereco: '',
    quadra: '',
    lote: '',
    referencia: '',
    tipoResidencia: undefined,
    nomeCondominio: '',
    bloco: '',
    apartamento: '',
    cep: '',
    linkLocalizacao: '',
    motivo: '',
    observacoes: '',
    equipeNoLocal: false,
    status: 'Pendente',
    timestamp: '',
    date: '',
    tipoServico: 'Atendimento'
  });

  const [customNatures, setCustomNatures] = useState<string[]>([]);
  const [showNewNatureInput, setShowNewNatureInput] = useState(false);
  const [newNatureName, setNewNatureName] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('samu_custom_natures');
    if (saved) setCustomNatures(JSON.parse(saved));

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'samu_custom_natures') {
        const savedNatures = localStorage.getItem('samu_custom_natures');
        if (savedNatures) setCustomNatures(JSON.parse(savedNatures));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleCEPChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const cep = e.target.value.replace(/\D/g, '');
    setFormData({ ...formData, cep });

    if (cep.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        const data = await response.json();
        if (!data.erro) {
          const newAddress = `${data.logradouro}, ${data.bairro}, ${data.localidade} - ${data.uf}`;
          setFormData(prev => ({
            ...prev,
            endereco: newAddress.toUpperCase()
          }));
          // Trigger geocoding automatically
          handleSearchAddressAPI(newAddress.toUpperCase());
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error);
      }
    }
  };

  const natureCategories = [
    {
      id: 'clinico',
      title: 'ATENDIMENTOS CLÍNICOS',
      icon: '🚑',
      items: [
        'Parada cardiorrespiratória (PCR)',
        'Dor torácica / Suspeita de infarto',
        'Acidente vascular cerebral (AVC)',
        'Crise convulsiva',
        'Dispneia / Falta de ar',
        'Hipoglicemia / Hiperglicemia',
        'Crise hipertensiva',
        'Desmaio / Síncope',
        'Intoxicação exógena',
        'Choque (séptico, anafilático, hipovolêmico etc.)',
        'Reação alérgica grave (anafilaxia)',
        'Overdose'
      ]
    },
    {
      id: 'traumatico',
      title: 'ATENDIMENTOS TRAUMÁTICOS',
      icon: '🚨',
      items: [
        'Acidente de trânsito (carro, moto, bicicleta, atropelamento)',
        'Queda de nível / Queda da própria altura',
        'Trauma cranioencefálico (TCE)',
        'Trauma de tórax',
        'Trauma abdominal',
        'Politraumatismo',
        'Ferimentos por arma branca',
        'Ferimentos por arma de fogo',
        'Amputações traumáticas',
        'Esmagamentos',
        'Queimaduras (térmicas, químicas, elétricas)',
        'Trauma por explosão'
      ]
    },
    {
      id: 'obstetrico',
      title: 'ATENDIMENTOS OBSTÉTRICOS',
      icon: '🤰',
      items: [
        'Trabalho de parto',
        'Parto de emergência',
        'Hemorragia gestacional',
        'Eclâmpsia / Pré-eclâmpsia',
        'Aborto com complicações',
        'Dor abdominal em gestante',
        'Atendimento a recém-nascido em emergência'
      ]
    },
    {
      id: 'psiquiatrico',
      title: 'ATENDIMENTOS PSIQUIÁTRICOS',
      icon: '🧠',
      items: [
        'Surto psicótico',
        'Tentativa de suicídio',
        'Ideação suicida',
        'Agitação psicomotora',
        'Paciente agressivo ou desorientado'
      ]
    },
    {
      id: 'toxicologico',
      title: 'ATENDIMENTOS TOXICOLÓGICOS',
      icon: '🧪',
      items: [
        'Intoxicação por medicamentos',
        'Intoxicação por drogas ilícitas',
        'Intoxicação por produtos químicos',
        'Intoxicação por gases',
        'Picadas e mordeduras (animais peçonhentos)'
      ]
    },
    {
      id: 'ambiental',
      title: 'ATENDIMENTOS AMBIENTAIS / ACIDENTAIS',
      icon: '🔥',
      items: [
        'Afogamento',
        'Soterramento',
        'Choque elétrico',
        'Hipotermia',
        'Hipertermia (insolação)',
        'Exposição a fumaça',
        'Acidentes em áreas de risco'
      ]
    },
    {
      id: 'pediatrico',
      title: 'ATENDIMENTOS PEDIÁTRICOS',
      icon: '👶',
      items: [
        'Engasgo (obstrução de vias aéreas)',
        'Febre alta',
        'Convulsão febril',
        'Quedas e traumas infantis',
        'Parada cardiorrespiratória pediátrica',
        'Intoxicação acidental'
      ]
    },
    {
      id: 'geriatrico',
      title: 'ATENDIMENTOS GERIÁTRICOS',
      icon: '🧓',
      items: [
        'Quedas',
        'AVC',
        'Infarto',
        'Alteração do nível de consciência',
        'Desidratação',
        'Complicações de doenças crônicas'
      ]
    },
    {
      id: 'especial',
      title: 'ATENDIMENTOS ESPECIAIS',
      icon: '🚁',
      items: [
        'Transporte inter-hospitalar',
        'Transferência com suporte avançado',
        'Apoio a múltiplas vítimas (incidentes com múltiplas vítimas – IMV)',
        'Atendimento em áreas de difícil acesso',
        'Apoio aeromédico'
      ]
    }
  ];

  const handleAddNewNature = () => {
    if (!newNatureName.trim()) return;
    const updated = [...customNatures, newNatureName];
    setCustomNatures(updated);
    localStorage.setItem('samu_custom_natures', JSON.stringify(updated));
    setFormData({ ...formData, motivo: newNatureName });
    setNewNatureName('');
    setShowNewNatureInput(false);
  };

  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const loadCalls = () => {
      const savedCalls = localStorage.getItem('samu_calls_db');
      if (savedCalls) {
        const parsed = JSON.parse(savedCalls);
        setCalls(prev => {
           if (JSON.stringify(prev) !== JSON.stringify(parsed)) return parsed;
           return prev;
        });
      }
    };
    loadCalls();
    const interval = setInterval(loadCalls, 1000); // Polling every 1s
    return () => clearInterval(interval);
  }, []);

  // Monitoramento de solicitações de finalização Fast Track
  useEffect(() => {
    const checkFastTrackFinalize = () => {
      const pending = localStorage.getItem('samu_fast_track_finalize_pending');
      if (pending) {
        const data = JSON.parse(pending);
        // Se já não estiver com o modal aberto para este chamado
        if (!isFastTrackFinalizeModalOpen || fastTrackFinalizeCall?.id !== data.id) {
          setFastTrackFinalizeCall(data);
          setIsFastTrackFinalizeModalOpen(true);
        }
      }
    };

    const interval = setInterval(checkFastTrackFinalize, 1000); // Faster polling
    return () => clearInterval(interval);
  }, [isFastTrackFinalizeModalOpen, fastTrackFinalizeCall]);

  // Desbloqueia o áudio na primeira interação do usuário
  useEffect(() => {
    const unlockAudio = () => {
      if (sirenAudioRef.current && !hasInteracted) {
        // Tenta dar um load/play silencioso para avisar ao browser que este elemento será usado
        sirenAudioRef.current.load();
        setHasInteracted(true);
        console.log("Áudio desbloqueado para o navegador");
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
    if (isModalOpen) {
      setTimeout(() => solicitanteRef.current?.focus(), 150);
    }
  }, [isModalOpen]);

  useEffect(() => {
    if (isModalOpen && activeModalTab === 'classificacao') {
      setTimeout(() => triagemMedicaRef.current?.focus(), 150);
    }
  }, [isModalOpen, activeModalTab]);

  // Monitoramento de chamados de ALTA complexidade com melhoria na detecção e sincronização
  useEffect(() => {
    // Busca chamados de alta complexidade que ainda não foram alertados
    // Filtramos por chamados de HOJE para evitar alertas de dias anteriores
    const pendingHighComplexity = calls.filter(c =>
      getComplexity(c.motivo) === 'ALTA' &&
      (c.status === 'Pendente' || c.status === 'Em Regulação') &&
      c.date === todayStr &&
      !alertedCallIds.has(c.id)
    );

    if (pendingHighComplexity.length > 0 && !isHighComplexityAlertOpen) {
      const callToAlert = pendingHighComplexity[0];

      // Pequeno delay para garantir que a UI está pronta e evitar loop de renderização
      const timer = setTimeout(() => {
        setCurrentHighComplexityCall(callToAlert);
        setIsHighComplexityAlertOpen(true);
        setAlertedCallIds(prev => new Set(prev).add(callToAlert.id));

        // Tocar sirene com tratamento de erro robusto e volume máximo
        if (sirenAudioRef.current) {
          sirenAudioRef.current.volume = 1.0;
          sirenAudioRef.current.currentTime = 0;

          const attemptPlay = () => {
            const playPromise = sirenAudioRef.current?.play();
            if (playPromise !== undefined) {
              playPromise.catch(error => {
                console.error("Erro ao tocar sirene:", error);
                // Se falhou, tentamos de novo em 1 segundo
                setTimeout(attemptPlay, 1000);
              });
            }
          };

          attemptPlay();
        }
      }, 800);

      return () => clearTimeout(timer);
    }
  }, [calls, alertedCallIds, isHighComplexityAlertOpen, todayStr]);

  // Listener para atualizações em tempo real via localStorage (entre abas)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'samu_calls_db' || e.key === 'samu_active_units' || e.key === 'samu_fast_track_request') {
        const savedCalls = localStorage.getItem('samu_calls_db');
        if (savedCalls) setCalls(JSON.parse(savedCalls));
        
        const savedUnits = localStorage.getItem('samu_active_units');
        if (savedUnits) setActiveUnits(JSON.parse(savedUnits));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const clearField = (field: keyof typeof formData) => {
    setFormData(prev => ({ ...prev, [field]: '' }));
  };

  useEffect(() => {
    if (isModalOpen && formData.coords && mapContainerRef.current) {
      const timer = setTimeout(() => {
        if (!mapRef.current) {
          mapRef.current = L.map(mapContainerRef.current).setView([formData.coords!.lat, formData.coords!.lng], 16);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
          markerRef.current = L.marker([formData.coords!.lat, formData.coords!.lng]).addTo(mapRef.current);
        } else {
          mapRef.current.setView([formData.coords!.lat, formData.coords!.lng], 16);
          if (markerRef.current) markerRef.current.setLatLng([formData.coords!.lat, formData.coords!.lng]);
        }
      }, 200);

      return () => clearTimeout(timer);
    }
  }, [isModalOpen, formData.coords]);

  useEffect(() => {
    if (isStartCallModalOpen) {
      handleSearch();
    }
  }, [searchTerm, isStartCallModalOpen]);

  const handleSearchAddressAPI = async (specificAddress?: string) => {
    let query = specificAddress;

    if (!query) {
      const parts = [];
      if (formData.endereco) parts.push(formData.endereco);
      if (formData.nomeCondominio) parts.push(formData.nomeCondominio);
      if (formData.referencia) parts.push(formData.referencia);
      query = parts.join(', ');
    }

    if (!query || query.length < 5) return;
    setIsSearchingAddress(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=br&limit=1`);
      const data = await response.json();
      if (data && data.length > 0) {
        const { lat, lon } = data[0];
        setFormData(prev => ({
          ...prev,
          endereco: query,
          coords: { lat: parseFloat(lat), lng: parseFloat(lon) },
          linkLocalizacao: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
        }));
        setTimeout(() => quadraRef.current?.focus(), 100);
      }
    } catch (e) { console.error(e); }
    finally { setIsSearchingAddress(false); }
  };

  const handleSearch = () => {
    if (!searchTerm.trim()) { setFoundHistory([]); setHasSearched(false); return; }

    const cleanSearch = searchTerm.replace(/\D/g, '');
    const lowerSearch = searchTerm.toLowerCase();

    const matches = calls.filter(c => {
      const phoneMatch = cleanSearch.length > 0 && c.telefone.replace(/\D/g, '').includes(cleanSearch);
      const nameMatch = c.solicitante.toLowerCase().includes(lowerSearch);
      const dateMatch = c.date.includes(searchTerm);
      return phoneMatch || nameMatch || dateMatch;
    });

    const uniqueMatches = matches.filter((v, i, a) => a.findIndex(t => t.endereco === v.endereco) === i);
    setFoundHistory(uniqueMatches);
    setHasSearched(true);
  };

  const startNewCallWithHistory = (history: CallRecord, useAddress: boolean) => {
    if (useAddress) {
      setFormData({
        ...formData,
        solicitante: history.solicitante,
        telefone: history.telefone,
        endereco: history.endereco,
        quadra: history.quadra || '',
        lote: history.lote || '',
        referencia: history.referencia,
        coords: history.coords
      });
      setIsStartCallModalOpen(false);
      setAtendimentoStartTime(new Date());
      setIsModalOpen(true);
      setSearchTerm('');
      setFoundHistory([]);
      setHasSearched(false);
      // Automação: Clica na Lupa
      handleSearchAddressAPI(history.endereco);
      setTimeout(() => motivoRef.current?.focus(), 300);
    } else {
      setFormData({ ...formData, solicitante: history.solicitante, telefone: history.telefone });
      setIsStartCallModalOpen(false);
      setAtendimentoStartTime(new Date());
      setIsModalOpen(true);
      setSearchTerm('');
      setFoundHistory([]);
      setHasSearched(false);
      setTimeout(() => enderecoRef.current?.focus(), 300);
    }
  };

  const startNewCallEmpty = () => {
    const hasLetters = /[a-zA-Z]/.test(searchTerm);
    setFormData({
      ...formData,
      telefone: !hasLetters ? searchTerm : '',
      solicitante: hasLetters ? searchTerm : ''
    });
    setIsStartCallModalOpen(false);
    setAtendimentoStartTime(new Date());
    setIsModalOpen(true);
    setSearchTerm('');
    setFoundHistory([]);
    setHasSearched(false);
    setTimeout(() => {
      if (!hasLetters) solicitanteRef.current?.focus();
      else telefoneRef.current?.focus();
    }, 300);
  };

  const copyAddress = () => {
    if (formData.endereco) navigator.clipboard.writeText(formData.endereco);
  };

  const handleSave = (finish: boolean = false) => {
    // e: React.FormEvent is removed, called directly
    const id = selectedCall?.id || (Math.floor(Math.random() * 900) + 100).toString();
    const duration = formatDuration(atendimentoStartTime, new Date());

    // Check existing call in current state to preserve latest status (especially from Radio)
    const existingCall = calls.find(c => c.id === id);

    const newCall: CallRecord = {
      ...formData,
      id,
      status: formData.status === 'Realizado' ? 'Realizado' : 'Em Regulação',
      date: todayStr,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      doctorTime: duration,
      regulationFinished: finish
    };
    
    // Se for um chamado Fast Track que está sendo salvo, mantemos a flag e o status mais atual
    if (selectedCall?.fastTrack || existingCall?.fastTrack) {
      newCall.fastTrack = true;
      // Prioritize existingCall status as it might have been updated by Radio Operator while Doctor was editing
      newCall.fastTrackStatus = existingCall?.fastTrackStatus || selectedCall?.fastTrackStatus || 'pending_radio';
    }

    const updated = selectedCall ? calls.map(c => c.id === id ? newCall : c) : [newCall, ...calls];
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));
    
    // Notifica outros usuários da atualização (especialmente rádio e atendente)
    // No nosso sistema, o polling de 2s em cada dashboard já cuida disso.
    
    setIsModalOpen(false);
    resetForm();
    setShowSaveSuccessModal(true);
    
    // Notificar rádio sobre atualização do médico
    if (user && selectedCall?.assignedUnitId) {
      notificationService.notifyRadioDoctorUpdate(newCall, user.nome);
    }
  };

  const handleFastTrackSend = () => {
    if (!currentHighComplexityCall) return;
    
    // Atualiza o chamado no banco para sinalizar o Fast Track
    const updatedCalls = calls.map(c => {
      if (c.id === currentHighComplexityCall.id) {
        return {
          ...c,
          fastTrack: true,
          fastTrackStatus: 'pending_radio' as const,
          medicalClassification: c.medicalClassification || {
            natureza: c.motivo,
            complexidade: 'ALTA',
            tipoServico: 'Atendimento',
            triagemMedica: '',
            sinaisVitais: '',
            tipoViatura: 'USA'
          }
        };
      }
      return c;
    });
    
    setCalls(updatedCalls);
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    
    // Notifica o rádio operador via localStorage (redundância para alerta sonoro/visual se houver)
    const fastTrackData = {
      callId: currentHighComplexityCall.id,
      timestamp: new Date().toISOString(),
      doctor: user?.nome
    };
    localStorage.setItem('samu_fast_track_request', JSON.stringify(fastTrackData));
    
    // Fecha o alerta de alta complexidade
    setIsHighComplexityAlertOpen(false);
    setIsSirenSilenced(false);
    
    // Abre automaticamente a tela de Registro de Ocorrência (Medical Regulation)
    setSelectedCall(currentHighComplexityCall);
    const initialFormData = {
      ...currentHighComplexityCall,
      medicalClassification: currentHighComplexityCall.medicalClassification || {
        natureza: currentHighComplexityCall.motivo,
        complexidade: 'ALTA',
        tipoServico: 'Atendimento',
        triagemMedica: '',
        sinaisVitais: '',
        tipoViatura: 'USA'
      }
    };
    setFormData(initialFormData);
    setAtendimentoStartTime(new Date());
    setIsModalOpen(true);
    setActiveModalTab('classificacao');
    handleSearchAddressAPI(currentHighComplexityCall.endereco);
    
    setShowFastTrackSuccessModal(true);
  };

  const handleFastTrackFinalize = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fastTrackFinalizeCall) return;

    const duration = formatDuration(atendimentoStartTime, new Date());

    // Atualiza os dados globais
    const updatedCalls = calls.map(c => 
      c.id === fastTrackFinalizeCall.id ? { ...c, ...fastTrackFinalizeCall, status: 'Realizado' as const, doctorTime: duration } : c
    );
    setCalls(updatedCalls);
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    
    // Limpa a pendência do Fast Track
    localStorage.removeItem('samu_fast_track_finalize_pending');
    
    setIsFastTrackFinalizeModalOpen(false);
    setFastTrackFinalizeCall(null);
    alert("Ocorrência Fast Track finalizada com sucesso!");
  };

  const resetForm = () => {
    setFormData({ solicitante: '', telefone: '', endereco: '', quadra: '', lote: '', tipoResidencia: undefined, nomeCondominio: '', bloco: '', apartamento: '', referencia: '', linkLocalizacao: '', motivo: '', observacoes: '', equipeNoLocal: false, equipeTipo: '', medicalClassification: undefined });
    setSelectedCall(null);
    setActiveModalTab('solicitante');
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

  const filteredCalls = calls.filter(c => {
    if (activeTab === 'transports') {
      return c.tipoServico === 'Transporte' || !!c.transportDetails;
    }

    if (activeTab === 'today') {
      const isToday = c.date === todayStr;
      if (!isToday) return false;
      if (c.status === 'Realizado') return false; // Move Realizado to History

      // Excluir transportes da aba HOJE se estiverem na aba TRANSPORTES?
      // Vamos manter por enquanto para segurança, ou filtrar se desejar separação estrita.
      // if (c.tipoServico === 'Transporte') return false; 

      if (todayFilter) {
        const search = todayFilter.toLowerCase();
        const matchesId = c.id.toLowerCase().includes(search);
        const matchesPhone = c.telefone.replace(/\D/g, '').includes(search) || c.telefone.includes(search);
        const matchesName = c.solicitante.toLowerCase().includes(search);
        return matchesId || matchesPhone || matchesName;
      }
      return true;
    }

    // History Logic
    // 1. Must be strictly past dates OR today if Realizado
    if (c.date > todayStr) return false;
    if (c.date === todayStr && c.status !== 'Realizado') return false;

    // 2. Apply Filters
    const matchesId = filterId ? c.id.includes(filterId) : true;
    const matchesStart = startDate ? c.date >= startDate : true;
    const matchesEnd = endDate ? c.date <= endDate : true;

    return matchesId && matchesStart && matchesEnd;
  }).sort((a, b) => {
    // Ordenar por Complexidade (Alta > Média > Baixa)
    const complexityOrder = { 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
    const compA = getComplexity(a.motivo);
    const compB = getComplexity(b.motivo);
    if (complexityOrder[compA] !== complexityOrder[compB]) {
      return complexityOrder[compB] - complexityOrder[compA];
    }
    // Secundário: Hora
    return b.timestamp.localeCompare(a.timestamp);
  });

  const updateStatus = (callId: string, newStatus: CallRecord['status']) => {
    const updated = calls.map(c => c.id === callId ? { ...c, status: newStatus } : c);
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));
  };

  return (
    <div className="min-h-screen bg-slate-300 flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-black text-slate-800 tracking-tight">SISTEMA INTEGRADO 192</h1>
          <div className="w-1.5 h-1.5 bg-red-600 rounded-full animate-pulse"></div>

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
          <div className="flex flex-col items-end mr-4 border-r pr-4 border-slate-200">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] leading-tight mb-0.5">MÉDICO REGULADOR</span>
            <span className="text-xs font-black text-slate-800 uppercase tracking-tight">{user?.nome}</span>
          </div>
          
          <button 
            onClick={() => {
              setHasInteracted(true);
              if (sirenAudioRef.current) {
                sirenAudioRef.current.volume = 1.0; // Volume máximo para o teste
                sirenAudioRef.current.loop = true;
                sirenAudioRef.current.play().then(() => {
                  setIsAudioTestModalOpen(true);
                }).catch(e => alert("Erro ao testar áudio. Clique na página primeiro."));
              }
            }}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 py-1.5 rounded-lg border border-slate-200 transition-all active:scale-95 group"
            title="Clique para testar se o som de alerta está funcionando"
          >
            <span className="text-sm">🔊</span>
            <span className="text-[10px] font-black uppercase tracking-wider">Testar Áudio</span>
          </button>

          <button onClick={handleLogoutRequest} className="bg-red-600 text-white hover:bg-red-700 font-bold text-[11px] uppercase tracking-widest px-4 py-2 rounded-lg transition-colors shadow-sm">SAIR</button>
        </div>
      </header>

      <main className="flex-1 p-6 space-y-6">

        {/* Cards Estatísticos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 animate-in slide-in-from-top-4 duration-500">
          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-red-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center text-xl text-red-600">🚨</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total de Ocorrências</p>
                  <p className="text-[10px] font-bold text-slate-400">Chamados de urgência</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {calls.filter(c => c.tipoServico !== 'Transporte' && !c.transportDetails).length}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-green-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center text-xl text-green-600 animate-pulse">🚨</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Em Atendimento</p>
                  <p className="text-[10px] font-bold text-slate-400">Equipes em deslocamento</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {calls.filter(c => c.status === 'Despachado' || c.status === 'Em Atendimento').length}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-blue-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center text-xl text-blue-600">🚑</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total de Transportes</p>
                  <p className="text-[10px] font-bold text-slate-400">Agendados e realizados</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {calls.filter(c => c.tipoServico === 'Transporte' || !!c.transportDetails).length}
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-sm border-2 border-orange-200 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-xl text-orange-600">⚡</div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Complexidade Alta</p>
                  <p className="text-[10px] font-bold text-slate-400">Casos graves identificados</p>
                </div>
              </div>
              <p className="text-3xl font-black text-slate-800 tracking-tight">
                {calls.filter(c => getComplexity(c.motivo) === 'ALTA').length}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex justify-between items-center">
            <div className="flex bg-white p-2 rounded-2xl border border-slate-200 shadow-sm w-fit shrink-0">
              <button
                onClick={() => setActiveTab('today')}
                className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'today' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <span>📋</span> HOJE
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'today' ? 'bg-white text-red-600' : 'bg-slate-100 text-slate-500'}`}>
                  {calls.filter(c => c.date === todayStr && c.status !== 'Realizado').length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('transports')}
                className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'transports' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <span>🚑</span> TRANSPORTES
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'transports' ? 'bg-white text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                  {calls.filter(c => c.tipoServico === 'Transporte' || !!c.transportDetails).length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'history' ? 'bg-slate-900 text-white shadow-lg shadow-slate-200' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <span>🕒</span> HISTÓRICO
                <span className={`px-2 py-0.5 rounded-full text-[9px] ${activeTab === 'history' ? 'bg-white text-slate-900' : 'bg-slate-100 text-slate-500'}`}>
                  {calls.filter(c => c.date < todayStr || (c.date === todayStr && c.status === 'Realizado')).length}
                </span>
              </button>
            </div>
          </div>

          {activeTab === 'today' && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-in fade-in slide-in-from-top-4">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Buscar em Hoje</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
                <input
                  type="text"
                  placeholder="Buscar por Nº Ocorrência ou Telefone..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-red-600 text-sm"
                  value={todayFilter}
                  onChange={e => setTodayFilter(e.target.value)}
                />
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 animate-in fade-in slide-in-from-top-4">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Nº Ocorrência</label>
                <input
                  type="text"
                  placeholder="Buscar por ID..."
                  className="w-full p-3 rounded-xl border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-slate-400 text-sm"
                  value={filterId}
                  onChange={e => setFilterId(e.target.value)}
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Data Inicial</label>
                <input
                  type="date"
                  className="w-full p-3 rounded-xl border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-slate-400 text-sm"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Data Final</label>
                <input
                  type="date"
                  className="w-full p-3 rounded-xl border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-slate-400 text-sm"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 to-red-600"></div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-red-600 border-b border-red-700 text-[10px] font-black uppercase text-white shadow-sm">
                <th className="py-5 px-6 border-r border-red-500/30">N.º OCORRÊNCIA</th>
                <th className="py-5 px-6 border-r border-red-500/30">SOLICITANTE</th>
                {activeTab === 'transports' ? (
                  <>
                    <th className="py-5 px-6 border-r border-red-500/30">TRAJETO (ORIGEM ➝ DESTINO)</th>
                    <th className="py-5 px-6 text-center border-r border-red-500/30">TIPO TRANSPORTE</th>
                    <th className="py-5 px-6 text-center border-r border-red-500/30">AMBULÂNCIA</th>
                  </>
                ) : (
                  <>
                    <th className="py-5 px-6 border-r border-red-500/30">ENDEREÇO</th>
                    <th className="py-5 px-6 text-center border-r border-red-500/30">NATUREZA</th>
                    <th className="py-5 px-6 text-center border-r border-red-500/30">COMPLEXIDADE</th>
                  </>
                )}
                <th className="py-5 px-6 text-center border-r border-red-500/30">STATUS OCORRÊNCIA</th>
                <th className="py-5 px-6 text-center w-40 border-r border-red-500/30">VIATURA</th>
                <th className="py-5 px-6 text-center w-32 border-r border-red-500/30">TEMPO ATEND.</th>
                <th className="py-5 px-6 text-right">AÇÕES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCalls.map(call => (
                <tr key={call.id} className="hover:bg-slate-50 transition-colors border-b border-slate-200">
                  <td className="py-4 px-6 text-xs font-bold border-r border-slate-200">
                    <span className="bg-orange-500 text-black px-3 py-1 rounded-full font-black">#{call.id}</span>
                  </td>
                  <td className="py-4 px-6 font-bold text-slate-800 border-r border-slate-200">
                    <div className="flex items-center justify-between group">
                      <span>{activeTab === 'transports' ? (call.transportDetails?.solicitante || call.solicitante) : call.solicitante}</span>
                      <button 
                        onClick={() => {
                          setSelectedCallForContact(call);
                          setContactModalOpen(true);
                        }}
                        className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center"
                        title="Contatar Solicitante"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                        </svg>
                      </button>
                    </div>
                  </td>

                  {activeTab === 'transports' ? (
                    <>
                      <td className="py-4 px-6 text-xs text-slate-500 font-bold border-r border-slate-200">
                        {call.transportDetails?.origem} <span className="text-slate-300 mx-1">➝</span> {call.transportDetails?.destino}
                      </td>
                      <td className="py-4 px-6 text-center border-r border-slate-200">
                        <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-[9px] font-black uppercase tracking-widest border border-blue-200">
                          {call.transportDetails?.tipoTransporte}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-center border-r border-slate-200">
                        <span className="px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-[9px] font-black uppercase tracking-widest border border-slate-200">
                          {call.transportDetails?.tipoAmbulancia || '-'}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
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
                      </td>
                      <td className="py-4 px-6 text-center border-r border-slate-200">
                        {call.motivo === 'PCR' ? (
                          <span className="px-4 py-2 bg-red-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest animate-pulse border-2 border-red-400 shadow-[0_0_12px_rgba(220,38,38,0.4)]">
                            {call.motivo}
                          </span>
                        ) : (
                          <span className="px-4 py-2 bg-slate-700 text-white rounded-lg text-[9px] font-black uppercase tracking-widest">
                            {call.motivo || 'NÃO INF.'}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-center border-r border-slate-200">
                        {(() => {
                          const complexity = getComplexity(call.motivo);
                          if (complexity === 'ALTA') {
                            return (
                              <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-200 shadow-[0_0_10px_rgba(220,38,38,0.3)] animate-pulse flex items-center justify-center gap-1 w-24 mx-auto">
                                <span className="w-2 h-2 bg-red-600 rounded-full animate-ping"></span>
                                ALTA
                              </span>
                            );
                          }
                          if (complexity === 'MÉDIA') {
                            return (
                              <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-200 w-24 mx-auto block">
                                MÉDIA
                              </span>
                            );
                          }
                          return (
                            <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-green-200 w-24 mx-auto block">
                              BAIXA
                            </span>
                          );
                        })()}
                      </td>
                    </>
                  )}

                  <td className="py-4 px-6 text-center border-r border-slate-200">
                    {(() => {
                      if (call.status === 'Pendente') return <span className="px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-yellow-200">EM FILA</span>;
                      if (call.status === 'Em Regulação') return <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-200">COM MÉDICO</span>;
                      if (call.status === 'Despachado') return <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-200">DESPACHADO</span>;
                      if (call.status === 'VTR NO QTH') return <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-200 animate-pulse">VTR NO QTH</span>;
                      if (call.status === 'Em Atendimento') return <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-green-200">EM ATENDIMENTO</span>;
                      if (call.status === 'Realizado') return <span className="px-3 py-1 bg-green-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest border border-green-800">REALIZADO</span>;
                      return null;
                    })()}
                  </td>
                  <td className="py-4 px-6 text-center border-r border-slate-200">
                    {(() => {
                      // Prioridade para dados salvos no chamado
                      if (call.assignedUnitId) {
                        return (
                          <div className="flex items-center justify-center">
                            <div className="relative group cursor-help w-full">
                              <div className="px-3 py-1 bg-slate-900 text-white rounded-lg border border-slate-800 shadow-sm flex flex-col items-center justify-center gap-0.5 min-w-[80px]">
                                <span className="text-[9px] font-black uppercase tracking-widest opacity-70">{call.assignedUnitType}</span>
                                <span className="text-sm font-black tracking-tighter leading-none">{call.assignedUnitId.replace('VTR-', '')}</span>
                              </div>
                              {call.status === 'Despachado' && (
                                <div 
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                  title="Ocorrência não aceita"
                                >
                                  ✕
                                </div>
                              )}
                              {(call.status === 'Em Atendimento' || call.status === 'VTR NO QTH') && (
                                <div 
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                  title={call.status === 'VTR NO QTH' ? "Viatura no local" : "Ocorrência aceita"}
                                >
                                  ✓
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      }

                      const assignedUnit = activeUnits.find((u: any) => u.current_incident_id === call.id);
                      if (assignedUnit) {
                        return (
                          <div className="flex items-center justify-center">
                            <div className="relative group cursor-help w-full">
                              <div className="px-3 py-1 bg-slate-900 text-white rounded-lg border border-slate-800 shadow-sm flex flex-col items-center justify-center gap-0.5 min-w-[80px] w-full">
                                <span className="text-[9px] font-black uppercase tracking-widest opacity-70">{assignedUnit.type}</span>
                                <span className="text-sm font-black tracking-tighter leading-none">{assignedUnit.id.replace('VTR-', '')}</span>
                              </div>
                              {call.status === 'Despachado' && (
                                <div 
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                  title="Ocorrência não aceita"
                                >
                                  ✕
                                </div>
                              )}
                              {(call.status === 'Em Atendimento' || call.status === 'VTR NO QTH') && (
                                <div 
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white shadow-sm z-10"
                                  title={call.status === 'VTR NO QTH' ? "Viatura no local" : "Ocorrência aceita"}
                                >
                                  ✓
                                </div>
                              )}
                            </div>
                          </div>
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
                        {call.doctorTime || '00:00:00'}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex justify-end gap-2">
                      {activeTab === 'transports' ? (
                        <button onClick={() => { setSelectedCall(call); setIsTransportDetailsModalOpen(true); }} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-md active:scale-95 flex items-center gap-1">
                          VER
                        </button>
                      ) : (
                        <>
                          {call.status === 'Em Regulação' && (
                            /* Botão Despachar removido - Ação exclusiva do Rádio Operador */
                            <></>
                          )}
                          {call.status === 'Despachado' ? (
                            <span className="text-slate-400 font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 flex items-center">Despachado</span>
                          ) : call.status === 'VTR NO QTH' ? (
                            <span className="text-emerald-600 font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                              VTR NO QTH
                            </span>
                          ) : call.status === 'Em Atendimento' ? (
                            <span className="text-green-600 font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 flex items-center">Em Atendimento</span>
                          ) : call.status === 'Realizado' ? (
                            <span className="text-slate-400 font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 flex items-center">Realizado</span>
                          ) : (call.status === 'Em Regulação' && call.regulationFinished) ? (
                            <button 
                              onClick={() => setShowAlreadyAttendedModal(true)}
                              className="px-3 py-1.5 bg-slate-400 text-white rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-slate-500 transition-all shadow-md active:scale-95 flex items-center gap-1"
                            >
                              ATENDIDO
                            </button>
                          ) : (
                            <button onClick={() => {
                              // Parar som se estiver tocando
                              if (sirenAudioRef.current) {
                                sirenAudioRef.current.pause();
                                sirenAudioRef.current.currentTime = 0;
                              }
                              setIsHighComplexityAlertOpen(false);
                              setSelectedCall(call);
                              setFormData(call);
                              setAtendimentoStartTime(new Date());
                              setIsServiceSelectionModalOpen(true);
                              handleSearchAddressAPI(call.endereco);
                            }} className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-md active:scale-95 flex items-center gap-1">
                              ATENDER
                            </button>
                          )}
                          <button onClick={() => { setSelectedCall(call); setIsDetailsModalOpen(true); }} className="w-8 h-8 flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors" title="Dados Ocorrência">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                          </button>
                          <button onClick={() => { setSelectedCall(call); setFormData(call); setShowGoogleMapsModal(true); }} className="w-8 h-8 flex items-center justify-center rounded-lg text-purple-600 hover:bg-purple-50 transition-colors" title="Ver no Mapa">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg>
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredCalls.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-20 text-center">
                    <div className="flex flex-col items-center justify-center gap-4">
                      <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-4xl shadow-inner mb-2">🔍</div>
                      <div>
                        <p className="text-slate-400 font-black uppercase tracking-widest text-sm">Nenhum registro encontrado</p>
                        <p className="text-slate-300 font-bold text-xs mt-1 uppercase tracking-tighter">Não localizamos ocorrências com os filtros aplicados</p>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>

      {isServiceSelectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-[3rem] shadow-2xl border-4 border-slate-200 p-10 text-center animate-in zoom-in-95">
            <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight mb-2">Selecione o Tipo de Serviço</h2>
            <p className="text-slate-400 font-bold mb-10">Qual o procedimento para esta ocorrência?</p>

            <div className="grid grid-cols-2 gap-6">
              <button
                onClick={() => {
                  // Parar som se estiver tocando
                  if (sirenAudioRef.current) {
                    sirenAudioRef.current.pause();
                    sirenAudioRef.current.currentTime = 0;
                  }
                  setFormData(prev => ({
                    ...prev,
                    medicalClassification: {
                      natureza: prev.motivo || '',
                      complexidade: getComplexity(prev.motivo || ''),
                      tipoServico: 'Atendimento',
                      triagemMedica: '',
                      sinaisVitais: '',
                      origem: '',
                      destino: '',
                      tipoViatura: 'USA',
                      observacoes: ''
                    }
                  }));
                  setIsServiceSelectionModalOpen(false);
                  setActiveModalTab('classificacao');
                  setIsModalOpen(true);
                }}
                className="group relative bg-red-50 hover:bg-red-600 border-4 border-red-100 hover:border-red-600 p-8 rounded-[2rem] transition-all duration-300 flex flex-col items-center gap-4 active:scale-95"
              >
                <div className="w-20 h-20 bg-white group-hover:bg-white/20 rounded-full flex items-center justify-center text-4xl shadow-xl transition-colors">
                  🚑
                </div>
                <div>
                  <h3 className="text-lg font-black text-red-900 group-hover:text-white uppercase tracking-widest transition-colors">Atendimento</h3>
                  <p className="text-xs font-bold text-red-300 group-hover:text-red-100 mt-1">Envio de Viatura para Local</p>
                </div>
              </button>

              <button
                onClick={() => {
                  // Parar som se estiver tocando
                  if (sirenAudioRef.current) {
                    sirenAudioRef.current.pause();
                    sirenAudioRef.current.currentTime = 0;
                  }
                  setFormData(prev => ({
                    ...prev,
                    medicalClassification: {
                      natureza: prev.motivo || '',
                      complexidade: getComplexity(prev.motivo || ''),
                      tipoServico: 'Transporte',
                      triagemMedica: '',
                      sinaisVitais: '',
                      origem: '',
                      destino: '',
                      tipoViatura: 'USA',
                      observacoes: ''
                    }
                  }));
                  setIsServiceSelectionModalOpen(false);
                  setActiveModalTab('classificacao');
                  setIsModalOpen(true);
                }}
                className="group relative bg-blue-50 hover:bg-blue-600 border-4 border-blue-100 hover:border-blue-600 p-8 rounded-[2rem] transition-all duration-300 flex flex-col items-center gap-4 active:scale-95"
              >
                <div className="w-20 h-20 bg-white group-hover:bg-white/20 rounded-full flex items-center justify-center text-4xl shadow-xl transition-colors">
                  🏥
                </div>
                <div>
                  <h3 className="text-lg font-black text-blue-900 group-hover:text-white uppercase tracking-widest transition-colors">Transporte</h3>
                  <p className="text-xs font-bold text-blue-300 group-hover:text-blue-100 mt-1">Transferência Inter-Hospitalar</p>
                </div>
              </button>
            </div>

            <button onClick={() => setIsServiceSelectionModalOpen(false)} className="mt-10 text-slate-400 font-bold hover:text-slate-600 uppercase text-xs tracking-widest">Cancelar Operação</button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white w-full max-w-5xl rounded-[3rem] shadow-2xl border-4 border-slate-200 flex flex-col max-h-[95vh] overflow-hidden">
            <div className="bg-[#990000] p-8 text-white text-center relative">
              <h2 className="text-xl font-black uppercase tracking-tight flex items-center justify-center gap-2">
                <span className="text-2xl">🚑</span> Registro de Ocorrência
              </h2>
              <p className="text-xs font-bold opacity-80 mt-1 uppercase tracking-widest">Regulação Médica Oficial</p>
              <button onClick={() => setIsModalOpen(false)} className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all">✕</button>
            </div>

            <div className="px-10 pt-6 flex gap-2">
              <button
                onClick={() => setActiveModalTab('solicitante')}
                className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${activeModalTab === 'solicitante' ? 'bg-red-600 text-white shadow-lg' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
              >
                Dados do Solicitante
              </button>
              <button
                onClick={() => {
                  setActiveModalTab('classificacao');
                  if (!formData.medicalClassification) {
                    setFormData(prev => ({
                      ...prev,
                      medicalClassification: {
                        natureza: prev.motivo || '',
                        complexidade: getComplexity(prev.motivo || ''),
                        tipoServico: 'Atendimento',
                        triagemMedica: '',
                        sinaisVitais: '',
                        origem: '',
                        destino: '',
                        tipoViatura: 'USA',
                        observacoes: ''
                      }
                    }));
                  }
                }}
                className={`flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${activeModalTab === 'classificacao' ? 'bg-red-600 text-white shadow-lg' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
              >
                Classificação Médica
              </button>
            </div>

            <div className="overflow-y-auto p-10 space-y-8">

              {activeModalTab === 'solicitante' && (
                <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 space-y-4 shadow-sm animate-in fade-in slide-in-from-left-4">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4">Informações do Solicitante</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input ref={solicitanteRef} required placeholder="Nome do Paciente / Solicitante" className="p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none focus:border-[#990000]" value={formData.solicitante} onChange={e => setFormData({ ...formData, solicitante: e.target.value.toUpperCase() })} />
                    <input ref={telefoneRef} required placeholder="Telefone de Contato" className="p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none focus:border-[#990000]" value={formData.telefone}
                      maxLength={15}
                      onChange={e => {
                        let value = e.target.value.replace(/\D/g, '');
                        if (value.length > 11) value = value.slice(0, 11);
                        if (value.length > 10) {
                          value = value.replace(/^(\d\d)(\d{5})(\d{4}).*/, "($1) $2-$3");
                        } else if (value.length > 5) {
                          value = value.replace(/^(\d\d)(\d{4})(\d{0,4}).*/, "($1) $2-$3");
                        } else if (value.length > 2) {
                          value = value.replace(/^(\d\d)(\d{0,5}).*/, "($1) $2");
                        }
                        setFormData({ ...formData, telefone: value });
                      }}
                    />
                  </div>

                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Localidade do Chamado</p>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                    <div className="md:col-span-1">
                      <input
                        placeholder="CEP (Opcional)"
                        className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none"
                        value={formData.cep || ''}
                        onChange={handleCEPChange}
                        maxLength={8}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <div className="relative flex gap-2">
                        <div className="relative flex-1">
                          <input ref={enderecoRef} required placeholder="Endereço Completo (Rua, Número, Bairro)" className="w-full p-4 pr-12 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.endereco} onChange={e => setFormData({ ...formData, endereco: e.target.value.toUpperCase() })} />
                          <button type="button" onClick={copyAddress} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 transition-colors" title="Copiar Endereço">
                            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                          </button>
                        </div>
                        <button type="button" onClick={() => handleSearchAddressAPI()} className="bg-slate-900 text-white px-6 rounded-xl text-xl hover:bg-black transition-all" title="Localizar">{isSearchingAddress ? '⏳' : '🔍'}</button>
                        <button type="button" onClick={() => { copyAddress(); setShowGoogleMapsModal(true); }} className="bg-emerald-600 text-white px-6 rounded-xl text-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100" title="Google Maps">🗺️</button>
                      </div>
                    </div>
                  </div>

                  <div className="relative rounded-3xl overflow-hidden border-2 border-slate-100 shadow-inner group cursor-pointer" onClick={() => setShowGoogleMapsModal(true)}>
                    <div ref={mapContainerRef} className="h-48 bg-slate-50 flex items-center justify-center">
                      {!formData.coords && <p className="text-[10px] font-black text-slate-300 uppercase">Aguardando coordenadas...</p>}
                    </div>
                    {formData.coords && (
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 bg-white/90 backdrop-blur px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg transform scale-90 group-hover:scale-100 transition-all">Ampliar Mapa</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tipo de Residência</label>
                    <select className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold bg-white outline-none cursor-pointer" value={formData.tipoResidencia || ''} onChange={e => setFormData({ ...formData, tipoResidencia: e.target.value as any })}>
                      <option value="">Selecione o Tipo de Residência...</option>
                      <option value="Casa">Casa</option>
                      <option value="Apartamento">Apartamento</option>
                      <option value="Outros">Outros</option>
                    </select>
                  </div>

                  {formData.tipoResidencia === 'Casa' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="relative">
                        <input ref={quadraRef} placeholder="Quadra" className="w-full p-4 pr-20 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.quadra} onChange={e => setFormData({ ...formData, quadra: e.target.value.toUpperCase() })} />
                        {formData.quadra && (
                          <button type="button" onClick={() => clearField('quadra')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input ref={loteRef} placeholder="Lote" className="w-full p-4 pr-10 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.lote} onChange={e => setFormData({ ...formData, lote: e.target.value.toUpperCase() })} />
                        {formData.lote && (
                          <button type="button" onClick={() => clearField('lote')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {formData.tipoResidencia === 'Apartamento' && (
                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Nome do Condomínio</label>
                        <input ref={nomeCondominioRef} placeholder="Nome do Condomínio" className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.nomeCondominio} onChange={e => setFormData({ ...formData, nomeCondominio: e.target.value.toUpperCase() })} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Bloco</label>
                          <input ref={blocoRef} placeholder="Bloco" className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.bloco} onChange={e => setFormData({ ...formData, bloco: e.target.value.toUpperCase() })} />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Apartamento</label>
                          <input ref={apartamentoRef} placeholder="Apartamento" className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.apartamento} onChange={e => setFormData({ ...formData, apartamento: e.target.value.toUpperCase() })} />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Ponto de Referência</label>
                    <div className="relative">
                      <input ref={referenciaRef} placeholder="Ponto de Referência" className="w-full p-4 pr-10 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.referencia} onChange={e => setFormData({ ...formData, referencia: e.target.value.toUpperCase() })} />
                      {formData.referencia && (
                        <button type="button" onClick={() => clearField('referencia')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Triagem Inicial (Atendente)</p>
                  <div className="space-y-3">
                    <div
                      onClick={() => {
                        setNatureSelectionSource('initial');
                        setShowNatureCategoryModal(true);
                      }}
                      className="w-full p-4 rounded-xl border-2 border-slate-400 hover:border-red-600 focus-within:border-red-600 focus-within:ring-4 focus-within:ring-red-100 font-bold bg-white outline-none cursor-pointer flex items-center justify-between transition-all group"
                    >
                      <span className={formData.motivo ? 'text-slate-800' : 'text-slate-400'}>
                        {formData.motivo || 'Selecione a Natureza da Ocorrência...'}
                      </span>
                      <span className="text-slate-400 group-hover:text-red-600 transition-colors">🔍</span>
                    </div>

                    {showNewNatureInput && (
                      <div className="flex gap-2 animate-in slide-in-from-top-2 duration-200">
                        <input
                          autoFocus
                          placeholder="Digite a nova natureza..."
                          className="flex-1 p-4 rounded-xl border-2 border-blue-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100 font-bold outline-none"
                          value={newNatureName}
                          onChange={e => setNewNatureName(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddNewNature();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={handleAddNewNature}
                          className="bg-blue-600 text-white px-6 rounded-xl font-black text-xs uppercase hover:bg-blue-700 transition-all"
                        >
                          ADICIONAR
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Observações do Atendente</p>
                  <div className="relative">
                    <textarea ref={observacoesRef} placeholder="Dados adicionais da ocorrência..." className="w-full p-4 pr-20 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[100px]" value={formData.observacoes} onChange={e => setFormData({ ...formData, observacoes: e.target.value.toUpperCase() })} />
                    <div className="absolute right-4 top-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startSpeechRecognition('observacoes')}
                        className={`p-2 rounded-full transition-all ${recordingField === 'observacoes' ? 'bg-red-100 text-red-600 animate-pulse' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                        title="Gravar por voz"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                          <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                          <line x1="12" y1="19" x2="12" y2="23"></line>
                          <line x1="8" y1="23" x2="16" y2="23"></line>
                        </svg>
                      </button>
                      {formData.observacoes && (
                        <button type="button" onClick={() => clearField('observacoes')} className="text-slate-400 hover:text-red-600 transition-colors">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeModalTab === 'classificacao' && (
                <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 space-y-6 shadow-sm animate-in fade-in slide-in-from-right-4">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4">Classificação Médica Oficial</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Natureza</label>
                      <div
                        onClick={() => {
                          setNatureSelectionSource('medical');
                          setShowNatureCategoryModal(true);
                        }}
                        className="w-full p-4 rounded-xl border-2 border-slate-400 hover:border-red-600 focus-within:border-red-600 focus-within:ring-4 focus-within:ring-red-100 font-bold bg-white outline-none cursor-pointer flex items-center justify-between transition-all group"
                      >
                        <span className={(formData.medicalClassification?.natureza || formData.motivo) ? 'text-slate-800' : 'text-slate-400'}>
                          {formData.medicalClassification?.natureza || formData.motivo || 'Selecione a Natureza...'}
                        </span>
                        <span className="text-slate-400 group-hover:text-red-600 transition-colors">🔍</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Complexidade</label>
                      <select
                        className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold bg-white outline-none"
                        value={formData.medicalClassification?.complexidade || getComplexity(formData.motivo || '')}
                        onChange={e => setFormData({
                          ...formData,
                          medicalClassification: {
                            ...(formData.medicalClassification || {
                              natureza: formData.motivo || '',
                              complexidade: getComplexity(formData.motivo || ''),
                              tipoServico: 'Atendimento',
                              triagemMedica: '',
                              sinaisVitais: '',
                              origem: '',
                              destino: '',
                              tipoViatura: 'USA',
                              observacoes: ''
                            }),
                            complexidade: e.target.value
                          }
                        })}
                      >
                        <option value="ALTA">ALTA</option>
                        <option value="MÉDIA">MÉDIA</option>
                        <option value="BAIXA">BAIXA</option>
                      </select>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 mb-6">
                    <div className="flex items-center gap-3">
                      <span className="w-2 h-2 rounded-full bg-slate-900"></span>
                      <p className="text-xs font-black text-slate-500 uppercase tracking-widest">
                        Tipo de Serviço Selecionado:
                        <span className={`ml-2 px-3 py-1 rounded-full text-white ${formData.medicalClassification?.tipoServico === 'Atendimento' ? 'bg-red-600' : 'bg-blue-600'}`}>
                          {formData.medicalClassification?.tipoServico}
                        </span>
                      </p>
                    </div>
                  </div>

                  {(formData.medicalClassification?.tipoServico === 'Atendimento') && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-top-4">
                      {/* Observações do Atendente com Botão Copiar */}
                      <div className="bg-amber-50 p-6 rounded-2xl border-2 border-amber-100 shadow-sm relative overflow-hidden group transition-all hover:border-amber-200">
                        <div className="absolute top-0 left-0 w-1 h-full bg-amber-400"></div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-amber-600">📝</span>
                            <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Observações do Atendente</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTriagem = formData.medicalClassification?.triagemMedica || '';
                              const observations = formData.observacoes || '';
                              if (observations) {
                                const newTriagem = currentTriagem 
                                  ? `${currentTriagem}\n${observations}\n` 
                                  : `${observations}\n`;
                                
                                setFormData({
                                  ...formData,
                                  medicalClassification: {
                                    ...(formData.medicalClassification || {
                                      natureza: formData.motivo || '',
                                      complexidade: getComplexity(formData.motivo || ''),
                                      tipoServico: 'Atendimento',
                                      triagemMedica: '',
                                      sinaisVitais: '',
                                      origem: '',
                                      destino: '',
                                      tipoViatura: 'USA',
                                      observacoes: ''
                                    }),
                                    triagemMedica: newTriagem
                                  }
                                });
                                
                                // Focar no textarea e colocar o cursor no final
                                setTimeout(() => {
                                  if (triagemMedicaRef.current) {
                                    triagemMedicaRef.current.focus();
                                    triagemMedicaRef.current.setSelectionRange(newTriagem.length, newTriagem.length);
                                  }
                                }, 100);
                              }
                            }}
                            className="w-8 h-8 flex items-center justify-center bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-all shadow-md active:scale-90"
                            title="Copiar para Triagem Médica"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
                            </svg>
                          </button>
                        </div>
                        <div className="text-sm font-bold text-slate-700 leading-relaxed italic bg-white/50 p-4 rounded-xl border border-amber-50">
                          {formData.observacoes || <span className="text-slate-400 font-normal">Nenhuma observação registrada pelo atendente.</span>}
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Triagem Médica</label>
                        <div className="relative">
                          <textarea
                            ref={triagemMedicaRef}
                            placeholder="Descreva a triagem médica..."
                            className="w-full p-4 pr-12 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[100px]"
                            value={formData.medicalClassification?.triagemMedica || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, triagemMedica: e.target.value }
                            })}
                          />
                          <div className="absolute right-3 top-3 flex items-center gap-2">
                            {recordingField === 'triagemMedica' && (
                              <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                                <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                                Áudio Ativo
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startSpeechRecognition('triagemMedica')}
                              className={`p-2 rounded-full transition-all ${recordingField === 'triagemMedica' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                              title="Gravar por voz"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                                <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                                <line x1="12" y1="19" x2="12" y2="23"></line>
                                <line x1="8" y1="23" x2="16" y2="23"></line>
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Observações Médicas</label>
                        <div className="relative">
                          <textarea
                            ref={medicalObservacoesRef}
                            placeholder="Observações adicionais para a regulação..."
                            className="w-full p-4 pr-12 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[80px]"
                            value={formData.medicalClassification?.observacoes || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, observacoes: e.target.value }
                            })}
                          />
                          <div className="absolute right-3 top-3 flex items-center gap-2">
                            {recordingField === 'medicalObservacoes' && (
                              <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                                <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                                Áudio Ativo
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startSpeechRecognition('medicalObservacoes')}
                              className={`p-2 rounded-full transition-all ${recordingField === 'medicalObservacoes' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                              title="Gravar por voz"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                                <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                                <line x1="12" y1="19" x2="12" y2="23"></line>
                                <line x1="8" y1="23" x2="16" y2="23"></line>
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tipo de Viatura</label>
                        <div className="flex flex-col gap-2">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 italic">Selecione o check verde na parte superior do botão</p>
                          <div className="flex gap-2">
                            {['USA', 'USB', 'MOTOLANCIA'].map(v => {
                              const isSelected = (formData.medicalClassification?.tipoViatura || 'USA') === v;
                              
                              // Verificar se há uma viatura despachada para este chamado (Fast Track ou Normal)
                              const currentCall = calls.find(c => c.id === selectedCall?.id);
                              const assignedUnit = activeUnits.find(u => u.id === currentCall?.assignedUnitId);
                              const isAssignedToThisType = assignedUnit && assignedUnit.type === v;

                              return (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => setFormData({
                                    ...formData,
                                    medicalClassification: { ...formData.medicalClassification!, tipoViatura: v as any }
                                  })}
                                  className={`flex-1 py-4 px-2 rounded-2xl font-black uppercase text-[11px] tracking-widest border-2 transition-all flex flex-col items-center justify-center gap-1 relative overflow-hidden ${isSelected
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-xl shadow-slate-200 scale-[1.02]'
                                    : 'bg-white text-slate-400 border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                  {/* Selo de Viatura Enviada (Fast Track) */}
                                  {isAssignedToThisType && (
                                    <div className="absolute top-1 right-1 bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded-md shadow-sm z-20 flex flex-col items-center leading-none animate-pulse">
                                      <span className="opacity-75 text-[6px]">ENVIADO</span>
                                      <span className="whitespace-nowrap">{assignedUnit.type} {assignedUnit.plate}</span>
                                    </div>
                                  )}

                                  {isSelected && (
                                    <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500 animate-in fade-in slide-in-from-top-1 duration-300"></div>
                                  )}
                                  <div className={`w-6 h-6 rounded-full flex items-center justify-center mb-1 transition-all ${isSelected ? 'bg-emerald-500 text-white scale-110' : 'bg-slate-100 text-transparent border border-slate-200'}`}>
                                    <span className="text-xs font-black">✔</span>
                                  </div>
                                  {v}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {(formData.medicalClassification?.tipoServico === 'Transporte') && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-top-4">
                      {/* Observações do Atendente com Botão Copiar */}
                      <div className="bg-amber-50 p-6 rounded-2xl border-2 border-amber-100 shadow-sm relative overflow-hidden group transition-all hover:border-amber-200">
                        <div className="absolute top-0 left-0 w-1 h-full bg-amber-400"></div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-amber-600">📝</span>
                            <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Observações do Atendente</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTriagem = formData.medicalClassification?.triagemMedica || '';
                              const observations = formData.observacoes || '';
                              if (observations) {
                                const newTriagem = currentTriagem 
                                  ? `${currentTriagem}\n${observations}\n` 
                                  : `${observations}\n`;
                                
                                setFormData({
                                  ...formData,
                                  medicalClassification: {
                                    ...(formData.medicalClassification || {
                                      natureza: formData.motivo || '',
                                      complexidade: getComplexity(formData.motivo || ''),
                                      tipoServico: 'Transporte',
                                      triagemMedica: '',
                                      sinaisVitais: '',
                                      origem: '',
                                      destino: '',
                                      tipoViatura: 'USA',
                                      observacoes: ''
                                    }),
                                    triagemMedica: newTriagem
                                  }
                                });
                                
                                // Focar no textarea e colocar o cursor no final
                                setTimeout(() => {
                                  if (triagemMedicaRef.current) {
                                    triagemMedicaRef.current.focus();
                                    triagemMedicaRef.current.setSelectionRange(newTriagem.length, newTriagem.length);
                                  }
                                }, 100);
                              }
                            }}
                            className="w-8 h-8 flex items-center justify-center bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-all shadow-md active:scale-90"
                            title="Copiar para Triagem Médica"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
                            </svg>
                          </button>
                        </div>
                        <div className="text-sm font-bold text-slate-700 leading-relaxed italic bg-white/50 p-4 rounded-xl border border-amber-50">
                          {formData.observacoes || <span className="text-slate-400 font-normal">Nenhuma observação registrada pelo atendente.</span>}
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Triagem Médica</label>
                        <div className="relative">
                          <textarea
                            ref={triagemMedicaRef}
                            placeholder="Descreva a triagem médica..."
                            className="w-full p-4 pr-12 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[100px]"
                            value={formData.medicalClassification?.triagemMedica || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, triagemMedica: e.target.value }
                            })}
                          />
                          <div className="absolute right-3 top-3 flex items-center gap-2">
                            {recordingField === 'triagemMedica' && (
                              <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                                <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                                Áudio Ativo
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startSpeechRecognition('triagemMedica')}
                              className={`p-2 rounded-full transition-all ${recordingField === 'triagemMedica' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                              title="Gravar por voz"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                                <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                                <line x1="12" y1="19" x2="12" y2="23"></line>
                                <line x1="8" y1="23" x2="16" y2="23"></line>
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Sinais Vitais</label>
                        <input
                          placeholder="PA, FC, FR, SatO2, Temp, HGT, Glasgow..."
                          className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none"
                          value={formData.medicalClassification?.sinaisVitais || ''}
                          onChange={e => setFormData({
                            ...formData,
                            medicalClassification: { ...formData.medicalClassification!, sinaisVitais: e.target.value }
                          })}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Origem</label>
                          <input
                            placeholder="Local de Origem"
                            className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none"
                            value={formData.medicalClassification?.origem || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, origem: e.target.value }
                            })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Destino</label>
                          <input
                            placeholder="Local de Destino"
                            className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none"
                            value={formData.medicalClassification?.destino || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, destino: e.target.value }
                            })}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Observações Médicas</label>
                        <div className="relative">
                          <textarea
                            ref={medicalObservacoesRef}
                            placeholder="Observações adicionais para a regulação..."
                            className="w-full p-4 pr-12 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[80px]"
                            value={formData.medicalClassification?.observacoes || ''}
                            onChange={e => setFormData({
                              ...formData,
                              medicalClassification: { ...formData.medicalClassification!, observacoes: e.target.value }
                            })}
                          />
                          <div className="absolute right-3 top-3 flex items-center gap-2">
                            {recordingField === 'medicalObservacoes' && (
                              <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                                <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                                Áudio Ativo
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startSpeechRecognition('medicalObservacoes')}
                              className={`p-2 rounded-full transition-all ${recordingField === 'medicalObservacoes' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                              title="Gravar por voz"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                                <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                                <line x1="12" y1="19" x2="12" y2="23"></line>
                                <line x1="8" y1="23" x2="16" y2="23"></line>
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tipo de Viatura</label>
                        <div className="flex flex-col gap-2">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 italic">Selecione o check verde na parte superior do botão</p>
                          <div className="flex gap-2">
                            {['USA', 'USB', 'MOTOLANCIA'].map(v => {
                              const isSelected = (formData.medicalClassification?.tipoViatura || 'USA') === v;
                              return (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => setFormData({
                                    ...formData,
                                    medicalClassification: { ...formData.medicalClassification!, tipoViatura: v as any }
                                  })}
                                  className={`flex-1 py-4 px-2 rounded-2xl font-black uppercase text-[11px] tracking-widest border-2 transition-all flex flex-col items-center justify-center gap-1 relative overflow-hidden ${isSelected
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-xl shadow-slate-200 scale-[1.02]'
                                    : 'bg-white text-slate-400 border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                  {isSelected && (
                                    <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500 animate-in fade-in slide-in-from-top-1 duration-300"></div>
                                  )}
                                  <div className={`w-6 h-6 rounded-full flex items-center justify-center mb-1 transition-all ${isSelected ? 'bg-emerald-500 text-white scale-110' : 'bg-slate-100 text-transparent border border-slate-200'}`}>
                                    <span className="text-xs font-black">✔</span>
                                  </div>
                                  {v}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-4 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => handleSave(false)} className="flex-1 bg-slate-100 text-slate-500 p-4 rounded-xl font-black uppercase text-xs tracking-widest hover:bg-slate-200 active:scale-[0.98] transition-all border-2 border-slate-200">SALVAR (EM ANDAMENTO)</button>
                <button type="button" onClick={() => handleSave(true)} className="flex-1 bg-red-600 text-white p-4 rounded-xl font-black uppercase text-xs tracking-widest shadow-xl shadow-red-200 hover:bg-red-700 active:scale-[0.98] transition-all border-2 border-red-600">FINALIZAR E ENVIAR 🚑</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isStartCallModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[3rem] overflow-hidden max-w-lg w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95 flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 p-8 text-white text-center relative">
              <h3 className="text-xl font-black uppercase tracking-tight">Nova Ocorrência</h3>
              <p className="text-xs font-bold opacity-80 mt-1">Identificação do Solicitante</p>
              <button onClick={() => setIsStartCallModalOpen(false)} className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all">✕</button>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-1">Telefone, Nome ou Data</label>
                <div className="relative flex gap-2">
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Digite Telefone, Nome ou Data..."
                    className="w-full p-4 pr-12 rounded-xl border-2 border-slate-300 focus:border-slate-900 font-bold text-lg outline-none"
                    value={searchTerm}
                    onChange={e => {
                      let val = e.target.value;
                      const isNumeric = /^[0-9()-\s]*$/.test(val);

                      if (isNumeric) {
                        let nums = val.replace(/\D/g, '');
                        if (nums.length > 11) nums = nums.slice(0, 11);
                        if (nums.length > 10) val = nums.replace(/^(\d\d)(\d{5})(\d{4}).*/, "($1) $2-$3");
                        else if (nums.length > 5) val = nums.replace(/^(\d\d)(\d{4})(\d{0,4}).*/, "($1) $2-$3");
                        else if (nums.length > 2) val = nums.replace(/^(\d\d)(\d{0,5}).*/, "($1) $2");
                        else val = nums;
                      }

                      setSearchTerm(val);
                      setHasSearched(false);
                    }}
                    onKeyDown={e => e.key === 'Enter' && handleSearch()}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => { setSearchTerm(''); setFoundHistory([]); setHasSearched(false); searchInputRef.current?.focus(); }}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                      </svg>
                    </button>
                  )}
                </div>

                {hasSearched && foundHistory.length === 0 && (
                  <div className="mt-4 animate-in fade-in slide-in-from-top-2">
                    <p className="text-xs font-bold text-slate-500 mb-3 text-center">Nenhuma ocorrência encontrada com esses dados.</p>
                    <div className="flex items-center justify-between bg-red-50 p-4 rounded-xl border border-red-100">
                      <span className="text-[10px] font-black uppercase text-red-600 tracking-widest">Deseja abrir uma nova ocorrência?</span>
                      <button onClick={startNewCallEmpty} className="bg-red-600 text-white px-6 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest shadow-md hover:bg-red-700 transition-all">
                        Sim, Cadastrar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {foundHistory.length > 0 && (
                <div className="space-y-4 animate-in slide-in-from-top-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <span className="text-green-500 text-xl">✓</span>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Histórico Localizado</p>
                  </div>
                  {foundHistory.map((h, i) => (
                    <div key={i} className="bg-blue-50 p-5 rounded-2xl border-2 border-blue-100 relative group hover:border-blue-400 transition-all cursor-pointer" onClick={() => startNewCallWithHistory(h, true)}>
                      <div className="pr-20">
                        <p className="text-xs font-bold text-slate-800 leading-tight mb-1">{h.endereco}</p>
                        <p className="text-[10px] font-black text-blue-600 uppercase">Solicitante: {h.solicitante || 'N/A'}</p>
                      </div>
                      <button className="absolute right-4 top-1/2 -translate-y-1/2 bg-blue-600 text-white px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest shadow-md">USAR ESTE</button>
                    </div>
                  ))}
                </div>
              )}

              <button onClick={startNewCallEmpty} className="w-full py-4 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black text-[10px] uppercase tracking-[0.2em] rounded-xl transition-all">
                {foundHistory.length > 0 ? 'IGNORAR E INICIAR NOVO' : 'INICIAR SEM HISTÓRICO'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showEmptyWarning && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[3rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95">
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-3xl">⚠️</div>
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight text-slate-800">Campo Vazio</h3>
                <p className="text-xs font-bold text-slate-400 mt-2">Por favor, digite um telefone para buscar no histórico.</p>
              </div>
              <button onClick={() => { setShowEmptyWarning(false); setTimeout(() => searchInputRef.current?.focus(), 100); }} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-black transition-all">ENTENDIDO</button>
            </div>
          </div>
        </div>
      )}

      {showFastTrackSuccessModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[3rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-green-500 animate-in zoom-in-95">
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto text-3xl text-green-500">✓</div>
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight text-slate-800">Fast Track Enviado!</h3>
                <p className="text-xs font-bold text-slate-400 mt-2">Enviado ao Rádio Operador. Abrindo Registro de Ocorrência...</p>
              </div>
              <button onClick={() => setShowFastTrackSuccessModal(false)} className="w-full bg-green-500 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-green-600 transition-all">OK</button>
            </div>
          </div>
        </div>
      )}

      {showGoogleMapsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4">
          <div className="bg-white w-full h-full max-w-7xl max-h-[90vh] rounded-[3.5rem] shadow-2xl overflow-hidden border-4 border-emerald-500 flex flex-col">
            <div className="bg-emerald-600 p-6 text-white flex justify-between items-center">
              <h3 className="text-xl font-black uppercase tracking-tight">🗺️ Navegação Tática Google</h3>
              <button onClick={() => setShowGoogleMapsModal(false)} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/20 hover:bg-red-600 transition-all">✕</button>
            </div>
            <div className="flex-1 relative">
              <iframe src={`https://maps.google.com/maps?q=${encodeURIComponent(formData.endereco)}&output=embed`} className="w-full h-full border-none" allowFullScreen loading="lazy"></iframe>
              <div className="absolute top-6 right-6 bg-white/95 backdrop-blur p-6 rounded-[2.5rem] border-2 border-emerald-100 shadow-2xl max-w-sm w-full space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="border-b border-emerald-50 pb-2 flex items-center gap-2 sticky top-0 bg-white/95 backdrop-blur pt-1 z-10">
                  <span className="text-xl">🚑</span>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Ficha de Triagem</p>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Solicitante</p>
                      <p className="text-xs font-black text-slate-900 leading-tight">{formData.solicitante || 'NÃO IDENTIFICADO'}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Telefone</p>
                      <p className="text-xs font-black text-slate-900 leading-tight">{formData.telefone || '-'}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase">Local do Resgate</p>
                    <p className="text-xs font-bold text-slate-800 leading-tight">{formData.endereco}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Quadra</p>
                      <p className="text-xs font-bold text-slate-900">{formData.quadra || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Lote</p>
                      <p className="text-xs font-bold text-slate-900">{formData.lote || '-'}</p>
                    </div>
                  </div>

                  {(formData.nomeCondominio || formData.bloco || formData.apartamento) && (
                    <div className="bg-slate-50 p-3 rounded-xl">
                      <p className="text-[9px] font-black text-slate-400 uppercase mb-1">Condomínio</p>
                      <p className="text-xs font-bold text-slate-900">{formData.nomeCondominio}</p>
                      <div className="flex gap-2 mt-1">
                        {formData.bloco && <span className="text-[10px] bg-white px-2 py-0.5 rounded border border-slate-200">Bl: {formData.bloco}</span>}
                        {formData.apartamento && <span className="text-[10px] bg-white px-2 py-0.5 rounded border border-slate-200">Ap: {formData.apartamento}</span>}
                      </div>
                    </div>
                  )}

                  {formData.referencia && (
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Ponto de Referência</p>
                      <p className="text-xs font-medium text-slate-600 italic">"{formData.referencia}"</p>
                    </div>
                  )}

                  <div className="bg-red-50 p-3 rounded-xl border border-red-100">
                    <p className="text-[9px] font-black text-red-400 uppercase">Natureza</p>
                    <p className="text-sm font-black text-red-700">{formData.motivo || 'NÃO INFORMADO'}</p>
                  </div>

                  {formData.observacoes && (
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase">Observações</p>
                      <p className="text-xs font-medium text-slate-600">{formData.observacoes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {isDetailsModalOpen && selectedCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-[2.5rem] shadow-2xl border-4 border-slate-200 flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95">
            <div className="bg-slate-50 p-6 flex justify-between items-center border-b border-slate-100">
              <h2 className="text-lg font-black uppercase tracking-widest text-slate-800 flex items-center gap-3">
                <span className="text-2xl">📋</span> Dados Ocorrência #{selectedCall.id}
              </h2>
              <button onClick={() => setIsDetailsModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-red-600 transition-all font-bold">✕</button>
            </div>

            <div className="p-8 space-y-8 bg-white overflow-y-auto">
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
                    <div className="flex gap-4 mt-2">
                       {selectedCall.quadra && <span className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-600 font-bold">Qd: {selectedCall.quadra}</span>}
                       {selectedCall.lote && <span className="text-xs bg-slate-100 px-2 py-1 rounded text-slate-600 font-bold">Lt: {selectedCall.lote}</span>}
                    </div>
                  </div>
                  {selectedCall.referencia && (
                    <div className="md:col-span-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Ponto de Referência</p>
                      <p className="font-bold text-slate-800 italic">"{selectedCall.referencia}"</p>
                    </div>
                  )}
                  {selectedCall.observacoes && (
                    <div className="md:col-span-2 bg-white p-4 rounded-xl border border-slate-200">
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Observações</p>
                      <p className="text-sm text-slate-600">{selectedCall.observacoes}</p>
                    </div>
                  )}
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

                    <div className="space-y-4">
                        {selectedCall.medicalClassification.triagemMedica && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Triagem Médica</p>
                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.triagemMedica}</p>
                          </div>
                        )}

                        {/* Evolução Médica */}
                        {selectedCall.medicalClassification.evolucao && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm border-l-4 border-l-blue-400">
                            <p className="text-[10px] font-black text-blue-500 uppercase mb-2">Evolução Médica</p>
                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.evolucao}</p>
                          </div>
                        )}

                        {/* Contrarregulação */}
                        {selectedCall.medicalClassification.contrarregulacao && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm border-l-4 border-l-purple-400">
                            <p className="text-[10px] font-black text-purple-500 uppercase mb-2">Contrarregulação</p>
                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.contrarregulacao}</p>
                          </div>
                        )}

                        {selectedCall.medicalClassification.observacoes && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Observações Médicas</p>
                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedCall.medicalClassification.observacoes}</p>
                          </div>
                        )}
                      </div>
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

              {/* DADOS SOCORRISTA (RELATÓRIO DE ATENDIMENTO) */}
              <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                <h3 className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 bg-emerald-600 rounded-full"></span>
                  Relatório de Atendimento
                </h3>
                {selectedCall.relatorioAtendimento ? (
                  <div className="space-y-4">
                    <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm">
                      <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-2 border-b border-emerald-100 pb-1">Sinais Vitais</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold text-slate-700">
                        <div><span className="text-emerald-500">PA:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.paSistolica || '--'}x{selectedCall.relatorioAtendimento.sinaisVitais?.paDiastolica || '--'} mmHg</div>
                        <div><span className="text-emerald-500">FC:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.fc || '--'} bpm</div>
                        <div><span className="text-emerald-500">FR:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.fr || '--'} irpm</div>
                        <div><span className="text-emerald-500">SpO2:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.spo2 || '--'}%</div>
                        <div><span className="text-emerald-500">Temp:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.tax || '--'}°C</div>
                        <div><span className="text-emerald-500">HGT:</span> {selectedCall.relatorioAtendimento.sinaisVitais?.hgt || '--'} mg/dL</div>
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
                className="w-full bg-slate-900 hover:bg-black text-white p-4 rounded-xl font-black uppercase text-xs tracking-widest transition-all shadow-lg"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Seleção de Natureza (Categorias e Tipos) */}
      {showNatureCategoryModal && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-2xl w-full shadow-2xl border-4 border-red-500 animate-in zoom-in-95 flex flex-col max-h-[90vh]">
            <div className="bg-red-600 p-6 text-white text-center relative shrink-0">
              <h2 className="text-xl font-black uppercase tracking-tight">Natureza da Ocorrência</h2>
              <p className="text-red-100 text-[10px] font-bold uppercase tracking-widest mt-1">
                {selectedNatureCategory ? 'Selecione o tipo de atendimento' : 'Selecione uma categoria'}
              </p>
              <button 
                onClick={() => {
                  setShowNatureCategoryModal(false);
                  setSelectedNatureCategory(null);
                }} 
                className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all"
              >✕</button>
            </div>

            <div className="p-8 overflow-y-auto">
              {!selectedNatureCategory ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {natureCategories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedNatureCategory(cat.id)}
                      className="flex items-center gap-4 p-4 bg-slate-50 hover:bg-red-50 rounded-2xl border-2 border-slate-100 hover:border-red-200 transition-all group text-left"
                    >
                      <span className="text-3xl grayscale group-hover:grayscale-0 transition-all">{cat.icon}</span>
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest group-hover:text-red-600">Categoria</p>
                        <p className="font-bold text-slate-700 leading-tight">{cat.title}</p>
                      </div>
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setShowNewNatureInput(true);
                      setShowNatureCategoryModal(false);
                    }}
                    className="flex items-center gap-4 p-4 bg-blue-50 hover:bg-blue-100 rounded-2xl border-2 border-blue-100 transition-all group text-left"
                  >
                    <span className="text-3xl">➕</span>
                    <div>
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Personalizado</p>
                      <p className="font-bold text-blue-700 leading-tight">CADASTRAR NOVA NATUREZA</p>
                    </div>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <button 
                    onClick={() => setSelectedNatureCategory(null)}
                    className="flex items-center gap-2 text-red-600 font-black text-[10px] uppercase tracking-widest hover:underline mb-4"
                  >
                    ← Voltar para Categorias
                  </button>
                  <div className="grid grid-cols-1 gap-2">
                    {natureCategories.find(c => c.id === selectedNatureCategory)?.items.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          if (natureSelectionSource === 'initial') {
                            setFormData({ ...formData, motivo: item });
                          } else {
                            setFormData({
                              ...formData,
                              medicalClassification: {
                                ...(formData.medicalClassification || {
                                  natureza: '',
                                  complexidade: getComplexity(item),
                                  tipoServico: 'Atendimento',
                                  triagemMedica: '',
                                  sinaisVitais: '',
                                  origem: '',
                                  destino: '',
                                  tipoViatura: 'USA',
                                  observacoes: ''
                                }),
                                natureza: item,
                                complexidade: getComplexity(item)
                              }
                            });
                          }
                          setShowNatureCategoryModal(false);
                          setSelectedNatureCategory(null);
                          setShowNewNatureInput(false);
                          setTimeout(() => triagemMedicaRef.current?.focus(), 100);
                        }}
                        className="w-full p-4 bg-slate-50 hover:bg-emerald-50 rounded-xl border-2 border-slate-100 hover:border-emerald-200 transition-all text-left font-bold text-slate-700 flex items-center justify-between group"
                      >
                        <span>{item}</span>
                        <span className="text-emerald-500 opacity-0 group-hover:opacity-100 transition-all">✓</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isTransportDetailsModalOpen && selectedCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-[2rem] shadow-2xl border-4 border-slate-200 flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
              <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <span>🚑</span> Dados do Transporte #{selectedCall.id}
              </h2>
              <button onClick={() => setIsTransportDetailsModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors">✕</button>
            </div>
            <div className="p-8 overflow-y-auto space-y-8">
              {/* Cabeçalho */}
              <div className="flex flex-wrap gap-4 items-center justify-between border-b border-slate-100 pb-6">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Solicitante</p>
                  <p className="font-bold text-slate-800 text-lg">{selectedCall.transportDetails?.solicitante || selectedCall.solicitante}</p>
                </div>
                <div className="flex gap-2">
                  <span className="px-4 py-2 bg-blue-100 text-blue-700 rounded-xl text-[10px] font-black uppercase tracking-widest border border-blue-200">
                    {selectedCall.transportDetails?.tipoTransporte}
                  </span>
                  <span className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-widest border border-slate-200">
                    {selectedCall.transportDetails?.tipoAmbulancia || 'N/A'}
                  </span>
                </div>
              </div>

              {/* Trajeto */}
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Dados do Trajeto</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative z-10">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-2 h-2 rounded-full bg-green-500"></span>
                      <p className="text-xs font-black text-slate-500 uppercase">Origem</p>
                    </div>
                    <p className="text-lg font-bold text-slate-800">{selectedCall.transportDetails?.origem}</p>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-2 h-2 rounded-full bg-red-500"></span>
                      <p className="text-xs font-black text-slate-500 uppercase">Destino</p>
                    </div>
                    <p className="text-lg font-bold text-slate-800">{selectedCall.transportDetails?.destino}</p>
                  </div>
                </div>

                {/* Seta decorativa entre colunas no desktop */}
                <div className="hidden md:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-200 text-4xl">➝</div>
              </div>

              {/* Dados do Paciente */}
              <div>
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <span className="w-4 h-0.5 bg-slate-300"></span> Dados do Paciente
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="col-span-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Nome do Paciente</p>
                    <p className="font-bold text-slate-800 border-b border-slate-100 pb-2">{selectedCall.transportDetails?.nomePaciente}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Idade</p>
                    <p className="font-bold text-slate-800 border-b border-slate-100 pb-2">{selectedCall.transportDetails?.idade} Anos</p>
                  </div>
                </div>
              </div>

              {/* Condições Clínicas */}
              <div className="bg-red-50 p-6 rounded-2xl border border-red-100">
                <h3 className="text-[10px] font-black text-red-400 uppercase tracking-widest mb-4">Condições Clínicas</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-[10px] font-black text-red-300 uppercase mb-1">Comorbidades</p>
                    <p className="text-sm font-bold text-slate-800">{selectedCall.transportDetails?.comorbidades || 'Nenhuma relatada'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-red-300 uppercase mb-1">Alergias</p>
                    <p className="text-sm font-bold text-slate-800">{selectedCall.transportDetails?.alergias || 'Nenhuma relatada'}</p>
                  </div>
                  <div className="col-span-full">
                    <p className="text-[10px] font-black text-red-300 uppercase mb-1">Estado do Paciente</p>
                    <p className="text-sm font-bold text-slate-800">{selectedCall.transportDetails?.estadoPaciente}</p>
                  </div>
                </div>
              </div>

              {/* Suporte de Vida */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className={`p-4 rounded-xl border-2 ${selectedCall.transportDetails?.entubado === 'Sim' ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-100'}`}>
                  <p className="text-[9px] font-black uppercase text-slate-400 mb-1">Entubado</p>
                  <p className={`text-lg font-black ${selectedCall.transportDetails?.entubado === 'Sim' ? 'text-red-600' : 'text-slate-700'}`}>{selectedCall.transportDetails?.entubado}</p>
                </div>
                <div className={`p-4 rounded-xl border-2 ${selectedCall.transportDetails?.usoOxigenio === 'Sim' ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-100'}`}>
                  <p className="text-[9px] font-black uppercase text-slate-400 mb-1">Uso de Oxigênio</p>
                  <div className="flex items-end gap-1">
                    <p className={`text-lg font-black ${selectedCall.transportDetails?.usoOxigenio === 'Sim' ? 'text-blue-600' : 'text-slate-700'}`}>{selectedCall.transportDetails?.usoOxigenio}</p>
                    {selectedCall.transportDetails?.usoOxigenio === 'Sim' && (
                      <span className="text-xs font-bold text-blue-400 mb-1">({selectedCall.transportDetails?.litrosOxigenio} L)</span>
                    )}
                  </div>
                </div>
                <div className="p-4 rounded-xl border-2 bg-slate-50 border-slate-100">
                  <p className="text-[9px] font-black uppercase text-slate-400 mb-1">Escala Glasgow</p>
                  <p className="text-lg font-black text-slate-700">{selectedCall.transportDetails?.glasgow}</p>
                </div>
              </div>

              {/* Medicações */}
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Medicações em Uso</p>
                <div className="p-4 bg-yellow-50 rounded-xl border border-yellow-100 text-sm font-bold text-slate-700 italic">
                  {selectedCall.transportDetails?.medicacoes || 'Nenhuma medicação informada.'}
                </div>
              </div>

              {/* Acompanhante */}
              {selectedCall.transportDetails?.temAcompanhante === 'Sim' && (
                <div className="border-t border-slate-100 pt-6">
                  <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <span className="w-4 h-0.5 bg-slate-300"></span> Dados do Acompanhante
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Nome</p>
                      <p className="font-bold text-slate-800">{selectedCall.transportDetails?.nomeAcompanhante}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Telefone</p>
                      <p className="font-bold text-slate-800">{selectedCall.transportDetails?.telefoneAcompanhante}</p>
                    </div>
                  </div>
                </div>
              )}

            </div>
            <div className="bg-slate-50 p-6 border-t border-slate-200 flex justify-end">
              <button onClick={() => setIsTransportDetailsModalOpen(false)} className="bg-slate-900 text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-black transition-all shadow-lg">Fechar Visualização</button>
            </div>
          </div>
        </div>
      )}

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

      {showAlreadyAttendedModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95">
            <div className="p-8 text-center space-y-6">
              <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mx-auto text-4xl">
                ✅
              </div>
              <div>
                <h3 className="text-xl font-black uppercase tracking-tight text-slate-800">Aviso</h3>
                <p className="text-xs font-bold text-slate-500 mt-2 leading-relaxed uppercase tracking-widest">atendimento ja realizado</p>
              </div>
              <button 
                onClick={() => setShowAlreadyAttendedModal(false)} 
                className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-black active:scale-95 transition-all"
              >
                Entendido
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

      {showGoodbyeModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#800000]/95 backdrop-blur-xl p-4 animate-in fade-in">
          <div className="bg-[#990000] rounded-[3rem] p-10 max-w-md w-full text-center shadow-2xl border-4 border-white/20 animate-in zoom-in-95 duration-500 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-red-900/50 via-transparent to-red-900/50 animate-pulse"></div>
            <div className="relative z-10">
              <div className="w-24 h-24 bg-white/10 rounded-full flex items-center justify-center mx-auto text-5xl mb-6 shadow-inner border-4 border-white/20">
                👋
              </div>
              <h2 className="text-2xl font-black text-white mb-2">Até logo, {user?.nome?.split(' ')[0] || 'Guerreiro(a)'}!</h2>
              <p className="text-sm font-bold text-red-100 uppercase tracking-widest">Bom descanso e obrigado pelo serviço.</p>
              <div className="mt-8 w-full bg-white/20 h-1.5 rounded-full overflow-hidden">
                <div className="h-full bg-white animate-[progress_2s_ease-in-out_forwards] w-full"></div>
              </div>
            </div>
          </div>
        </div>
      )}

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
                <div className="text-lg font-bold text-slate-800">
                  {activeTab === 'transports' ? (selectedCallForContact.transportDetails?.solicitante || selectedCallForContact.solicitante) : selectedCallForContact.solicitante}
                </div>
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
                    const nome = activeTab === 'transports' ? (selectedCallForContact.transportDetails?.solicitante || selectedCallForContact.solicitante) : selectedCallForContact.solicitante;
                    const msg = encodeURIComponent(`Olá ${nome}, aqui é do SAMU 192 - Estou entrando em contato sobre a ocorrência aberta Nº ${selectedCallForContact.numeroOcorrencia}, preciso falar com o solicitante.`);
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

      {/* Alerta de Alta Complexidade */}
      {isHighComplexityAlertOpen && currentHighComplexityCall && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#990000]/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-[#990000] rounded-[3rem] overflow-hidden max-w-lg w-full shadow-[0_0_100px_rgba(153,0,0,0.4)] border-8 border-white/20 animate-in zoom-in-95 text-center p-10 relative">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/30 animate-pulse"></div>
            <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-6 animate-bounce shadow-xl">
              <span className="text-5xl">🚨</span>
            </div>
            <h2 className="text-3xl font-black text-white uppercase tracking-tighter mb-2 animate-pulse">URGÊNCIA CRÍTICA!</h2>
            <div className="bg-white/10 p-6 rounded-2xl mb-8 border-2 border-white/20">
              <p className="text-[10px] font-black text-red-100 uppercase tracking-[0.2em] mb-1">NATUREZA DA OCORRÊNCIA</p>
              <p className="text-2xl font-black text-white uppercase">{currentHighComplexityCall.motivo}</p>
            </div>

            {!isSirenSilenced ? (
              <button
                onClick={() => {
                  if (sirenAudioRef.current) {
                    sirenAudioRef.current.pause();
                    sirenAudioRef.current.currentTime = 0;
                  }
                  setIsSirenSilenced(true);
                }}
                className="w-full bg-white text-red-600 py-6 rounded-2xl font-black text-xl uppercase tracking-widest shadow-2xl shadow-red-900/30 hover:bg-red-50 transition-all active:scale-95 animate-pulse"
              >
                🔇 SILENCIAR SIRENE
              </button>
            ) : (
              <div className="space-y-4">
                <button
                  onClick={handleFastTrackSend}
                  className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl shadow-blue-900/20 hover:bg-blue-700 transition-all active:scale-95 border-b-4 border-blue-800"
                >
                  🚀 ENVIAR FAST TRACK (RÁDIO)
                </button>
                <button
                  onClick={() => {
                    setIsHighComplexityAlertOpen(false);
                    setIsSirenSilenced(false);
                    setSelectedCall(currentHighComplexityCall);
                    setFormData(currentHighComplexityCall);
                    setAtendimentoStartTime(new Date());
                    setIsServiceSelectionModalOpen(true);
                    handleSearchAddressAPI(currentHighComplexityCall.endereco);
                  }}
                  className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl hover:bg-black transition-all active:scale-95 border-b-4 border-black"
                >
                  ATENDER AGORA 🚑
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Áudio da Sirene - Usando link estável para garantir funcionamento */}
      <audio
        ref={sirenAudioRef}
        src="https://www.myinstants.com/media/sounds/campainha-do-roda-roda.mp3"
        preload="auto"
        loop
      />
      
      {/* Modal de Teste de Áudio */}
      {isAudioTestModalOpen && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-[2rem] p-8 max-w-sm w-full text-center shadow-2xl border-4 border-slate-200 animate-in zoom-in-95 relative overflow-hidden">
             <div className="absolute inset-0 bg-gradient-to-br from-green-50 via-white to-green-50 -z-10"></div>
             
             <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto text-4xl mb-6 shadow-inner animate-bounce">
               🔊
             </div>
             
             <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight mb-2">Áudio Testado com Sucesso!</h2>
             <p className="text-sm font-bold text-slate-400 mb-8">O som da sirene está funcionando corretamente.</p>
             
             <button 
               onClick={() => {
                 if (sirenAudioRef.current) {
                   sirenAudioRef.current.pause();
                   sirenAudioRef.current.currentTime = 0;
                 }
                 setIsAudioTestModalOpen(false);
               }}
               className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-red-200 transition-all active:scale-95 flex items-center justify-center gap-2"
             >
               <span>🔇</span> Silenciar Sirene
             </button>
          </div>
        </div>
      )}

      {isFastTrackFinalizeModalOpen && fastTrackFinalizeCall && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-4xl rounded-[3rem] shadow-2xl border-4 border-emerald-500 flex flex-col max-h-[95vh] overflow-hidden">
            <div className="bg-emerald-600 p-6 text-white flex justify-between items-center">
              <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-2">
                🚀 Finalizar Fast Track
              </h2>
            </div>
            <form onSubmit={handleFastTrackFinalize} className="overflow-y-auto p-8 space-y-6">
              <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100 mb-6">
                 <p className="text-sm font-bold text-emerald-800 mb-2">Dados Preenchidos pelo Rádio/Atendente:</p>
                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <p className="text-xs font-black text-emerald-600 uppercase">Solicitante</p>
                        <p className="text-lg font-bold text-slate-800">{fastTrackFinalizeCall.solicitante}</p>
                    </div>
                    <div>
                        <p className="text-xs font-black text-emerald-600 uppercase">Endereço</p>
                        <p className="text-lg font-bold text-slate-800">{fastTrackFinalizeCall.endereco}</p>
                    </div>
                 </div>
              </div>

              <div className="space-y-4">
                  <h3 className="text-lg font-black text-slate-800 uppercase">Complementar Dados Médicos</h3>
                  <textarea
                    required
                    placeholder="Observações Médicas / Diagnóstico Inicial"
                    className="w-full p-4 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-emerald-600 min-h-[150px]"
                    value={fastTrackFinalizeCall.observacoes || ''}
                    onChange={e => setFastTrackFinalizeCall({ ...fastTrackFinalizeCall, observacoes: e.target.value.toUpperCase() })}
                  />
              </div>

              <button type="submit" className="w-full bg-emerald-600 text-white p-5 rounded-2xl font-black uppercase text-lg tracking-widest shadow-xl shadow-emerald-200 hover:bg-emerald-700 active:scale-[0.98] transition-all">
                ✅ CONFIRMAR E DISPONIBILIZAR
              </button>
            </form>
          </div>
        </div>
      )}
      {showSaveSuccessModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] p-10 max-w-sm w-full text-center shadow-2xl border-4 border-white/20 animate-in zoom-in-95 relative overflow-hidden">
             <div className="absolute top-0 left-0 w-full h-2 bg-emerald-500"></div>
             <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6 text-4xl animate-[bounce_1s_infinite]">
               💾
             </div>
             <h2 className="text-xl font-black uppercase tracking-tight text-slate-800 mb-2">Salvo com Sucesso!</h2>
             <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-8">Ocorrência registrada na base nacional.</p>
             
             <button 
               onClick={() => setShowSaveSuccessModal(false)}
               className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-200 transition-all active:scale-95"
             >
               Confirmar
             </button>
          </div>
        </div>
      )}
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
      
      {showAlreadyAttendedModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[3rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95">
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto text-3xl text-blue-500">ℹ️</div>
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight text-slate-800">Atendimento Já Realizado</h3>
                <p className="text-xs font-bold text-slate-400 mt-2">Esta ocorrência já foi enviada para o rádio e o atendimento médico já foi concluído.</p>
              </div>
              <button 
                onClick={() => setShowAlreadyAttendedModal(false)} 
                className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-black transition-all"
              >
                ENTENDIDO
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DoctorDashboard;
