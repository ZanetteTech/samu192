
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import InactivityOverlay from '../../components/InactivityOverlay';
import { ChatFloatingButton } from '../../components/ChatFloatingButton';
import { saveIncidentToSupabase } from '../../services/incidentService';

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
  status: 'Pendente' | 'Em Regulação' | 'Despachado' | 'Realizado' | 'Em Atendimento' | 'VTR NO QTH' | 'QTA';
  timestamp: string; // HH:mm
  date: string; // YYYY-MM-DD
  coords?: { lat: number; lng: number };
  medicalClassification?: any;
  tipoServico?: 'Atendimento' | 'Transporte';
  assignedUnitId?: string;
  assignedUnitType?: string;
  relatorioAtendimento?: {
    sinaisVitais?: {
      paSistolica?: string;
      paDiastolica?: string;
      fc?: string;
      fr?: string;
      spo2?: string;
      tax?: string;
      hgt?: string;
      glasgow?: string;
    };
    relatorio?: string;
  };
  transportDetails?: {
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

const AttendantDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'today' | 'history'>('today');
  const [activeUnits, setActiveUnits] = useState<any[]>([]);
  const [atendimentoStartTime, setAtendimentoStartTime] = useState<Date | null>(null);

  // Helper para formatar duração (HH:mm:ss)
  const formatDuration = (start: Date | null, end: Date) => {
    if (!start) return '00:00:00';
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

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
  
  // Estados para o chat
  const [showChatModal, setShowChatModal] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({ id: '', start: '', end: '' });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStartCallModalOpen, setIsStartCallModalOpen] = useState(false);
  const [isServiceSelectionModalOpen, setIsServiceSelectionModalOpen] = useState(false);
  const [isTransportModalOpen, setIsTransportModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isTransportDetailsModalOpen, setIsTransportDetailsModalOpen] = useState(false);
  const [showEmptyWarning, setShowEmptyWarning] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [showGoogleMapsModal, setShowGoogleMapsModal] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showGoodbyeModal, setShowGoodbyeModal] = useState(false);
  const [showNatureCategoryModal, setShowNatureCategoryModal] = useState(false);
  const [selectedNatureCategory, setSelectedNatureCategory] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());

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
  const [isSearchingPhone, setIsSearchingPhone] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [selectedCallForContact, setSelectedCallForContact] = useState<CallRecord | null>(null);
  const [phoneSearchResult, setPhoneSearchResult] = useState<CallRecord | null>(null);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [foundHistory, setFoundHistory] = useState<CallRecord[]>([]);

  // View Mode States
  const [viewMode, setViewMode] = useState<'mine' | 'all'>('mine');
  const [isViewSelectionModalOpen, setIsViewSelectionModalOpen] = useState(false);
  const [isViewPasswordModalOpen, setIsViewPasswordModalOpen] = useState(false);
  const [viewPassword, setViewPassword] = useState('');
  const [viewPasswordError, setViewPasswordError] = useState('');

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

  const [formData, setFormData] = useState<Omit<CallRecord, 'id' | 'status' | 'timestamp' | 'date'>>({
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
    equipeTipo: '',
    // These fields are omitted from the Omit type, but are part of CallRecord.
    // They are set here for initial state consistency if needed, but will be
    // overwritten by the actual CallRecord type when a new call is created.
    // For the purpose of this form, they are not directly editable.
    // The instruction implies adding them to the initial state, so I'm adding them.
    status: 'Pendente',
    timestamp: '',
    date: '',
    tipoServico: 'Atendimento'
  });

  const [isRecording, setIsRecording] = useState(false);

  const startSpeechRecognition = (field: 'observacoes') => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Seu navegador não suporta reconhecimento de voz.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.continuous = true;

    if (field === 'observacoes') {
      observacoesRef.current?.focus();
    }

    const initialText = formData[field] || '';
    
    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onerror = () => setIsRecording(false);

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
      }
    };

    recognition.start();
  };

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

  const [transportFormData, setTransportFormData] = useState({
    solicitante: '',
    origem: '',
    destino: '',
    tipoTransporte: 'Realização de Exames',
    nomePaciente: '',
    idade: '',
    comorbidades: '',
    alergias: '',
    estadoPaciente: '',
    entubado: 'Não',
    usoOxigenio: 'Não',
    litrosOxigenio: '',
    medicacoes: '',
    glasgow: '',
    temAcompanhante: 'Não',
    nomeAcompanhante: '',
    telefoneAcompanhante: '',
    tipoAmbulancia: ''
  });

  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const loadCalls = () => {
      const savedCalls = localStorage.getItem('samu_calls_db');
      if (savedCalls) {
        const parsed = JSON.parse(savedCalls);
        setCalls(prev => {
          if (JSON.stringify(prev) !== JSON.stringify(parsed)) {
            return parsed;
          }
          return prev;
        });
      }
    };

    loadCalls();

    const timer = setInterval(() => {
      setCurrentTime(new Date());
      loadCalls();
    }, 1000); // Faster polling

    // Smooth refresh on storage changes
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'samu_calls_db' || e.key === 'samu_active_units') {
        loadCalls();
        // Also reload units if they changed
        const savedUnits = localStorage.getItem('samu_active_units');
        if (savedUnits) setActiveUnits(JSON.parse(savedUnits));
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Atalho de Teclado: ESC para Nova Solicitação
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Verifica se não há nenhum modal aberto que o ESC deveria fechar primeiro
        // Mas o usuário pediu especificamente que o ESC abra a tela de nova solicitação
        resetForm();
        setIsServiceSelectionModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isModalOpen) {
      setTimeout(() => solicitanteRef.current?.focus(), 150);
    }
  }, [isModalOpen]);

  const clearField = (field: keyof typeof formData) => {
    setFormData(prev => ({ ...prev, [field]: '' }));
  };

  // Handler para Enter key navigation
  const handleEnterKey = (e: React.KeyboardEvent, nextRef: React.RefObject<any>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      nextRef.current?.focus();
    }
  };

  // Handler para mudança de Triagem de Natureza (PCR auto-fill)
  const handleMotivoChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newMotivo = e.target.value;
    setFormData({ ...formData, motivo: newMotivo });

    if (newMotivo === 'PCR') {
      const pcrText = 'PACIENTE EM PCR\n\nQUANTO TEMPO DESACORDADO: ';
      setFormData(prev => ({ ...prev, motivo: newMotivo, observacoes: pcrText }));

      // Aguarda o estado atualizar e posiciona o cursor
      setTimeout(() => {
        if (observacoesRef.current) {
          observacoesRef.current.focus();
          observacoesRef.current.setSelectionRange(pcrText.length, pcrText.length);
        }
      }, 50);
    }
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
        tipoResidencia: history.tipoResidencia,
        nomeCondominio: history.nomeCondominio || '',
        bloco: history.bloco || '',
        apartamento: history.apartamento || '',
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = selectedCall?.id || (Math.floor(Math.random() * 900) + 100).toString();
    const duration = formatDuration(atendimentoStartTime, new Date());
    
    const newCall: CallRecord = {
      ...formData,
      id,
      status: 'Em Regulação',
      date: todayStr,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      fastTrack: selectedCall?.fastTrack || false,
      fastTrackStatus: selectedCall?.fastTrackStatus || undefined,
      createdBy: selectedCall?.createdBy || user?.id,
      attendantTime: duration
    };
    
    const updated = selectedCall ? calls.map(c => c.id === id ? newCall : c) : [newCall, ...calls];
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));

    // Salvar também no Supabase
    try {
      const supabaseData = {
        solicitante: newCall.solicitante,
        telefone: newCall.telefone,
        endereco: newCall.endereco,
        quadra: newCall.quadra,
        lote: newCall.lote,
        tipo_residencia: newCall.tipoResidencia,
        nome_condominio: newCall.nomeCondominio,
        bloco: newCall.bloco,
        apartamento: newCall.apartamento,
        referencia: newCall.referencia,
        motivo: newCall.motivo,
        observacoes: newCall.observacoes,
        priority: newCall.priority,
        status: newCall.status,
        equipe_no_local: newCall.equipeNoLocal,
        equipe_tipo: newCall.equipeTipo,
        link_localizacao: newCall.linkLocalizacao,
        created_by: newCall.createdBy,
        tipo_servico: newCall.tipoServico,
        fast_track: newCall.fastTrack,
        fast_track_status: newCall.fastTrackStatus,
        attendant_time: newCall.attendantTime
      };

      const result = await saveIncidentToSupabase(supabaseData);
      if (!result.success) {
        console.error('Erro ao salvar no Supabase:', result.error);
        // Continua mesmo com erro, mantém no localStorage
      }
    } catch (error) {
      console.error('Erro inesperado ao salvar no Supabase:', error);
    }

    // Se for um chamado Fast Track, notifica o médico para finalização
    if (newCall.fastTrack) {
      localStorage.setItem('samu_fast_track_finalize_pending', JSON.stringify(newCall));
    }

    setIsModalOpen(false);
    resetForm();
  };

  const handleSaveTransport = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = (Math.floor(Math.random() * 900) + 100).toString();
    const newCall: CallRecord = {
      id,
      solicitante: transportFormData.solicitante,
      telefone: '', // Não obrigatório para transporte
      endereco: transportFormData.origem, // Usar origem como endereço principal
      referencia: '',
      linkLocalizacao: '',
      motivo: `TRANSPORTE - ${transportFormData.tipoTransporte}`,
      observacoes: `Paciente: ${transportFormData.nomePaciente}, Destino: ${transportFormData.destino}, Ambulância: ${transportFormData.tipoAmbulancia}`,
      equipeNoLocal: false,
      status: 'Em Regulação',
      date: todayStr,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      tipoServico: 'Transporte',
      createdBy: user?.id,
      transportDetails: {
        ...transportFormData,
        tipoTransporte: transportFormData.tipoTransporte as any,
        entubado: transportFormData.entubado as any,
        usoOxigenio: transportFormData.usoOxigenio as any,
        temAcompanhante: transportFormData.temAcompanhante as any
      }
    };

    const updated = [newCall, ...calls];
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));

    // Salvar também no Supabase
    try {
      const supabaseData = {
        solicitante: newCall.solicitante,
        telefone: newCall.telefone,
        endereco: newCall.endereco,
        referencia: newCall.referencia,
        motivo: newCall.motivo,
        observacoes: newCall.observacoes,
        status: newCall.status,
        equipe_no_local: newCall.equipeNoLocal,
        created_by: newCall.createdBy,
        tipo_servico: newCall.tipoServico,
        transport_details: newCall.transportDetails
      };

      const result = await saveIncidentToSupabase(supabaseData);
      if (!result.success) {
        console.error('Erro ao salvar transporte no Supabase:', result.error);
        // Continua mesmo com erro, mantém no localStorage
      }
    } catch (error) {
      console.error('Erro inesperado ao salvar transporte no Supabase:', error);
    }

    setIsTransportModalOpen(false);
    resetTransportForm();
  };

  const resetTransportForm = () => {
    setTransportFormData({
      solicitante: '',
      origem: '',
      destino: '',
      tipoTransporte: 'Realização de Exames',
      nomePaciente: '',
      idade: '',
      comorbidades: '',
      alergias: '',
      estadoPaciente: '',
      entubado: 'Não',
      usoOxigenio: 'Não',
      litrosOxigenio: '',
      medicacoes: '',
      glasgow: '',
      temAcompanhante: 'Não',
      nomeAcompanhante: '',
      telefoneAcompanhante: '',
      tipoAmbulancia: ''
    });
  };

  const resetForm = () => {
    setFormData({ solicitante: '', telefone: '', endereco: '', quadra: '', lote: '', tipoResidencia: undefined, nomeCondominio: '', bloco: '', apartamento: '', referencia: '', linkLocalizacao: '', motivo: '', observacoes: '', equipeNoLocal: false, equipeTipo: '' });
    setSelectedCall(null);
    setFastTrackDismissed(false);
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

  const [fastTrackDismissed, setFastTrackDismissed] = useState(false);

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

  const handlePhoneSearch = (phone: string) => {
    setIsSearchingPhone(true);
    setPhoneSearchResult(null);
    setFoundHistory([]);
    setHasSearched(false);

    setTimeout(() => {
      const saved = localStorage.getItem('samu_calls_db');
      const allCalls: CallRecord[] = saved ? JSON.parse(saved) : [];
      const normalizedPhone = phone.replace(/\D/g, '');
      
      // Busca exata pelo telefone
      const found = allCalls.find(c => c.telefone.replace(/\D/g, '') === normalizedPhone);
      
      if (found) {
        setPhoneSearchResult(found);
        setFoundHistory([found]);
      } else {
        setFoundHistory([]);
      }
      
      setIsSearchingPhone(false);
      setHasSearched(true);
    }, 5000);
  };

  const filteredCalls = (calls || []).filter(c => {
    // View Mode Filter
    if (viewMode === 'mine') {
      if (c.createdBy && user?.id && c.createdBy !== user.id) return false;
      if (!c.createdBy) return false;
    }

    if (activeTab === 'today') {
      const isToday = c.date === todayStr;
      if (!isToday) return false;
      if (c.status === 'Realizado') return false;

      if (todayFilter) {
        const search = todayFilter.toLowerCase();
        const matchesId = c.id.toLowerCase().includes(search);
        const matchesPhone = c.telefone.replace(/\D/g, '').includes(search) || c.telefone.includes(search);
        const matchesName = c.solicitante.toLowerCase().includes(search);
        return matchesId || matchesPhone || matchesName;
      }
      return true;
    }

    if (c.date > todayStr) return false;
    if (c.date === todayStr && c.status !== 'Realizado') return false;

    const matchesId = appliedFilters.id ? c.id.includes(appliedFilters.id) : true;
    const matchesStart = appliedFilters.start ? c.date >= appliedFilters.start : true;
    const matchesEnd = appliedFilters.end ? c.date <= appliedFilters.end : true;

    return matchesId && matchesStart && matchesEnd;
  }).sort((a, b) => {
    const complexityOrder = { 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
    const compA = getComplexity(a.motivo);
    const compB = getComplexity(b.motivo);
    if (complexityOrder[compA] !== complexityOrder[compB]) {
      return complexityOrder[compB] - complexityOrder[compA];
    }
    return b.timestamp.localeCompare(a.timestamp);
  });

  const updateStatus = (callId: string, newStatus: CallRecord['status']) => {
    const updated = calls.map(c => c.id === callId ? { ...c, status: newStatus } : c);
    setCalls(updated);
    localStorage.setItem('samu_calls_db', JSON.stringify(updated));
  };

  const handlePrintTransportSheet = (call: CallRecord) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Ficha de Transporte #${call.id}</title>
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              @page { size: A4; margin: 1cm; }
            }
          </style>
        </head>
        <body class="bg-white p-8 max-w-[210mm] mx-auto text-slate-900 font-sans">
          <!-- Header -->
          <div class="flex items-center justify-between border-b-4 border-slate-900 pb-6 mb-8">
            <div class="flex items-center gap-4">
               <img src="/Samu192.png" alt="Logo SAMU 192" class="w-24 h-24 object-contain" />
               <div>
                  <h1 class="text-3xl font-black text-slate-900 tracking-tighter">SAMU 192</h1>
                  <p class="text-sm font-bold text-slate-500 uppercase tracking-widest">Ficha de Controle de Transporte</p>
               </div>
            </div>
            <div class="text-right">
               <p class="text-sm font-bold text-slate-400 uppercase">Nº do Chamado</p>
               <p class="text-4xl font-black text-red-600">#${call.id}</p>
            </div>
          </div>

          <!-- Info Grid -->
          <div class="space-y-8">
             <!-- Solicitante e Tipo -->
             <div class="grid grid-cols-2 gap-8">
                <div class="bg-slate-50 p-4 rounded-xl border border-slate-200">
                   <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Solicitante</p>
                   <p class="text-xl font-bold text-slate-900">${call.transportDetails?.solicitante || call.solicitante}</p>
                </div>
                <div class="bg-slate-50 p-4 rounded-xl border border-slate-200">
                   <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Tipo de Serviço</p>
                   <div class="flex gap-2">
                      <span class="font-bold text-slate-900">${call.transportDetails?.tipoTransporte || 'Transporte'}</span>
                      <span class="text-slate-400">|</span>
                      <span class="font-bold text-slate-900">${call.transportDetails?.tipoAmbulancia || 'N/A'}</span>
                   </div>
                </div>
             </div>

             <!-- Origem e Destino -->
             <div class="border-2 border-slate-100 rounded-2xl p-6">
                <div class="flex items-center justify-between mb-4">
                   <h2 class="text-xs font-black text-slate-400 uppercase tracking-widest">Dados do Trajeto</h2>
                   <div class="h-0.5 flex-1 bg-slate-100 mx-4"></div>
                </div>
                <div class="grid grid-cols-2 gap-8">
                   <div>
                      <p class="text-[10px] font-black text-green-600 uppercase mb-1">Origem</p>
                      <p class="text-lg font-bold text-slate-900">${call.transportDetails?.origem}</p>
                   </div>
                   <div>
                      <p class="text-[10px] font-black text-red-600 uppercase mb-1">Destino</p>
                      <p class="text-lg font-bold text-slate-900">${call.transportDetails?.destino}</p>
                   </div>
                </div>
             </div>

             <!-- Dados do Paciente -->
             <div>
                <div class="flex items-center justify-between mb-4">
                   <h2 class="text-xs font-black text-slate-400 uppercase tracking-widest">Dados do Paciente</h2>
                   <div class="h-0.5 flex-1 bg-slate-100 mx-4"></div>
                </div>
                <div class="grid grid-cols-3 gap-4 mb-4">
                   <div class="col-span-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Nome do Paciente</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.nomePaciente || 'N/A'}</p>
                   </div>
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Idade</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.idade || 'N/A'}</p>
                   </div>
                </div>
                <div class="grid grid-cols-2 gap-4">
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Comorbidades</p>
                      <p class="text-sm font-medium text-slate-700">${call.transportDetails?.comorbidades || '-'}</p>
                   </div>
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Alergias</p>
                      <p class="text-sm font-medium text-slate-700">${call.transportDetails?.alergias || '-'}</p>
                   </div>
                </div>
             </div>

             <!-- Estado Clínico -->
             <div>
                <div class="flex items-center justify-between mb-4">
                   <h2 class="text-xs font-black text-slate-400 uppercase tracking-widest">Estado Clínico</h2>
                   <div class="h-0.5 flex-1 bg-slate-100 mx-4"></div>
                </div>
                <div class="grid grid-cols-4 gap-4 mb-4">
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Entubado?</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.entubado || 'Não'}</p>
                   </div>
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Uso de O2?</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.usoOxigenio || 'Não'} ${call.transportDetails?.usoOxigenio === 'Sim' ? `(${call.transportDetails?.litrosOxigenio}L)` : ''}</p>
                   </div>
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Glasgow</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.glasgow || '-'}</p>
                   </div>
                   <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Acompanhante?</p>
                      <p class="font-bold text-slate-900">${call.transportDetails?.temAcompanhante || 'Não'}</p>
                   </div>
                </div>
                <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
                   <p class="text-[9px] font-black text-slate-400 uppercase mb-1">Medicações em Uso</p>
                   <p class="text-sm font-medium text-slate-700">${call.transportDetails?.medicacoes || 'Nenhuma'}</p>
                </div>
             </div>

             <!-- Assinaturas -->
             <div class="pt-12 mt-12 border-t-2 border-slate-100">
                <div class="grid grid-cols-2 gap-12">
                   <div class="text-center">
                      <div class="border-b border-slate-300 mb-2 h-8"></div>
                      <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Assinatura do Responsável na Origem</p>
                   </div>
                   <div class="text-center">
                      <div class="border-b border-slate-300 mb-2 h-8"></div>
                      <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Assinatura do Responsável no Destino</p>
                   </div>
                </div>
                <div class="text-center mt-12">
                   <div class="border-b border-slate-300 mb-2 h-8 w-1/2 mx-auto"></div>
                   <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Equipe SAMU 192</p>
                </div>
             </div>
             
             <!-- Footer -->
             <div class="mt-12 text-center border-t border-slate-100 pt-6">
                <p class="text-[9px] text-slate-300 font-bold uppercase tracking-widest">Gerado em ${new Date().toLocaleString('pt-BR')} • SAMU 192 Sistema Integrado</p>
             </div>
          </div>
          <script>
            window.onload = () => {
              window.print();
            }
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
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
          <button onClick={() => { resetForm(); setIsServiceSelectionModalOpen(true); }} className="bg-red-600 text-white px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg hover:shadow-red-200 active:scale-95 flex items-center gap-2">
            <span>+</span> Nova Solicitação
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
                {calls.filter(c => c.status === 'Despachado').length}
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
                <div className="flex gap-2">
                  <input
                    type="date"
                    className="flex-1 p-3 rounded-xl border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-slate-400 text-sm"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                  />
                  <button
                    onClick={() => setAppliedFilters({ id: filterId, start: startDate, end: endDate })}
                    className="bg-slate-900 text-white px-6 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-800 transition-all flex items-center gap-2 shadow-lg shadow-slate-200"
                  >
                    <span>🔍</span> BUSCAR
                  </button>
                </div>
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
                <th className="py-5 px-6 border-r border-red-500/30">ENDEREÇO</th>
                <th className="py-5 px-6 text-center border-r border-red-500/30">NATUREZA</th>
                <th className="py-5 px-6 text-center border-r border-red-500/30">COMPLEXIDADE</th>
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
                      <span>{call.solicitante}</span>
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
                              <div className="px-3 py-1 bg-slate-900 text-white rounded-lg border border-slate-800 shadow-sm flex flex-col items-center justify-center gap-0.5 min-w-[80px] w-full">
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
                        {call.attendantTime || '00:00:00'}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex justify-end gap-2">
                      {call.status === 'Em Regulação' && (
                        /* Botão Despachar removido - Ação exclusiva do Rádio Operador */
                        <></>
                      )}

                      <button onClick={() => {
                        setSelectedCall(call);
                        if (call.tipoServico === 'Transporte') {
                          setIsTransportDetailsModalOpen(true);
                        } else {
                          setIsDetailsModalOpen(true);
                        }
                      }} className="w-8 h-8 flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors" title="Dados Ocorrência">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                      </button>
                      <button onClick={() => { setSelectedCall(call); setFormData(call); setShowGoogleMapsModal(true); }} className="w-8 h-8 flex items-center justify-center rounded-lg text-purple-600 hover:bg-purple-50 transition-colors" title="Ver no Mapa">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg>
                      </button>
                      <button onClick={() => { setSelectedCall(call); setFormData(call); setAtendimentoStartTime(new Date()); setIsModalOpen(true); handleSearchAddressAPI(call.endereco); }} className="w-8 h-8 flex items-center justify-center rounded-lg text-blue-600 hover:bg-blue-50 transition-colors" title="Editar / Reabrir">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                      </button>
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
                      <button
                        onClick={() => { resetForm(); setIsServiceSelectionModalOpen(true); }}
                        className="mt-4 bg-red-600 text-white px-8 py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-red-100 hover:bg-red-700 transition-all active:scale-95 flex items-center gap-3 border-2 border-white"
                      >
                        <span className="text-lg">+</span> Nova Solicitação
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white w-full max-w-5xl rounded-[3rem] shadow-2xl border-4 border-slate-200 flex flex-col max-h-[95vh] overflow-hidden">
            <div className="bg-[#990000] p-6 text-white flex justify-between items-center">
              <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <span className="text-xl">🚑</span> Registro de Ocorrência
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10">✕</button>
            </div>

            <form className="overflow-y-auto p-10 space-y-8" onSubmit={handleSave}>

              <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 space-y-4 shadow-sm">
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
                  <select className="w-full p-4 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold bg-white outline-none cursor-pointer" value={formData.tipoResidencia || ''} onChange={e => {
                    const newValue = e.target.value as any;
                    setFormData({ ...formData, tipoResidencia: newValue });
                    // Quando selecionar Casa, foca no campo quadra
                    if (newValue === 'Casa') {
                      setTimeout(() => quadraRef.current?.focus(), 100);
                    }
                  }}>
                    <option value="">Selecione o Tipo de Residência...</option>
                    <option value="Casa">Casa</option>
                    <option value="Apartamento">Apartamento</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>

                {formData.tipoResidencia === 'Casa' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="relative">
                      <input ref={quadraRef} placeholder="Quadra" className="w-full p-4 pr-20 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.quadra} onChange={e => setFormData({ ...formData, quadra: e.target.value.toUpperCase() })} onKeyDown={e => handleEnterKey(e, loteRef)} />
                      {formData.quadra && (
                        <button type="button" onClick={() => clearField('quadra')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input ref={loteRef} placeholder="Lote" className="w-full p-4 pr-10 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.lote} onChange={e => setFormData({ ...formData, lote: e.target.value.toUpperCase() })} onKeyDown={e => handleEnterKey(e, referenciaRef)} />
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
                    <input ref={referenciaRef} placeholder="Ponto de Referência" className="w-full p-4 pr-10 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none" value={formData.referencia} onChange={e => setFormData({ ...formData, referencia: e.target.value.toUpperCase() })} onKeyDown={e => handleEnterKey(e, motivoRef)} />
                    {formData.referencia && (
                      <button type="button" onClick={() => clearField('referencia')} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Triagem de Natureza</p>
                <div className="space-y-3">
                  <div
                    onClick={() => setShowNatureCategoryModal(true)}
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

                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Observações</p>
                <div className="relative">
                  <textarea ref={observacoesRef} placeholder="Dados adicionais da ocorrência..." className="w-full p-4 pr-20 rounded-xl border-2 border-slate-400 focus:border-red-600 focus:ring-4 focus:ring-red-100 font-bold outline-none min-h-[100px]" value={formData.observacoes} onChange={e => setFormData({ ...formData, observacoes: e.target.value.toUpperCase() })} />
                  <div className="absolute right-4 top-4 flex items-center gap-2">
                    {isRecording && (
                      <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                        <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                        Áudio Ativo
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => startSpeechRecognition('observacoes')}
                      className={`p-2 rounded-full transition-all ${isRecording ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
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
              <button type="submit" className="w-full bg-red-600 text-white p-4 rounded-xl font-black uppercase text-xs tracking-widest shadow-xl shadow-red-200 hover:bg-red-700 active:scale-[0.98] transition-all border-2 border-red-600">SALVAR REGISTRO OFICIAL 🚑</button>
            </form>
          </div>
        </div>
      )}

      {isServiceSelectionModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-md w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95 p-8 text-center">
            <h3 className="text-xl font-black uppercase tracking-tight text-slate-800 mb-6">Selecione o Tipo de Serviço</h3>
            <div className="flex flex-col gap-4">
              <button
                onClick={() => { setIsServiceSelectionModalOpen(false); setIsStartCallModalOpen(true); setTimeout(() => searchInputRef.current?.focus(), 100); }}
                className="w-full py-5 bg-red-600 text-white rounded-2xl font-black text-lg uppercase tracking-widest hover:bg-red-700 shadow-xl shadow-red-200 active:scale-95 transition-all border-b-4 border-red-800"
              >
                Atendimento
              </button>
              <button
                onClick={() => { setIsServiceSelectionModalOpen(false); setIsTransportModalOpen(true); }}
                className="w-full py-5 bg-blue-600 text-white rounded-2xl font-black text-lg uppercase tracking-widest hover:bg-blue-700 shadow-xl shadow-blue-200 active:scale-95 transition-all border-b-4 border-blue-800"
              >
                Transporte
              </button>
            </div>
            <button onClick={() => setIsServiceSelectionModalOpen(false)} className="mt-8 text-slate-400 font-bold text-xs uppercase tracking-widest hover:text-slate-600">Cancelar</button>
          </div>
        </div>
      )}

      {isTransportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-[3rem] shadow-2xl border-4 border-slate-200 flex flex-col max-h-[95vh] overflow-hidden">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
              <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <span className="text-xl">🚑</span> Solicitação de Transporte
              </h2>
              <button onClick={() => setIsTransportModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10">✕</button>
            </div>

            <form className="overflow-y-auto p-10 space-y-8" onSubmit={handleSaveTransport}>
              <div className="bg-white p-8 rounded-3xl border-2 border-slate-100 space-y-4 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4">Dados da Solicitação</p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Solicitante</label>
                    <input required className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.solicitante} onChange={e => setTransportFormData({ ...transportFormData, solicitante: e.target.value.toUpperCase() })} />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tipo de Transporte</label>
                    <select className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.tipoTransporte} onChange={e => setTransportFormData({ ...transportFormData, tipoTransporte: e.target.value })}>
                      <option value="Realização de Exames">Realização de Exames</option>
                      <option value="Internação">Internação</option>
                      <option value="Resgate">Resgate</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tipo de Ambulância</label>
                    <select className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.tipoAmbulancia} onChange={e => setTransportFormData({ ...transportFormData, tipoAmbulancia: e.target.value })}>
                      <option value="">Selecione...</option>
                      <option value="USB">USB - Suporte Básico</option>
                      <option value="USA">USA - Suporte Avançado</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Origem</label>
                    <input required className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.origem} onChange={e => setTransportFormData({ ...transportFormData, origem: e.target.value.toUpperCase() })} />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Destino</label>
                    <input required className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.destino} onChange={e => setTransportFormData({ ...transportFormData, destino: e.target.value.toUpperCase() })} />
                  </div>
                </div>

                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Dados do Paciente</p>

                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2">
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Nome do Paciente</label>
                    <input required className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.nomePaciente} onChange={e => setTransportFormData({ ...transportFormData, nomePaciente: e.target.value.toUpperCase() })} />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Idade</label>
                    <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.idade} onChange={e => setTransportFormData({ ...transportFormData, idade: e.target.value })} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Comorbidades</label>
                    <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.comorbidades} onChange={e => setTransportFormData({ ...transportFormData, comorbidades: e.target.value.toUpperCase() })} />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Alergias</label>
                    <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.alergias} onChange={e => setTransportFormData({ ...transportFormData, alergias: e.target.value.toUpperCase() })} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Estado do Paciente</label>
                    <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.estadoPaciente} onChange={e => setTransportFormData({ ...transportFormData, estadoPaciente: e.target.value.toUpperCase() })} />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Glasgow</label>
                    <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.glasgow} onChange={e => setTransportFormData({ ...transportFormData, glasgow: e.target.value })} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Entubado?</label>
                    <select className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.entubado} onChange={e => setTransportFormData({ ...transportFormData, entubado: e.target.value })}>
                      <option value="Não">Não</option>
                      <option value="Sim">Sim</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Uso de Oxigênio?</label>
                    <select className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.usoOxigenio} onChange={e => setTransportFormData({ ...transportFormData, usoOxigenio: e.target.value })}>
                      <option value="Não">Não</option>
                      <option value="Sim">Sim</option>
                    </select>
                  </div>
                  {transportFormData.usoOxigenio === 'Sim' && (
                    <div>
                      <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Quantos Litros?</label>
                      <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.litrosOxigenio} onChange={e => setTransportFormData({ ...transportFormData, litrosOxigenio: e.target.value })} />
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Medicações em Uso</label>
                  <textarea className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.medicacoes} onChange={e => setTransportFormData({ ...transportFormData, medicacoes: e.target.value.toUpperCase() })} />
                </div>

                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4 mt-6">Dados do Transporte</p>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Tem Acompanhante?</label>
                    <select className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.temAcompanhante} onChange={e => setTransportFormData({ ...transportFormData, temAcompanhante: e.target.value })}>
                      <option value="Não">Não</option>
                      <option value="Sim">Sim</option>
                    </select>
                  </div>
                </div>

                {transportFormData.temAcompanhante === 'Sim' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Nome do Acompanhante</label>
                      <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.nomeAcompanhante} onChange={e => setTransportFormData({ ...transportFormData, nomeAcompanhante: e.target.value.toUpperCase() })} />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block ml-1">Telefone Acompanhante</label>
                      <input className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold outline-none focus:border-blue-600" value={transportFormData.telefoneAcompanhante} onChange={e => setTransportFormData({ ...transportFormData, telefoneAcompanhante: e.target.value })} />
                    </div>
                  </div>
                )}

              </div>
              <button type="submit" className="w-full bg-blue-600 text-white p-4 rounded-xl font-black uppercase text-xs tracking-widest shadow-xl shadow-blue-200 hover:bg-blue-700 active:scale-[0.98] transition-all border-2 border-blue-600">SALVAR TRANSPORTE 🚑</button>
            </form>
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

                        // Auto search on 11 digits
                        if (nums.length === 11) {
                          handlePhoneSearch(val);
                        }
                      }

                      setSearchTerm(val);
                      if (!isNumeric) setHasSearched(false);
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

                {isSearchingPhone && (
                  <div className="flex flex-col items-center justify-center py-10 animate-in fade-in bg-slate-50 rounded-2xl border-2 border-slate-100 border-dashed">
                    <div className="w-16 h-16 border-4 border-slate-200 border-t-red-600 rounded-full animate-spin mb-4"></div>
                    <p className="text-sm font-black text-slate-800 uppercase tracking-widest animate-pulse">Aguarde... Buscando Cadastro</p>
                  </div>
                )}

                {!isSearchingPhone && hasSearched && foundHistory.length === 0 && (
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

                        {(selectedCall.medicalClassification.sinaisVitais) && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Sinais Vitais (Regulação)</p>
                            <p className="text-sm text-slate-600 leading-relaxed">{selectedCall.medicalClassification.sinaisVitais}</p>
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
                className="w-full bg-slate-200 hover:bg-slate-300 text-slate-700 p-4 rounded-xl font-black uppercase text-xs tracking-widest transition-all"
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
                          setFormData({ ...formData, motivo: item });
                          setShowNatureCategoryModal(false);
                          setSelectedNatureCategory(null);
                          setShowNewNatureInput(false);
                          setTimeout(() => observacoesRef.current?.focus(), 100);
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
            <div className="bg-slate-50 p-6 border-t border-slate-200 flex justify-end gap-3">
              <button onClick={() => selectedCall && handlePrintTransportSheet(selectedCall)} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 flex items-center gap-2">
                <span>🖨️</span> Imprimir Ficha
              </button>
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
      {isViewSelectionModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
            <h3 className="text-lg font-black text-slate-800 mb-4">Visualizar Ocorrências</h3>
            <div className="space-y-3">
              <button onClick={() => { setViewMode('mine'); setIsViewSelectionModalOpen(false); }} className={`w-full p-4 rounded-xl border-2 font-bold text-left transition-all ${viewMode === 'mine' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-100 hover:border-slate-300'}`}>
                👤 Seus Atendimentos
                <p className="text-xs font-normal text-slate-500 mt-1">Visualizar apenas ocorrências criadas por você</p>
              </button>
              <button onClick={() => {
                if (user?.role === UserRole.ADMIN) {
                    setViewMode('all');
                    setIsViewSelectionModalOpen(false);
                } else {
                    setIsViewSelectionModalOpen(false);
                    setIsViewPasswordModalOpen(true);
                }
              }} className={`w-full p-4 rounded-xl border-2 font-bold text-left transition-all ${viewMode === 'all' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-100 hover:border-slate-300'}`}>
                👥 Todos Atendimentos
                <p className="text-xs font-normal text-slate-500 mt-1">Visualizar ocorrências de todos os atendentes</p>
              </button>
            </div>
            <button onClick={() => setIsViewSelectionModalOpen(false)} className="mt-4 w-full py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl">Cancelar</button>
          </div>
        </div>
      )}

      {isViewPasswordModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl animate-in zoom-in-95">
            <h3 className="text-lg font-black text-slate-800 mb-2">Acesso Restrito</h3>
            <p className="text-xs text-slate-500 mb-4">Digite a senha de administrador para visualizar todos os atendimentos.</p>
            <input 
                type="password" 
                value={viewPassword}
                onChange={(e) => { setViewPassword(e.target.value); setViewPasswordError(''); }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 outline-none focus:border-emerald-500 transition-all mb-2"
                placeholder="Senha de Administrador"
            />
            {viewPasswordError && <p className="text-xs text-red-500 font-bold mb-2">{viewPasswordError}</p>}
            <div className="flex gap-2">
                <button onClick={() => { setIsViewPasswordModalOpen(false); setViewPassword(''); setViewPasswordError(''); }} className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl">Cancelar</button>
                <button onClick={() => {
                    if (viewPassword === 'admin' || viewPassword === '123456') {
                        setViewMode('all');
                        setIsViewPasswordModalOpen(false);
                        setViewPassword('');
                    } else {
                        setViewPasswordError('Senha incorreta');
                    }
                }} className="flex-1 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700">Acessar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Contato */}
      {contactModalOpen && selectedCallForContact && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl border-4 border-slate-200 overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-8 text-white relative">
              <button 
                onClick={() => setContactModalOpen(false)}
                className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all text-white"
              >
                ✕
              </button>
              <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mb-4">
                📞
              </div>
              <h2 className="text-2xl font-black uppercase tracking-tight">Contatar Solicitante</h2>
              <p className="text-blue-100 font-bold text-sm mt-1 uppercase tracking-widest">{selectedCallForContact.solicitante}</p>
            </div>

            <div className="p-8 space-y-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-6">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 text-center">Telefone Registrado</p>
                <p className="text-2xl font-black text-slate-800 text-center">{selectedCallForContact.telefone}</p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <a 
                  href={`tel:${selectedCallForContact.telefone.replace(/\D/g, '')}`}
                  className="w-full py-5 bg-slate-800 hover:bg-slate-900 text-white rounded-2xl flex items-center justify-center gap-3 transition-all font-black uppercase tracking-widest shadow-lg active:scale-95"
                >
                  <span className="text-xl">📞</span>
                  Fazer Ligação
                </a>

                <button 
                  onClick={() => {
                    const phone = selectedCallForContact.telefone.replace(/\D/g, '');
                    const message = `Ola ${selectedCallForContact.solicitante} aqui é do SAMU 192 - Estou entrando em contato sobre a ocorrência aberta N.º ${selectedCallForContact.id} preciso falar com o solicitante.`;
                    const encodedMessage = encodeURIComponent(message);
                    window.open(`https://web.whatsapp.com/send?phone=55${phone}&text=${encodedMessage}`, '_blank');
                    setContactModalOpen(false);
                  }}
                  className="w-full py-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl flex items-center justify-center gap-3 transition-all font-black uppercase tracking-widest shadow-lg active:scale-95"
                >
                  <span className="text-xl">💬</span>
                  WhatsApp Web
                </button>

                <button 
                  onClick={() => setContactModalOpen(false)}
                  className="w-full py-4 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-2xl flex items-center justify-center transition-all font-black uppercase tracking-widest mt-2"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <InactivityOverlay />
      
      {/* Chat Floating Button */}
      <ChatFloatingButton 
        onOpenChat={() => setShowChatModal(true)}
        unreadCount={unreadMessagesCount}
      />
    </div>
  );
};

export default AttendantDashboard;
