
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import InactivityOverlay from '../../components/InactivityOverlay';
import { DashboardWithChat } from '../../components/DashboardWithChat';
import { ChatFloatingButton } from '../../components/ChatFloatingButton';
import { ChatInterface } from '../../components/ChatInterface';

interface CallRecord {
  id: string;
  solicitante: string;
  telefone: string;
  endereco: string;
  referencia: string;
  linkLocalizacao: string; // Novo campo
  motivo: string;
  observacoes: string;
  equipeNoLocal: boolean;
  status: 'Pendente' | 'Em Regulação' | 'Despachado' | 'Realizado' | 'Em Atendimento' | 'QTA' | 'VTR NO QTH';
  timestamp: string;
  coords?: { lat: number; lng: number };
  date?: string;
  assignedUnitId?: string;
  assignedUnitType?: string;
  // Campos do relatório de atendimento
  relatorioAtendimento?: {
    relatorio: string;
    sinaisVitais: {
      paSistolica: string;
      paDiastolica: string;
      fc: string;
      fr: string;
      temperatura: string;
      spo2: string;
      tipoOxigenio: 'AA' | 'O2';
      litrosOxigenio: string;
      glasgow: string;
    };
    contrarregulacao: {
      texto: string;
      destino: string;
      localPaciente: string;
      nomeRecebedor: string;
      assinatura: string;
    };
  };
  createdBy?: string;
  attendantTime?: string;
  doctorTime?: string;
  radioTime?: string;
  driverTime?: string;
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
}

const DriverDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeMission, setActiveMission] = useState<CallRecord | null>(null);
  const [recentMissions, setRecentMissions] = useState<CallRecord[]>([]);

  // Refs for focus management
  const plateRef = React.useRef<HTMLInputElement>(null);
  const phone2Ref = React.useRef<HTMLInputElement>(null);
  const baseNameRef = React.useRef<HTMLInputElement>(null);

  // Unit Setup State
  const [showSetupModal, setShowSetupModal] = useState(true);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showGoodbyeModal, setShowGoodbyeModal] = useState(false);
  const [showExitWarning, setShowExitWarning] = useState(false); // Warning when trying to close setup without saving
  const [showWelcomeBackModal, setShowWelcomeBackModal] = useState(false);
  const [showMissionDetails, setShowMissionDetails] = useState(false);
  const [showNewMissionAlert, setShowNewMissionAlert] = useState(false);
  const [showCompletionConfirm, setShowCompletionConfirm] = useState(false);
  const [showUnitAvailableModal, setShowUnitAvailableModal] = useState(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [showSavingModal, setShowSavingModal] = useState(false);
  const [showSetupConfirmModal, setShowSetupConfirmModal] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [showPhoneConflictModal, setShowPhoneConflictModal] = useState(false);
  const [phoneConflictMessage, setPhoneConflictMessage] = useState('');
  const [showQTAModal, setShowQTAModal] = useState(false);
  const [qtaData, setQtaData] = useState<any>(null);
  const [reportSaved, setReportSaved] = useState(false);
  
  // Estados para o chat
  const [showChatModal, setShowChatModal] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [atendimentoStartTime, setAtendimentoStartTime] = useState<Date | null>(null);
  const [elapsedTime, setElapsedTime] = useState('00:00:00');
  const [isRecording, setIsRecording] = useState(false);
  const relatorioRef = React.useRef<HTMLTextAreaElement>(null);

  const formatDuration = (start: Date | null, end: Date) => {
    if (!start) return '00:00:00';
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };
  const lastMissionIdRef = React.useRef<string | null>(null);
  const signatureCanvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const deathSignatureCanvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isDeathDrawing, setIsDeathDrawing] = useState(false);
  const documentInputRef = React.useRef<HTMLInputElement>(null);
  const phone1InputRef = React.useRef<HTMLInputElement>(null);
  const teamMemberInputRef = React.useRef<HTMLInputElement>(null);
  const deathRelatorioRef = React.useRef<HTMLTextAreaElement>(null);
  const [showDeathDeclarationCloseConfirm, setShowDeathDeclarationCloseConfirm] = useState(false);
  const [showDeathDeclarationPreview, setShowDeathDeclarationPreview] = useState(false);
  const [showWhatsAppPhoneModal, setShowWhatsAppPhoneModal] = useState(false);

  // Helper to generate Death Declaration HTML
  const generateDeathDeclarationHTML = () => {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Declaração CONSTATAÇÃO DE ÓBITO - SAMU 192</title>
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
            
            body { 
                font-family: 'Inter', sans-serif;
                margin: 0;
                padding: 0;
                background: white;
            }

            @media print {
              @page { 
                size: A4; 
                margin: 0; 
              }
              body { 
                margin: 0;
                -webkit-print-color-adjust: exact; 
                print-color-adjust: exact; 
              }
              .page-border {
                position: fixed;
                top: 5mm;
                left: 5mm;
                right: 5mm;
                bottom: 5mm;
                border: 4px solid #0f172a;
                z-index: 50;
                pointer-events: none;
              }
              .page-footer {
                position: fixed;
                bottom: 8mm;
                left: 8mm;
                right: 8mm;
                height: 15mm;
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 0 10mm;
                background: white;
                z-index: 51;
              }
              .content-wrapper {
                padding: 20mm 15mm 30mm 15mm;
                position: relative;
                z-index: 10;
              }
            }

            /* Screen styles to simulate print view */
            @media screen {
                .page-border {
                    display: none;
                }
                .page-footer {
                    position: fixed;
                    bottom: 8mm;
                    left: 8mm;
                    right: 8mm;
                    height: 15mm;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0 10mm;
                    background: white;
                    z-index: 51;
                    border-top: 1px solid #e2e8f0;
                }
                .content-wrapper {
                    padding: 20mm 15mm 30mm 15mm;
                }
            }
          </style>
        </head>
        <body class="text-slate-900">
          
          <!-- Border on every page -->
          <div class="page-border"></div>

          <!-- Footer on every page -->
          <div class="page-footer">
             <div class="flex items-center gap-3">
                <img src="/Samu192.png" class="h-8 grayscale opacity-60" />
                <div class="flex flex-col">
                    <span class="text-[10px] font-black uppercase text-slate-900 leading-tight">SAMU 192 - Serviço de Atendimento Móvel de Urgência</span>
                    <span class="text-[8px] font-bold uppercase text-slate-500 tracking-widest">Compromisso com a Vida</span>
                </div>
             </div>
             <div class="text-right">
                <p class="text-[8px] font-bold text-slate-400 uppercase tracking-wider">Documento Oficial - Uso Interno e Externo</p>
                <p class="text-[8px] font-bold text-slate-400">Sistema SAMU 192 • Página gerada automaticamente</p>
             </div>
          </div>

          <!-- Main Content -->
          <div class="content-wrapper">
            <!-- Header -->
            <div class="flex items-center justify-between border-b-4 border-slate-900 pb-6 mb-8">
              <div class="flex items-center gap-4">
                 <img src="/Samu192.png" alt="Logo SAMU 192" class="w-24 h-24 object-contain" />
                 <div>
                    <h1 class="text-3xl font-black text-slate-900 tracking-tighter">SAMU 192</h1>
                    <p class="text-sm font-bold text-slate-500 uppercase tracking-widest">Declaração CONSTATAÇÃO DE ÓBITO / Relatório de Intervenção</p>
                 </div>
              </div>
              <div class="text-right">
                 <p class="text-sm font-bold text-slate-400 uppercase">Documento Oficial</p>
                 <p class="text-xs font-bold text-slate-800 italic">Emitido em: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}</p>
              </div>
            </div>


            <!-- Patient Data -->
            <div class="mb-6">
              <h3 class="text-sm font-black text-slate-900 uppercase tracking-widest border-b-2 border-slate-400 pb-2 mb-4">Dados do Paciente</h3>
              <div class="grid grid-cols-3 gap-4">
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Nome Completo</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.nomePaciente || 'NÃO IDENTIFICADO'}</p>
                  </div>
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Documento</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">
                          <span class="text-[10px] bg-slate-200 px-1 rounded mr-1 text-slate-600">${deathDeclarationData.tipoDocumento}</span>
                          ${deathDeclarationData.documento || 'N/A'}
                      </p>
                  </div>
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Data Nascimento</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.dataNascimento ? deathDeclarationData.dataNascimento.split('-').reverse().join('/') : 'N/A'}</p>
                  </div>
              </div>
            </div>

            <!-- Family Data -->
            <div class="mb-6">
              <h3 class="text-sm font-black text-slate-900 uppercase tracking-widest border-b-2 border-slate-400 pb-2 mb-4">Dados Familiares</h3>
              <div class="grid grid-cols-4 gap-4">
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400 col-span-2">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Nome Familiar / Responsável</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">
                          <span class="text-[10px] bg-slate-200 px-1 rounded mr-1 text-slate-600">${deathDeclarationData.grauParentesco || 'NI'}</span>
                          ${deathDeclarationData.nomeFamiliar || 'NÃO INFORMADO'}
                      </p>
                  </div>
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Telefone Contato 1</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.telefoneFamiliar1 || 'N/A'}</p>
                  </div>
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Telefone Contato 2</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.telefoneFamiliar2 || 'N/A'}</p>
                  </div>
              </div>
            </div>

            <!-- Death Data -->
            <div class="mb-6">
              <h3 class="text-sm font-black text-slate-900 uppercase tracking-widest border-b-2 border-slate-400 pb-2 mb-4">Dados do Óbito</h3>
              <div class="grid grid-cols-2 gap-4 mb-4">
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Data e Hora</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.dataObito ? deathDeclarationData.dataObito.split('-').reverse().join('/') : '--/--/----'} às ${deathDeclarationData.horaObito || '--:--'}</p>
                  </div>
                  <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                      <p class="text-[10px] font-bold text-slate-600 uppercase">Causa Provável</p>
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.causaMorte || 'A ESCLARECER'}</p>
                  </div>
              </div>
              <div class="bg-white p-4 rounded-lg border-2 border-slate-400">
                  <p class="text-[10px] font-bold text-slate-600 uppercase mb-2">Relatório Médico</p>
                  <p class="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed font-medium">${deathDeclarationData.relatorioMedico || 'Sem relatório detalhado.'}</p>
              </div>
            </div>

          <!-- Acionamentos -->
          <div class="mb-8">
            <h3 class="text-sm font-black text-slate-900 uppercase tracking-widest border-b-2 border-slate-400 pb-2 mb-4">Acionamentos e Órgãos Competentes</h3>
            
            <div class="flex items-center gap-6 flex-wrap bg-white p-4 rounded-lg border-2 border-slate-400 min-h-[80px]">
                <div class="flex gap-2 flex-wrap">
                    ${Object.entries(deathDeclarationData.acionamento).filter(([_, v]) => v).map(([k, _]) => `
                        <span class="px-3 py-1 bg-slate-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-800">
                            ${k.toUpperCase()}
                        </span>
                    `).join('') || '<span class="text-xs text-slate-400 italic font-bold">Nenhum órgão acionado</span>'}
                </div>

                ${Object.values(deathDeclarationData.acionamento).some(v => v) ? `
                    <div class="h-10 w-px bg-slate-300 mx-2 hidden sm:block"></div>
                    <div class="flex items-center gap-6 flex-wrap">
                        <div>
                            <p class="text-[10px] font-bold text-slate-600 uppercase">Responsável Equipe</p>
                            <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.equipeAcionamento.nome || 'N/A'}</p>
                        </div>
                        <div>
                            <p class="text-[10px] font-bold text-slate-600 uppercase">Número VTR</p>
                            <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.equipeAcionamento.vtr || 'N/A'}</p>
                        </div>
                    </div>
                ` : ''}
            </div>
          </div>

          <!-- Equipe de Atendimento (SAMU 192) -->
            <div class="mb-8" style="page-break-inside: avoid; break-inside: avoid;">
              <h3 class="text-sm font-black text-slate-900 uppercase tracking-widest border-b-2 border-slate-400 pb-2 mb-4">Equipe de Atendimento (SAMU 192)</h3>
              <div class="grid grid-cols-3 gap-4">
                <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                    <p class="text-[10px] font-bold text-slate-600 uppercase">Médico Regulador</p>
                    <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.medicoRegulador || 'N/A'}</p>
                </div>
                <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                    <p class="text-[10px] font-bold text-slate-600 uppercase">Socorrista Responsável</p>
                    <p class="font-bold text-slate-900 uppercase text-sm">${user?.nome || 'N/A'}</p>
                </div>
                <div class="bg-white p-2 rounded-lg border-2 border-slate-400">
                    <p class="text-[10px] font-bold text-slate-600 uppercase">Viatura de Atendimento</p>
                    <p class="font-bold text-slate-900 uppercase text-sm">${unitData?.type || ''} ${unitData?.plate || 'N/A'}</p>
                </div>
            </div>
          </div>

          <!-- Signature -->
            <div class="mt-12 flex justify-end" style="page-break-inside: avoid; break-inside: avoid;">
              <div class="text-center w-64">
                  ${deathDeclarationData.tipoAssinatura === 'desenho' && deathDeclarationData.assinaturaDesenho ? 
                      `<img src="${deathDeclarationData.assinaturaDesenho}" class="h-16 mx-auto mb-2" alt="Assinatura" />` : 
                      ''
                  }
                  <div class="border-t-2 border-slate-900 pt-2">
                      <p class="font-bold text-slate-900 uppercase text-sm">${deathDeclarationData.nomeMedico || 'MÉDICO RESPONSÁVEL'}</p>
                      <p class="text-xs font-bold text-slate-600 uppercase">CRM: ${deathDeclarationData.crm || 'N/A'}</p>
                      <p class="text-[10px] text-slate-400 mt-1 font-bold">
                          ${deathDeclarationData.tipoAssinatura === 'token' ? '(Assinado Digitalmente por Token)' : '(Assinado Eletronicamente)'}
                      </p>
                  </div>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  };

  const sendToWhatsApp = (phone: string) => {
    const message = encodeURIComponent("Segue em anexo a Declaração de Óbito.");
    const formattedPhone = phone.startsWith('55') ? phone : `55${phone}`;
    
    // Trigger print dialog for PDF saving
    const printWindow = window.open('', '_blank');
    if (printWindow) {
        printWindow.document.write(generateDeathDeclarationHTML());
        printWindow.document.close();
        
        // Show alert instructing user
        setTimeout(() => {
            alert("Por favor, salve o documento como PDF na janela de impressão e depois anexe-o na conversa do WhatsApp que será aberta.");
            printWindow.print();
            
            // Open WhatsApp
            window.open(`https://wa.me/${formattedPhone}?text=${message}`, '_blank');
        }, 500);
    }
  };

  const handleWhatsAppShare = () => {
    const phone1 = deathDeclarationData.telefoneFamiliar1?.replace(/\D/g, '');
    const phone2 = deathDeclarationData.telefoneFamiliar2?.replace(/\D/g, '');
    
    const hasPhone1 = phone1 && phone1.length >= 10;
    const hasPhone2 = phone2 && phone2.length >= 10;

    if (hasPhone1 && hasPhone2) {
        setShowWhatsAppPhoneModal(true);
    } else if (hasPhone1) {
        sendToWhatsApp(phone1);
    } else if (hasPhone2) {
        sendToWhatsApp(phone2);
    } else {
        alert('Nenhum telefone válido encontrado nos dados familiares.');
    }
  };

  // Estados para o relatório de atendimento
  const [reportData, setReportData] = useState({
    relatorio: '',
    natureza: '',
    sinaisVitais: {
      paSistolica: '',
      paDiastolica: '',
      fc: '',
      fr: '',
      temperatura: '',
      spo2: '',
      tipoOxigenio: 'AA' as 'AA' | 'O2',
      litrosOxigenio: '',
      glasgow: '',
      hgt: ''
    },
    contrarregulacao: {
      texto: '',
      destino: '',
      localPaciente: '',
      nomeRecebedor: '',
      crm: '',
      assinatura: ''
    }
  });

  const [hasDeathDeclaration, setHasDeathDeclaration] = useState(false);
  const [showDeathDeclarationModal, setShowDeathDeclarationModal] = useState(false);
  const [deathDeclarationData, setDeathDeclarationData] = useState({
    nomePaciente: '',
    tipoDocumento: 'CPF' as 'CPF' | 'RG' | 'OUTROS',
    documento: '',
    dataNascimento: '',
    nomeFamiliar: '',
    grauParentesco: '',
    telefoneFamiliar1: '',
    telefoneFamiliar2: '',
    dataObito: '',
    horaObito: '',
    causaMorte: '',
    relatorioMedico: '',
    medicoRegulador: '',
    nomeMedico: '',
    crm: '',
    assinatura: '',
    tipoAssinatura: 'token' as 'token' | 'desenho',
    assinaturaDesenho: '',
    acionamento: {
      svo: false,
      iml: false,
      policia: false,
      bombeiros: false,
      gcm: false
    },
    equipeAcionamento: {
      nome: '',
      vtr: ''
    }
  });

  const [unitData, setUnitData] = useState<MobileUnit>({
    id: '',
    base: 'SAMU 192',
    phone: '',
    phone2: '',
    type: 'USB',
    plate: '',
    team: {
      driver: user?.nome || '',
      members: [''],
    },
    status: 'DISPONÍVEL'
  });

  const [currentTime, setCurrentTime] = useState(new Date());
  const [isOnline, setIsOnline] = useState(window.navigator.onLine);
  const [expandedAddressIds, setExpandedAddressIds] = useState<Set<string>>(new Set());
  const [revealedAddressIds, setRevealedAddressIds] = useState<Set<string>>(new Set());
  const [mapClicked, setMapClicked] = useState(false);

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

  const startSpeechRecognition = (field: 'relatorio') => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Seu navegador não suporta reconhecimento de voz.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.continuous = true;

    if (field === 'relatorio') relatorioRef.current?.focus();

    const initialText = reportData[field] || '';
    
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
      
      setReportData(prev => ({ 
        ...prev, 
        [field]: (initialText + (initialText ? ' ' : '') + fullTranscript).trim()
      }));
    };

    recognition.start();
  };

  const startDeathReportSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Seu navegador não suporta reconhecimento de voz.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.continuous = true;

    deathRelatorioRef.current?.focus();

    const initialText = deathDeclarationData.relatorioMedico || '';
    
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
      
      setDeathDeclarationData(prev => ({ 
        ...prev, 
        relatorioMedico: (initialText + (initialText ? ' ' : '') + fullTranscript).trim()
      }));
    };

    recognition.start();
  };

  const toggleAddressExpand = (id: string) => {
    const newSet = new Set(expandedAddressIds);
    if (newSet.has(id)) {
      newSet.delete(id);
      // Ao fechar a expansão, também oculta o endereço por segurança
      const newRevealedSet = new Set(revealedAddressIds);
      newRevealedSet.delete(id);
      setRevealedAddressIds(newRevealedSet);
    } else {
      newSet.add(id);
    }
    setExpandedAddressIds(newSet);
  };

  const toggleAddressReveal = (id: string) => {
    const newSet = new Set(revealedAddressIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setRevealedAddressIds(newSet);
  };

  useEffect(() => {
    setMapClicked(false);
  }, [activeMission?.id]);

  useEffect(() => {
    if (showMissionDetails && activeMission?.relatorioAtendimento) {
      setReportData(prev => ({
        ...prev,
        relatorio: activeMission.relatorioAtendimento?.relatorio || '',
        sinaisVitais: {
          ...prev.sinaisVitais,
          ...(activeMission.relatorioAtendimento?.sinaisVitais || {})
        },
        contrarregulacao: {
          ...prev.contrarregulacao,
          ...(activeMission.relatorioAtendimento?.contrarregulacao || {})
        }
      }));
      setReportSaved(true);
    } else if (showMissionDetails && !activeMission?.relatorioAtendimento) {
      setReportSaved(false);
    }
  }, [showMissionDetails, activeMission?.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
      if (atendimentoStartTime) {
        setElapsedTime(formatDuration(atendimentoStartTime, new Date()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [atendimentoStartTime]);

  // Polling para notificações de QTA
  useEffect(() => {
    if (!unitData.id) return;

    const checkQTA = () => {
      try {
        const notifications = JSON.parse(localStorage.getItem('samu_qta_notifications') || '[]');
        const myQTA = notifications.find((n: any) => 
          (n.unitId === unitData.id || n.plate === unitData.plate) && !n.read
        );

        if (myQTA) {
          setQtaData(myQTA);
          setShowQTAModal(true);
          setAtendimentoStartTime(null);
          setElapsedTime('00:00:00');
          setActiveMission(null);
          handleStatusChange('DISPONÍVEL');

          // Marcar como lida
          const updated = notifications.map((n: any) => 
            n.id === myQTA.id ? { ...n, read: true } : n
          );
          localStorage.setItem('samu_qta_notifications', JSON.stringify(updated));
          
          // Tocar som de alerta (pode ser a mesma sirene ou outro som)
          playSiren();
        }
      } catch (e) {
        console.error("Erro ao verificar QTA:", e);
      }
    };

    const interval = setInterval(checkQTA, 3000);
    return () => clearInterval(interval);
  }, [unitData.id, unitData.plate]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const sirenAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    const unlockAudio = () => {
      if (sirenAudioRef.current && !hasInteracted) {
        sirenAudioRef.current.load();
        setHasInteracted(true);
      }
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, [hasInteracted]);

  const playSiren = () => {
    if (sirenAudioRef.current) {
      sirenAudioRef.current.volume = 1.0;
      sirenAudioRef.current.currentTime = 0;
      sirenAudioRef.current.play().catch(e => console.error("Erro ao tocar sirene:", e));
    }
  };

  const stopSiren = () => {
    if (sirenAudioRef.current) {
      sirenAudioRef.current.pause();
      sirenAudioRef.current.currentTime = 0;
    }
  };

  useEffect(() => {
    // Load unit session if exists
    if (user?.id) {
      let unitToLoad: MobileUnit | null = null;
      const savedSession = localStorage.getItem(`samu_unit_session_${user.id}`);

      if (savedSession) {
        unitToLoad = JSON.parse(savedSession);
      } else {
        // Try to recover from global registry
        try {
          const globalUnits = JSON.parse(localStorage.getItem('samu_active_units') || '[]');
          // Busca unidade onde o usuário atual faz parte da equipe
          const foundUnit = globalUnits.find((u: MobileUnit) => 
            u.team.driver === user.nome || 
            u.team.doctor === user.nome || 
            u.team.nurse === user.nome || 
            u.team.tech === user.nome ||
            (u.team.members && u.team.members.includes(user.nome))
          );
          
          if (foundUnit) {
            unitToLoad = { ...foundUnit };
            
            // Se a unidade estava baixada (ex: por logout), volta para DISPONÍVEL ao logar
            if (unitToLoad.status === 'BAIXADA') {
              unitToLoad.status = 'DISPONÍVEL';
              unitToLoad.reason = undefined;
            }
            
            // Restore session
            localStorage.setItem(`samu_unit_session_${user.id}`, JSON.stringify(unitToLoad));
          }
        } catch (e) {
          console.error('Error recovering unit from registry:', e);
        }
      }

      if (unitToLoad) {
        // Se a unidade estava baixada (ex: por logout), volta para DISPONÍVEL ao logar
        if (unitToLoad.status === 'BAIXADA') {
          unitToLoad.status = 'DISPONÍVEL';
          unitToLoad.reason = undefined;
        }
        
        setUnitData(unitToLoad);
        setShowSetupModal(false);
        updateGlobalUnitRegistry(unitToLoad);

        if (unitToLoad.status === 'DISPONÍVEL') {
          setShowWelcomeBackModal(true);
          
          // Notificar re-login para o Rádio Operador
          const loginNotif = {
            id: Date.now().toString(),
            unitId: unitToLoad.id,
            plate: unitToLoad.plate,
            driverName: user.nome,
            timestamp: new Date().toISOString(),
            type: 'login'
          };
          
          try {
            const loginNotifs = JSON.parse(localStorage.getItem('samu_login_notifications') || '[]');
            loginNotifs.push(loginNotif);
            localStorage.setItem('samu_login_notifications', JSON.stringify(loginNotifs));
          } catch (e) {
            console.error("Erro ao salvar notificação de login", e);
          }

          setTimeout(() => setShowWelcomeBackModal(false), 3000);
        }
      }
    }
  }, [user]);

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

  const checkMissions = React.useCallback(() => {
    if (!unitData.id) return;

    const savedCalls = localStorage.getItem('samu_calls_db');
    if (savedCalls) {
      const calls: CallRecord[] = JSON.parse(savedCalls);
      
      // Encontra a missão mais recente atribuída a esta unidade, independente do status
      const latestMission = calls.find(c => c.assignedUnitId === unitData.id);

      if (latestMission) {
          setActiveMission(latestMission);

          // Restore timer if needed for active missions
          if ((latestMission.status === 'Em Atendimento' || latestMission.status === 'VTR NO QTH')) {
            setAtendimentoStartTime(prev => {
              if (prev) return prev;
              return latestMission.attendanceStartTime ? new Date(latestMission.attendanceStartTime) : new Date();
            });
          }

          // Check for new mission alert (only for newly dispatched missions)
        if (latestMission.status === 'Despachado' && latestMission.id !== lastMissionIdRef.current) {
          setShowNewMissionAlert(true);
          lastMissionIdRef.current = latestMission.id;
          
          // Toca a sirene para qualquer nova missão
          playSiren();
        } else if (latestMission.status === 'Em Atendimento' || latestMission.status === 'VTR NO QTH') {
          lastMissionIdRef.current = latestMission.id; // Sync ID if already in progress
        }
      } else {
        setActiveMission(null);
      }

      // Recent missions (Realizado or QTA for this unit)
      const myRecent = calls.filter(c => 
        (c.status === 'Realizado' || c.status === 'QTA') && 
        c.assignedUnitId === unitData.id
      ).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.timestamp.localeCompare(a.timestamp))
      .slice(0, 5);
      setRecentMissions(myRecent);
    }

    // Sync Unit Status from Global Registry (if changed by Radio)
    const globalUnits = JSON.parse(localStorage.getItem('samu_active_units') || '[]');
    const myUnit = globalUnits.find((u: MobileUnit) => u.id === unitData.id);
    if (myUnit && myUnit.status !== unitData.status) {
      setUnitData(prev => ({ ...prev, status: myUnit.status, reason: myUnit.reason }));
    }
  }, [unitData.id, unitData.status]);

  useEffect(() => {
    // Initial check
    checkMissions();

    // Polling interval
    const interval = setInterval(checkMissions, 2000);

    return () => clearInterval(interval);
  }, [checkMissions]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'samu_calls_db' || e.key === 'samu_active_units' || e.key === 'samu_qta_notifications') {
        // As missões já são verificadas pelo polling de 2s, mas o listener dá um boost de reatividade
        // sem precisar de um refetch completo se não houver mudança real.
        // O checkMissions será chamado pelo polling de qualquer forma.
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    setIsLoggingOut(true);

    // 1. Atualizar registro global para BAIXADA IMEDIATAMENTE antes do delay
    // Isso garante que o status mude logo no início do processo de logout
    try {
      const currentId = unitData.id || unitData.plate;
      if (currentId) {
        const registry = JSON.parse(localStorage.getItem('samu_active_units') || '[]');
        const updatedRegistry = registry.map((u: MobileUnit) => {
          if (u.id === currentId || u.plate === unitData.plate) {
            return { ...u, status: 'BAIXADA', reason: 'Socorrista deslogou' };
          }
          return u;
        });
        localStorage.setItem('samu_active_units', JSON.stringify(updatedRegistry));
      }
    } catch (e) {
      console.error("Erro ao baixar viatura no logout inicial", e);
    }

    // Simula salvamento de dados (2 segundos de delay visual)
    setTimeout(() => {
      if (user?.id) {
        const currentId = unitData.id || unitData.plate;
        
        // 2. Notificar logout para o Rádio Operador
        const notification = {
          id: Date.now().toString(),
          unitId: currentId,
          plate: unitData.plate,
          driverName: user.nome,
          phone: unitData.phone,
          timestamp: new Date().toISOString(),
          status: 'pending'
        };
        
        try {
          const notifications = JSON.parse(localStorage.getItem('samu_logout_notifications') || '[]');
          // Evitar notificações duplicadas para a mesma unidade se já houver uma pendente
          const hasPending = notifications.some((n: any) => n.unitId === currentId && n.status === 'pending');
          if (!hasPending) {
            notifications.push(notification);
            localStorage.setItem('samu_logout_notifications', JSON.stringify(notifications));
          }
        } catch (e) {
          console.error("Erro ao salvar notificação de logout", e);
        }

        localStorage.removeItem(`samu_unit_session_${user.id}`);
      }

      setIsLoggingOut(false);
      setShowGoodbyeModal(true);

      // Finaliza logout após mensagem de despedida
      setTimeout(() => {
        logout();
      }, 2000);
    }, 2000);
  };

  const updateGlobalUnitRegistry = (unit: MobileUnit) => {
    try {
      const registry = JSON.parse(localStorage.getItem('samu_active_units') || '[]');
      // Filtrar por motorista para evitar duplicatas quando a placa muda
      const filtered = registry.filter((u: MobileUnit) => u.team.driver !== unit.team.driver);
      filtered.push(unit);
      localStorage.setItem('samu_active_units', JSON.stringify(filtered));
    } catch (e) {
      localStorage.setItem('samu_active_units', '[]');
    }
  };

  const formatPhone = (value: string) => {
    value = value.replace(/\D/g, '');
    if (value.length > 11) value = value.slice(0, 11);

    if (value.length > 7) {
      value = `(${value.slice(0, 2)}) ${value.slice(2, 7)}-${value.slice(7)}`;
    } else if (value.length > 2) {
      value = `(${value.slice(0, 2)}) ${value.slice(2)}`;
    } else if (value.length > 0) {
      value = `(${value}`;
    }
    return value;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>, field: 'phone' | 'phone2') => {
    const formatted = formatPhone(e.target.value);
    setUnitData({ ...unitData, [field]: formatted });
    
    // Verificar duplicação em tempo real após formatação completa
    setTimeout(() => {
      const normalizedPhone1 = formatted.replace(/\D/g, '');
      const otherField = field === 'phone' ? 'phone2' : 'phone';
      const otherPhone = unitData[otherField]?.replace(/\D/g, '') || '';
      
      // Verificar se ambos os telefones estão preenchidos e são iguais
      if (normalizedPhone1.length >= 10 && otherPhone.length >= 10 && normalizedPhone1 === otherPhone) {
        const message = 'Telefone principal e secundário não podem ser iguais.';
        setPhoneConflictMessage(message);
        setShowPhoneConflictModal(true);
        
        // Limpar o campo que acabou de ser digitado
        setUnitData({ ...unitData, [field]: '' });
        
        // Focar no campo que foi limpo
        setTimeout(() => {
          const input = document.querySelector(`input[placeholder*="${field === 'phone' ? 'Principal' : 'Secundário'}"]`) as HTMLInputElement;
          input?.focus();
        }, 100);
      }
    }, 100);
  };

  const handleUnitSaveAttempt = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Verificar se o telefone secundário está preenchido
    if (!unitData.phone2 || unitData.phone2.trim() === '') {
      const message = 'Telefone secundário é obrigatório para cadastro.';
      setPhoneConflictMessage(message);
      setShowPhoneConflictModal(true);
      
      // Focar no campo de telefone secundário
      setTimeout(() => {
        phone2Ref.current?.focus();
      }, 100);
      return;
    }
    
    // Verificar se os telefones já estão cadastrados em outras unidades
    const normalizedPhone1 = unitData.phone.replace(/\D/g, '');
    const normalizedPhone2 = unitData.phone2?.replace(/\D/g, '') || '';
    
    try {
      const activeUnits = JSON.parse(localStorage.getItem('samu_active_units') || '[]');
      
      // Verificar telefone principal
      const phone1Conflict = activeUnits.find((unit: MobileUnit) => 
        unit.phone.replace(/\D/g, '') === normalizedPhone1 && 
        unit.team.driver !== unitData.team.driver
      );
      
      // Verificar telefone secundário
      const phone2Conflict = activeUnits.find((unit: MobileUnit) => 
        unit.phone2 && unit.phone2.replace(/\D/g, '') === normalizedPhone2 && 
        unit.team.driver !== unitData.team.driver
      );
      
      if (phone1Conflict) {
        const message = `Telefone principal ${unitData.phone} já está cadastrado pela equipe: ${phone1Conflict.team.driver} (${phone1Conflict.type} ${phone1Conflict.plate})`;
        setPhoneConflictMessage(message);
        setShowPhoneConflictModal(true);
        
        // Limpar campo de telefone principal e focar nele
        setUnitData({ ...unitData, phone: '' });
        setTimeout(() => {
          const phoneInput = document.querySelector('input[placeholder*="Principal"]') as HTMLInputElement;
          phoneInput?.focus();
        }, 100);
        return;
      }
      
      if (phone2Conflict && normalizedPhone2) {
        const message = `Telefone secundário ${unitData.phone2} já está cadastrado pela equipe: ${phone2Conflict.team.driver} (${phone2Conflict.type} ${phone2Conflict.plate})`;
        setPhoneConflictMessage(message);
        setShowPhoneConflictModal(true);
        
        // Limpar campo de telefone secundário e focar nele
        setUnitData({ ...unitData, phone2: '' });
        setTimeout(() => {
          const phone2Input = document.querySelector('input[placeholder*="Secundário"]') as HTMLInputElement;
          phone2Input?.focus();
        }, 100);
        return;
      }
      
      // Verificar se telefone secundário é igual ao principal
      if (normalizedPhone2 && normalizedPhone1 === normalizedPhone2) {
        const message = 'Telefone principal e secundário não podem ser iguais.';
        setPhoneConflictMessage(message);
        setShowPhoneConflictModal(true);
        
        // Limpar campo de telefone secundário e focar nele
        setUnitData({ ...unitData, phone2: '' });
        setTimeout(() => {
          const phone2Input = document.querySelector('input[placeholder*="Secundário"]') as HTMLInputElement;
          phone2Input?.focus();
        }, 100);
        return;
      }
      
      setShowSetupConfirmModal(true);
    } catch (error) {
      console.error('Erro ao verificar telefones:', error);
      setShowSetupConfirmModal(true);
    }
  };

  const handleUnitSaveFinal = () => {
    if (!user?.id) return;

    const finalUnitData = { ...unitData, id: unitData.plate || 'VTR-XXX' };
    setUnitData(finalUnitData);
    setShowSetupConfirmModal(false);
    setShowSetupModal(false);

    // Persist
    localStorage.setItem(`samu_unit_session_${user.id}`, JSON.stringify(finalUnitData));
    updateGlobalUnitRegistry(finalUnitData);

    // Notificar login para o Rádio Operador
    const loginNotif = {
      id: Date.now().toString(),
      unitId: finalUnitData.id,
      plate: finalUnitData.plate,
      driverName: user.nome,
      timestamp: new Date().toISOString(),
      type: 'login'
    };
    
    try {
      const loginNotifs = JSON.parse(localStorage.getItem('samu_login_notifications') || '[]');
      loginNotifs.push(loginNotif);
      localStorage.setItem('samu_login_notifications', JSON.stringify(loginNotifs));
    } catch (e) {
      console.error("Erro ao salvar notificação de login", e);
    }
  };

  const handleCloseSetupAttempt = () => {
    // Check if critical fields are filled
    if (unitData.plate && unitData.phone && (unitData.base !== 'BASE DECENTRALIZADA' || unitData.baseName)) {
      // Se os dados estiverem preenchidos, tenta salvar ao invés de apenas fechar
      handleUnitSaveAttempt({ preventDefault: () => {} } as React.FormEvent);
    } else {
      // Se faltar dados, mostra o aviso que não pode sair
      setShowExitWarning(true);
    }
  };

  const handleStatusChange = (newStatus: MobileUnit['status']) => {
    if (!user?.id) return;
    const updated = { ...unitData, status: newStatus };
    setUnitData(updated);
    localStorage.setItem(`samu_unit_session_${user.id}`, JSON.stringify(updated));
    updateGlobalUnitRegistry(updated);
  };

  const [showMapSelection, setShowMapSelection] = useState(false);

  const openExternalMap = (type: 'google' | 'waze') => {
    if (!activeMission) return;
    
    // Tenta pegar o endereço, priorizando o link de localização se houver
    const address = activeMission.endereco;
    const encodedAddress = encodeURIComponent(address);
    
    let url = '';
    if (type === 'google') {
      url = `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`;
    } else {
      url = `https://waze.com/ul?q=${encodedAddress}&navigate=yes`;
    }
    
    window.open(url, '_blank');
    setShowMapSelection(false);
    setMapClicked(true);
  };

  const handleAcceptCall = () => {
    if (!activeMission) return;
    stopSiren();
    setAtendimentoStartTime(new Date());
    const calls = JSON.parse(localStorage.getItem('samu_calls_db') || '[]');
    const updatedCalls = calls.map((c: CallRecord) =>
      c.id === activeMission.id ? { ...c, status: 'Em Atendimento' } : c
    );
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    setActiveMission({ ...activeMission, status: 'Em Atendimento' });

    // Garantir que a viatura fique ocupada
    handleStatusChange('OCUPADA');

    // Fechar dados e abrir modal de ações
    setShowMissionDetails(false);
    setShowActionModal(true);
  };

  const handleArrival = () => {
    if (!activeMission) return;
    const calls = JSON.parse(localStorage.getItem('samu_calls_db') || '[]');
    const updatedCalls = calls.map((c: CallRecord) =>
      c.id === activeMission.id ? { ...c, status: 'VTR NO QTH' } : c
    );
    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    setActiveMission({ ...activeMission, status: 'VTR NO QTH' });
    setShowActionModal(false);
  };

  const handleSaveReport = () => {
    if (!activeMission) return;

    const calls = JSON.parse(localStorage.getItem('samu_calls_db') || '[]');
    const updatedCalls = calls.map((c: CallRecord) => {
      if (c.id === activeMission.id) {
        return {
          ...c,
          relatorioAtendimento: reportData
        };
      }
      return c;
    });

    localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
    setActiveMission({ ...activeMission, relatorioAtendimento: reportData });
    setReportSaved(true);
  };

  // Funções de assinatura
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    setIsDrawing(true);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.nativeEvent.offsetX;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.nativeEvent.offsetY;

    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;

    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.nativeEvent.offsetX;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.nativeEvent.offsetY;

    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e293b';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;

    const signatureData = canvas.toDataURL();
    setReportData({
      ...reportData,
      contrarregulacao: {
        ...reportData.contrarregulacao,
        assinatura: signatureData
      }
    });
    setShowSignatureModal(false);
  };

  // Funções de assinatura para Declaração de Óbito
  const startDeathDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = deathSignatureCanvasRef.current;
    if (!canvas) return;

    setIsDeathDrawing(true);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.nativeEvent.offsetX;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.nativeEvent.offsetY;

    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const drawDeath = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDeathDrawing) return;

    const canvas = deathSignatureCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.nativeEvent.offsetX;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.nativeEvent.offsetY;

    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000000';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDeathDrawing = () => {
    setIsDeathDrawing(false);
    const canvas = deathSignatureCanvasRef.current;
    if (canvas) {
        setDeathDeclarationData(prev => ({ ...prev, assinaturaDesenho: canvas.toDataURL() }));
    }
  };

  const clearDeathSignature = () => {
    const canvas = deathSignatureCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDeathDeclarationData(prev => ({ ...prev, assinaturaDesenho: '' }));
  };

  const handleCompleteMission = () => {
    if (!activeMission) return;

    const duration = formatDuration(atendimentoStartTime, new Date());

    // Fechar modal de confirmação e mostrar modal de salvando
    setShowCompletionConfirm(false);
    setShowSavingModal(true);

    // Simular salvamento por 10 segundos
    setTimeout(() => {
      const calls = JSON.parse(localStorage.getItem('samu_calls_db') || '[]');
      const updatedCalls = calls.map((c: CallRecord) => {
        if (c.id === activeMission.id) {
          return {
            ...c,
            status: 'Realizado',
            relatorioAtendimento: reportData,
            driverTime: duration
          };
        }
        return c;
      });

      localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));

      // Liberar viatura
      handleStatusChange('DISPONÍVEL');
      setAtendimentoStartTime(null);
      setElapsedTime('00:00:00');

      // Fechar modal de salvando e mostrar modal final
      setShowSavingModal(false);
      setShowMissionDetails(false);
      setShowUnitAvailableModal(true);

      // Resetar relatório
      setReportData({
        relatorio: '',
        sinaisVitais: {
          paSistolica: '',
          paDiastolica: '',
          fc: '',
          fr: '',
          temperatura: '',
          spo2: '',
          tipoOxigenio: 'AA',
          litrosOxigenio: '',
          glasgow: ''
        },
        contrarregulacao: {
          texto: '',
          destino: '',
          localPaciente: '',
          nomeRecebedor: '',
          assinatura: ''
        }
      });

      setActiveMission(null);
      setReportSaved(false);

      // Fechar modal após 3 segundos
      setTimeout(() => {
        setShowUnitAvailableModal(false);
      }, 3000);
    }, 10000); // 10 segundos
  };

  const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const inputs = document.querySelectorAll('input:not([type="hidden"]), select, textarea');
      const index = Array.from(inputs).indexOf(e.currentTarget as any);
      if (index > -1 && index < inputs.length - 1) {
        (inputs[index + 1] as HTMLElement).focus();
      }
    }
  };

  const isDeathDeclarationValid = () => {
    const {
      nomePaciente,
      documento,
      dataNascimento,
      dataObito,
      horaObito,
      causaMorte,
      relatorioMedico,
      nomeMedico,
      crm,
      tipoAssinatura,
      assinatura,
      assinaturaDesenho
    } = deathDeclarationData;

    const requiredFields = [
      nomePaciente,
      documento,
      dataNascimento,
      dataObito,
      horaObito,
      causaMorte,
      relatorioMedico,
      nomeMedico,
      crm
    ];

    const isBasicFieldsValid = requiredFields.every(field => field && field.trim() !== '');
    
    const isSignatureValid = tipoAssinatura === 'token' 
      ? assinatura && assinatura.trim() !== '' 
      : assinaturaDesenho && assinaturaDesenho.trim() !== '';

    return isBasicFieldsValid && isSignatureValid;
  };

  return (
    <DashboardWithChat>
      <div className="h-screen overflow-y-auto overflow-x-hidden bg-slate-300 flex flex-col font-sans [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">

      {/* Offline Status Modal */}
      {!isOnline && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-red-900/95 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-red-600 w-full max-w-sm rounded-[2.5rem] shadow-2xl p-8 text-center border-8 border-white/20 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/30 animate-pulse"></div>
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-lg animate-bounce">🌐</div>
            <h3 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter">Sem Conexão!</h3>
            <p className="text-red-100 font-bold text-sm mb-8 uppercase tracking-widest leading-relaxed">
              Você não está conectado à internet. Verifique sua conexão para continuar recebendo ocorrências.
            </p>
            <div className="flex items-center justify-center gap-2 text-white font-black text-[10px] uppercase tracking-widest animate-pulse">
              <span className="w-2 h-2 bg-white rounded-full"></span>
              Tentando Reconectar...
            </div>
          </div>
        </div>
      )}

      {/* Modal de Declaração de Óbito */}
      {showDeathDeclarationModal && (
        <div className="fixed inset-0 z-[300] bg-slate-900/95 backdrop-blur-xl overflow-y-auto">
          <div className="bg-white min-h-screen w-full p-4 md:p-6 lg:p-10 border-4 border-slate-200">
             <div className="flex justify-between items-center mb-8 border-b border-slate-100 pb-4">
                <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter flex items-center gap-3">
                    <span className="text-3xl">✞</span>
                    Declaração CONSTATAÇÃO DE ÓBITO
                </h3>
                <button 
                    onClick={() => setShowDeathDeclarationCloseConfirm(true)}
                    className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center font-bold text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
                >
                    ✕
                </button>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="space-y-6">
                    {/* Dados do Paciente */}
                    <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Dados do Paciente</h4>
                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Nome Completo</label>
                                <input 
                                    type="text" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                    value={deathDeclarationData.nomePaciente}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, nomePaciente: e.target.value.toUpperCase()})}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Documento</label>
                                <div className="flex gap-2">
                                    <select
                                        className="w-24 p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none bg-white text-xs"
                                        value={deathDeclarationData.tipoDocumento}
                                        onChange={(e) => {
                                            setDeathDeclarationData({...deathDeclarationData, tipoDocumento: e.target.value as any, documento: ''});
                                            setTimeout(() => documentInputRef.current?.focus(), 100);
                                        }}
                                    >
                                        <option value="CPF">CPF</option>
                                        <option value="RG">RG</option>
                                        <option value="OUTROS">OUTROS</option>
                                    </select>
                                    <input 
                                        ref={documentInputRef}
                                        type="text" 
                                        className="flex-1 p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                        value={deathDeclarationData.documento}
                                        onChange={(e) => {
                                            let value = e.target.value;
                                            if (deathDeclarationData.tipoDocumento === 'CPF') {
                                                value = value.replace(/\D/g, '')
                                                    .replace(/(\d{3})(\d)/, '$1.$2')
                                                    .replace(/(\d{3})(\d)/, '$1.$2')
                                                    .replace(/(\d{3})(\d{1,2})/, '$1-$2')
                                                    .replace(/(-\d{2})\d+?$/, '$1');
                                            }
                                            setDeathDeclarationData({...deathDeclarationData, documento: value});
                                        }}
                                        maxLength={deathDeclarationData.tipoDocumento === 'CPF' ? 14 : undefined}
                                        placeholder={deathDeclarationData.tipoDocumento === 'CPF' ? '000.000.000-00' : ''}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Data Nascimento</label>
                                <input 
                                    type="date" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                    value={deathDeclarationData.dataNascimento}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, dataNascimento: e.target.value})}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Dados Familiares */}
                    <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Dados Familiares</h4>
                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Nome Familiar</label>
                                <input 
                                    type="text" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                    value={deathDeclarationData.nomeFamiliar}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, nomeFamiliar: e.target.value.toUpperCase()})}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Grau Parentesco</label>
                                <select 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none bg-white uppercase text-xs"
                                    value={deathDeclarationData.grauParentesco}
                                    onChange={(e) => {
                                        setDeathDeclarationData({...deathDeclarationData, grauParentesco: e.target.value});
                                        if (e.target.value) {
                                            setTimeout(() => phone1InputRef.current?.focus(), 100);
                                        }
                                    }}
                                >
                                    <option value="">SELECIONE</option>
                                    <option value="AVÔ">AVÔ</option>
                                    <option value="AVÓ">AVÓ</option>
                                    <option value="BISAVÔ">BISAVÔ</option>
                                    <option value="BISAVÓ">BISAVÓ</option>
                                    <option value="BISNETA">BISNETA</option>
                                    <option value="BISNETO">BISNETO</option>
                                    <option value="COMPANHEIRO(A)">COMPANHEIRO(A)</option>
                                    <option value="CONHECIDO">CONHECIDO</option>
                                    <option value="CÔNJUGE">CÔNJUGE</option>
                                    <option value="CUNHADA">CUNHADA</option>
                                    <option value="CUNHADO">CUNHADO</option>
                                    <option value="ENTEADA">ENTEADA</option>
                                    <option value="ENTEADO">ENTEADO</option>
                                    <option value="FILHA">FILHA</option>
                                    <option value="FILHO">FILHO</option>
                                    <option value="GENRO">GENRO</option>
                                    <option value="IRMÃ">IRMÃ</option>
                                    <option value="IRMÃO">IRMÃO</option>
                                    <option value="MADRASTA">MADRASTA</option>
                                    <option value="MÃE">MÃE</option>
                                    <option value="NETA">NETA</option>
                                    <option value="NETO">NETO</option>
                                    <option value="NORA">NORA</option>
                                    <option value="PADRASTO">PADRASTO</option>
                                    <option value="PAI">PAI</option>
                                    <option value="PRIMA">PRIMA</option>
                                    <option value="PRIMO">PRIMO</option>
                                    <option value="SOBRINHA">SOBRINHA</option>
                                    <option value="SOBRINHO">SOBRINHO</option>
                                    <option value="SOGRA">SOGRA</option>
                                    <option value="SOGRO">SOGRO</option>
                                    <option value="TIA">TIA</option>
                                    <option value="TIO">TIO</option>
                                    <option value="VIZINHO(A)">VIZINHO(A)</option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Telefone 1</label>
                                    <input 
                                        ref={phone1InputRef}
                                        type="text" 
                                        className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                        placeholder="(00) 00000-0000"
                                        value={deathDeclarationData.telefoneFamiliar1}
                                        onChange={(e) => {
                                            let value = e.target.value.replace(/\D/g, '');
                                            if (value.length > 11) value = value.slice(0, 11);
                                            value = value.replace(/^(\d{2})(\d)/g, '($1) $2');
                                            value = value.replace(/(\d)(\d{4})$/, '$1-$2');
                                            setDeathDeclarationData({...deathDeclarationData, telefoneFamiliar1: value});
                                        }}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Telefone 2</label>
                                    <input 
                                        type="text" 
                                        className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                        placeholder="(00) 00000-0000"
                                        value={deathDeclarationData.telefoneFamiliar2}
                                        onChange={(e) => {
                                            let value = e.target.value.replace(/\D/g, '');
                                            if (value.length > 11) value = value.slice(0, 11);
                                            value = value.replace(/^(\d{2})(\d)/g, '($1) $2');
                                            value = value.replace(/(\d)(\d{4})$/, '$1-$2');
                                            setDeathDeclarationData({...deathDeclarationData, telefoneFamiliar2: value});
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Dados do Óbito */}
                <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 h-fit">
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Dados do Óbito</h4>
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Data do Óbito</label>
                                <input 
                                    type="date" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                    value={deathDeclarationData.dataObito}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, dataObito: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Hora do Óbito</label>
                                <input 
                                    type="time" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                    value={deathDeclarationData.horaObito}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, horaObito: e.target.value})}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Provável Causa da Morte</label>
                            <input 
                                type="text" 
                                className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                                value={deathDeclarationData.causaMorte}
                                onChange={(e) => setDeathDeclarationData({...deathDeclarationData, causaMorte: e.target.value.toUpperCase()})}
                            />
                        </div>
                    </div>
                </div>
             </div>

             {/* Relatório Médico */}
             <div className="mb-8">
                <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Relatório Médico Detalhado</label>
                <div className="relative">
                    <textarea 
                        ref={deathRelatorioRef}
                        className="w-full p-4 pr-12 rounded-2xl border-2 border-slate-300 focus:border-slate-500 font-medium outline-none min-h-[150px] resize-none"
                        placeholder="Descreva as circunstâncias, exames realizados (se houver) e constatação do óbito..."
                        value={deathDeclarationData.relatorioMedico}
                        onChange={(e) => setDeathDeclarationData({...deathDeclarationData, relatorioMedico: e.target.value.toUpperCase()})}
                    ></textarea>
                    <div className="absolute right-4 top-4 flex items-center gap-2">
                        {isRecording && (
                          <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                            <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                            Áudio Ativo
                          </span>
                        )}
                        <button
                            onClick={startDeathReportSpeechRecognition}
                            className={`p-2 rounded-full transition-all ${isRecording ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                            title="Ditado por voz"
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

             {/* Acionamento */}
             <div className="bg-red-50 p-6 rounded-3xl border border-red-100 mb-8">
                <h4 className="text-xs font-black text-red-700 uppercase tracking-widest mb-4">Acionamento de Órgãos Competentes</h4>
                <div className="flex flex-wrap gap-4 mb-4">
                    {['SVO', 'IML', 'POLICIA', 'BOMBEIROS', 'GCM'].map((org) => (
                        <label key={org} className="flex items-center gap-2 cursor-pointer bg-white px-4 py-2 rounded-xl border border-red-100 hover:border-red-300 transition-all">
                            <input 
                                type="checkbox" 
                                className="rounded text-red-600 focus:ring-red-500 font-bold"
                                checked={(deathDeclarationData.acionamento as any)[org.toLowerCase()]}
                                onChange={(e) => {
                                    setDeathDeclarationData({
                                        ...deathDeclarationData, 
                                        acionamento: {
                                            ...deathDeclarationData.acionamento, 
                                            [org.toLowerCase()]: e.target.checked
                                        }
                                    });
                                    if (e.target.checked) {
                                        setTimeout(() => teamMemberInputRef.current?.focus(), 100);
                                    }
                                }}
                            />
                            <span className="text-xs font-black text-slate-700">{org}</span>
                        </label>
                    ))}
                </div>
                
                {Object.values(deathDeclarationData.acionamento).some(v => v) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
                        <div>
                            <label className="text-[10px] font-black text-red-700 uppercase mb-1 block">Nome do Integrante (Equipe Acionada)</label>
                            <input 
                                ref={teamMemberInputRef}
                                type="text" 
                                className="w-full p-3 rounded-xl border border-red-200 focus:border-red-400 font-bold outline-none bg-white"
                                value={deathDeclarationData.equipeAcionamento.nome}
                                onChange={(e) => setDeathDeclarationData({
                                    ...deathDeclarationData, 
                                    equipeAcionamento: {
                                        ...deathDeclarationData.equipeAcionamento, 
                                        nome: e.target.value.toUpperCase()
                                    }
                                })}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-black text-red-700 uppercase mb-1 block">Número da VTR / Protocolo</label>
                            <input 
                                type="text" 
                                className="w-full p-3 rounded-xl border border-red-200 focus:border-red-400 font-bold outline-none bg-white"
                                value={deathDeclarationData.equipeAcionamento.vtr}
                                onChange={(e) => setDeathDeclarationData({
                                    ...deathDeclarationData, 
                                    equipeAcionamento: {
                                        ...deathDeclarationData.equipeAcionamento, 
                                        vtr: e.target.value.toUpperCase()
                                    }
                                })}
                            />
                        </div>
                    </div>
                )}
             </div>

             {/* Assinatura Médica */}
             <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 mb-8">
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Responsável Médico</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-3">
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Médico Regulador</label>
                        <input 
                            type="text" 
                            className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                            value={deathDeclarationData.medicoRegulador}
                            onChange={(e) => setDeathDeclarationData({...deathDeclarationData, medicoRegulador: e.target.value.toUpperCase()})}
                        />
                    </div>
                    <div className="md:col-span-2">
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Nome do Médico(a)</label>
                        <input 
                            type="text" 
                            className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                            value={deathDeclarationData.nomeMedico}
                            onChange={(e) => setDeathDeclarationData({...deathDeclarationData, nomeMedico: e.target.value.toUpperCase()})}
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">CRM</label>
                        <input 
                            type="text" 
                            className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none"
                            value={deathDeclarationData.crm}
                            onChange={(e) => setDeathDeclarationData({...deathDeclarationData, crm: e.target.value.toUpperCase()})}
                        />
                    </div>
                    <div className="md:col-span-3">
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Tipo de Assinatura</label>
                        <div className="flex gap-4 mb-4">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input 
                                    type="radio" 
                                    name="tipoAssinatura"
                                    className="text-slate-900 focus:ring-slate-900"
                                    checked={deathDeclarationData.tipoAssinatura === 'token'}
                                    onChange={() => setDeathDeclarationData({...deathDeclarationData, tipoAssinatura: 'token'})}
                                />
                                <span className="text-xs font-bold text-slate-700 uppercase">Token Digital</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input 
                                    type="radio" 
                                    name="tipoAssinatura"
                                    className="text-slate-900 focus:ring-slate-900"
                                    checked={deathDeclarationData.tipoAssinatura === 'desenho'}
                                    onChange={() => setDeathDeclarationData({...deathDeclarationData, tipoAssinatura: 'desenho'})}
                                />
                                <span className="text-xs font-bold text-slate-700 uppercase">Assinatura na Tela</span>
                            </label>
                        </div>

                        {deathDeclarationData.tipoAssinatura === 'token' ? (
                            <div>
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Senha / Token</label>
                                <input 
                                    type="password" 
                                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-slate-500 font-bold outline-none bg-slate-100 tracking-widest"
                                    placeholder="••••••••"
                                    value={deathDeclarationData.assinatura}
                                    onChange={(e) => setDeathDeclarationData({...deathDeclarationData, assinatura: e.target.value})}
                                />
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-700 uppercase mb-1 block">Desenhe sua assinatura</label>
                                <div className="relative border-2 border-slate-300 rounded-xl overflow-hidden bg-white">
                                    <canvas
                                        ref={deathSignatureCanvasRef}
                                        width={600}
                                        height={200}
                                        className="w-full h-[200px] cursor-crosshair touch-none"
                                        onMouseDown={startDeathDrawing}
                                        onMouseMove={drawDeath}
                                        onMouseUp={stopDeathDrawing}
                                        onMouseLeave={stopDeathDrawing}
                                        onTouchStart={startDeathDrawing}
                                        onTouchMove={drawDeath}
                                        onTouchEnd={stopDeathDrawing}
                                    />
                                    <div className="absolute top-2 right-2">
                                        <button 
                                            onClick={clearDeathSignature}
                                            className="bg-slate-100 hover:bg-slate-200 text-slate-600 p-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors"
                                        >
                                            Limpar
                                        </button>
                                    </div>
                                    {!deathDeclarationData.assinaturaDesenho && !isDeathDrawing && (
                                         <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <span className="text-slate-300 text-xs font-bold uppercase tracking-widest">Assine aqui</span>
                                         </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
             </div>

             <div className="flex gap-4">
                <button 
                    disabled={!isDeathDeclarationValid()}
                    onClick={() => {
                        if (isDeathDeclarationValid()) {
                            setShowDeathDeclarationPreview(true);
                        }
                    }}
                    className={`flex-1 py-4 rounded-xl font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 ${
                        !isDeathDeclarationValid() 
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed' 
                        : 'bg-slate-800 text-white hover:bg-slate-900'
                    }`}
                >
                    <span className="text-xl">🖨️</span> Imprimir / Gerar PDF
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Fechamento da Declaração de Óbito */}
      {showDeathDeclarationCloseConfirm && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-900/90 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2.5rem] shadow-2xl p-8 text-center border-4 border-slate-200 animate-in zoom-in-95">
            <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center text-4xl mx-auto mb-6 text-amber-500 shadow-lg">
              ⚠️
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-tight">O que deseja fazer?</h3>
            <p className="text-slate-500 font-bold text-xs mb-8 uppercase tracking-widest leading-relaxed">
              Você pode fechar e continuar depois ou excluir todos os dados permanentemente.
            </p>
            
            <div className="space-y-3">
                <button 
                    onClick={() => {
                        setShowDeathDeclarationCloseConfirm(false);
                        setShowDeathDeclarationModal(false);
                    }}
                    className="w-full py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black uppercase tracking-widest transition-all"
                >
                    Fechar (Manter Dados)
                </button>
                <button 
                    onClick={() => {
                        setDeathDeclarationData({
                            nomePaciente: '',
                            tipoDocumento: 'CPF',
                            documento: '',
                            dataNascimento: '',
                            nomeFamiliar: '',
                            grauParentesco: '',
                            telefoneFamiliar1: '',
                            telefoneFamiliar2: '',
                            dataObito: '',
                            horaObito: '',
                            causaMorte: '',
                            relatorioMedico: '',
                            medicoRegulador: '',
                            nomeMedico: '',
                            crm: '',
                            assinatura: '',
                            tipoAssinatura: 'token',
                            assinaturaDesenho: '',
                            acionamento: {
                                svo: false,
                                iml: false,
                                policia: false,
                                bombeiros: false,
                                gcm: false
                            },
                            equipeAcionamento: {
                                nome: '',
                                vtr: ''
                            }
                        });
                        setHasDeathDeclaration(false);
                        setShowDeathDeclarationCloseConfirm(false);
                        setShowDeathDeclarationModal(false);
                    }}
                    className="w-full py-4 bg-red-50 hover:bg-red-100 text-red-600 border-2 border-transparent hover:border-red-200 rounded-xl font-black uppercase tracking-widest transition-all"
                >
                    Excluir Tudo
                </button>
            </div>
          </div>
        </div>
      )}

      {/* New Mission Alert Modal */}
      {showNewMissionAlert && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-red-900/95 p-4 animate-in fade-in duration-300">
          <div className="bg-red-600 w-full max-w-sm rounded-[2.5rem] shadow-2xl p-8 text-center border-8 border-white/30 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/50 animate-pulse"></div>
            <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center text-6xl mx-auto mb-6 shadow-lg animate-ping-slow">🚨</div>
            <h3 className="text-3xl font-black text-white mb-2 uppercase tracking-tighter animate-pulse">Nova Ocorrência!</h3>
            <p className="text-red-100 font-bold text-lg mb-8 uppercase tracking-widest">Prioridade Absoluta</p>
            <button 
             onClick={() => {
               setHasInteracted(true);
               stopSiren();
                setShowNewMissionAlert(false);
                setShowMissionDetails(true);
              }}
              className="w-full bg-white text-red-600 py-5 rounded-2xl font-black uppercase text-xl tracking-widest hover:bg-red-50 transition-all shadow-xl shadow-red-900/30 active:scale-95"
            >
              Ver Ocorrência
            </button>
          </div>
        </div>
      )}

      {/* Warning Modal for Exit Attempt */}
      {showExitWarning && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl p-8 text-center animate-in zoom-in-95">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center text-3xl mx-auto mb-4 text-red-600">⚠️</div>
            <h3 className="text-xl font-black text-slate-800 mb-2">Atenção!</h3>
            <p className="text-slate-500 font-bold text-sm mb-6">Não é possível fechar esta janela. É necessário preencher todos os dados da unidade para prosseguir.</p>
            <button
              onClick={() => setShowExitWarning(false)}
              className="w-full bg-slate-900 text-white py-4 rounded-xl font-black uppercase tracking-widest hover:bg-slate-800 transition-all"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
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
                <button onClick={() => setShowLogoutConfirm(false)} className="flex-1 bg-slate-100 text-slate-500 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all">Cancelar</button>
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

      {/* Modal de Confirmação da Configuração */}
      {showSetupConfirmModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-lg w-full shadow-2xl border-4 border-emerald-500 animate-in zoom-in-95">
            <div className="bg-emerald-600 p-6 text-white text-center">
              <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-white/20">
                <span className="text-3xl">📋</span>
              </div>
              <h2 className="text-xl font-black uppercase tracking-tight">Confirmação de Dados</h2>
              <p className="text-emerald-100 text-[10px] font-bold uppercase tracking-widest mt-1">Verifique as informações antes de iniciar o plantão</p>
            </div>

            <div className="p-8 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Viatura</p>
                  <p className="font-bold text-slate-800">{unitData.type} {unitData.plate}</p>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Base</p>
                  <p className="font-bold text-slate-800 truncate">{unitData.base === 'BASE DECENTRALIZADA' ? unitData.baseName : unitData.base}</p>
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Equipe do Plantão</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-bold text-slate-700 uppercase">{unitData.team.driver} (CONDUTOR)</span>
                  </div>
                  {unitData.team.members?.filter(m => m.trim() !== '').map((member, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                      <span className="text-xs font-bold text-slate-700 uppercase">{member}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Status</p>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    unitData.status === 'DISPONÍVEL' ? 'bg-emerald-100 text-emerald-700' : 
                    unitData.status === 'OCUPADA' ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {unitData.status}
                  </span>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Contato</p>
                  <p className="font-bold text-slate-800 text-xs">{unitData.phone}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-4">
                <button
                  onClick={handleUnitSaveFinal}
                  className="w-full py-4 bg-emerald-600 text-white rounded-xl font-black text-sm uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 active:scale-95 flex items-center justify-center gap-3"
                >
                  <span>✅</span> TUDO CERTO, INICIAR
                </button>
                <button
                  onClick={() => setShowSetupConfirmModal(false)}
                  className="w-full py-4 bg-slate-100 text-slate-600 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-slate-200 transition-all active:scale-95"
                >
                  REVISAR DADOS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* Modal de Pré-visualização da Declaração de Óbito */}
      {showDeathDeclarationPreview && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-4xl h-[90vh] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col border-4 border-slate-200 animate-in zoom-in-95">
             <div className="bg-slate-800 p-4 flex items-center justify-between text-white shrink-0">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center text-xl">
                      🖨️
                   </div>
                   <div>
                      <h3 className="font-black uppercase tracking-tight text-lg">Pré-visualização</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Verifique os dados antes de imprimir</p>
                   </div>
                </div>
                <button 
                  onClick={() => setShowDeathDeclarationPreview(false)}
                  className="w-10 h-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-all"
                >
                  ✕
                </button>
             </div>
             
             <div className="flex-1 bg-slate-100 p-4 overflow-hidden relative">
                <iframe 
                   srcDoc={generateDeathDeclarationHTML()}
                   className="w-full h-full rounded-xl shadow-lg bg-white"
                   title="Pré-visualização da Declaração"
                />
             </div>

             <div className="p-4 bg-white border-t border-slate-200 flex gap-4 shrink-0">
                <button 
                   onClick={() => setShowDeathDeclarationPreview(false)}
                   className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black uppercase tracking-widest transition-all"
                >
                   Voltar e Editar
                </button>
                <button 
                   onClick={handleWhatsAppShare}
                   className="flex-1 py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2"
                >
                   <span className="text-xl">📱</span> Enviar WhatsApp
                </button>
                <button 
                   onClick={() => {
                      const printWindow = window.open('', '_blank');
                      if (printWindow) {
                          printWindow.document.write(generateDeathDeclarationHTML());
                          printWindow.document.close();
                          // Wait for content to load then print
                          printWindow.setTimeout(() => {
                            printWindow.print();
                          }, 500);
                      }
                      setShowDeathDeclarationPreview(false);
                   }}
                   className="flex-1 py-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2"
                >
                   <span className="text-xl">🖨️</span> Confirmar e Imprimir
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Modal de Seleção de WhatsApp */}
      {showWhatsAppPhoneModal && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-4 animate-in fade-in">
           <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl relative animate-in zoom-in-95">
              <button 
                 onClick={() => setShowWhatsAppPhoneModal(false)}
                 className="absolute top-4 right-4 w-8 h-8 bg-slate-100 hover:bg-slate-200 rounded-full flex items-center justify-center transition-all text-slate-500 font-bold"
              >
                 ✕
              </button>
              
              <div className="text-center mb-6">
                 <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                    📱
                 </div>
                 <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Enviar via WhatsApp</h3>
                 <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">Selecione o número para envio</p>
              </div>

              <div className="space-y-3">
                 <button
                    onClick={() => {
                        setShowWhatsAppPhoneModal(false);
                        sendToWhatsApp(deathDeclarationData.telefoneFamiliar1?.replace(/\D/g, '') || '');
                    }}
                    className="w-full py-4 px-6 bg-slate-50 hover:bg-emerald-50 border-2 border-slate-200 hover:border-emerald-500 rounded-xl flex items-center justify-between group transition-all"
                 >
                    <div className="text-left">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Telefone 1</p>
                        <p className="font-bold text-slate-800 text-lg group-hover:text-emerald-700">{deathDeclarationData.telefoneFamiliar1}</p>
                    </div>
                    <span className="text-2xl opacity-0 group-hover:opacity-100 transition-opacity">➡️</span>
                 </button>

                 <button
                    onClick={() => {
                        setShowWhatsAppPhoneModal(false);
                        sendToWhatsApp(deathDeclarationData.telefoneFamiliar2?.replace(/\D/g, '') || '');
                    }}
                    className="w-full py-4 px-6 bg-slate-50 hover:bg-emerald-50 border-2 border-slate-200 hover:border-emerald-500 rounded-xl flex items-center justify-between group transition-all"
                 >
                    <div className="text-left">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Telefone 2</p>
                        <p className="font-bold text-slate-800 text-lg group-hover:text-emerald-700">{deathDeclarationData.telefoneFamiliar2}</p>
                    </div>
                    <span className="text-2xl opacity-0 group-hover:opacity-100 transition-opacity">➡️</span>
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Unit Setup Modal */}
      {showSetupModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl md:rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 relative">
            <button
              onClick={handleCloseSetupAttempt}
              className="absolute top-6 right-6 w-8 h-8 bg-white/20 hover:bg-white/30 text-white rounded-full flex items-center justify-center transition-all z-10 font-black text-xs backdrop-blur-md"
            >
              ✕
            </button>

            <div className="bg-emerald-600 p-6 md:p-8 text-white text-center">
              <h2 className="text-2xl font-black uppercase tracking-tight">Configuração da Unidade</h2>
              <p className="text-sm font-bold opacity-80 mt-1">Identificação da Equipe e Viatura</p>
            </div>

            <form onSubmit={handleUnitSaveAttempt} className="p-4 md:p-8 space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 gap-6">
                <div>
                  <div className={`grid gap-4 transition-all duration-300 ${unitData.base === 'BASE DECENTRALIZADA' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Base Operacional</label>
                      <select
                        className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500 bg-white"
                        value={unitData.base}
                        onChange={e => {
                          const newVal = e.target.value;
                          setUnitData({ ...unitData, base: newVal });
                          if (newVal === 'BASE DECENTRALIZADA') {
                            setTimeout(() => baseNameRef.current?.focus(), 100);
                          }
                        }}
                      >
                        <option value="SAMU 192">SAMU 192 (Central)</option>
                        <option value="BASE DECENTRALIZADA">BASE DESCENTRALIZADA</option>
                      </select>
                    </div>

                    {/* Base Name Input */}
                    {unitData.base === 'BASE DECENTRALIZADA' && (
                      <div className="animate-in slide-in-from-left-4 fade-in duration-300">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Nome da Base</label>
                        <input
                          ref={baseNameRef}
                          required
                          placeholder="Ex: Base Norte"
                          className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                          value={unitData.baseName || ''}
                          onChange={e => setUnitData({ ...unitData, baseName: e.target.value.toUpperCase() })}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Telefones da Equipe</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input
                      required
                      placeholder="Principal: (XX) XXXXX-XXXX"
                      className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                      value={unitData.phone}
                      onChange={(e) => handlePhoneChange(e, 'phone')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          phone2Ref.current?.focus();
                        }
                      }}
                    />
                    <input
                      ref={phone2Ref}
                      required
                      placeholder="Secundário: (XX) XXXXX-XXXX"
                      className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                      value={unitData.phone2 || ''}
                      onChange={(e) => handlePhoneChange(e, 'phone2')}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Tipo de Viatura</label>
                  <select
                    className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500 bg-white"
                    value={unitData.type}
                    onChange={e => {
                      setUnitData({ ...unitData, type: e.target.value as any });
                      setTimeout(() => plateRef.current?.focus(), 100);
                    }}
                  >
                    <option value="USB">USB - Básica</option>
                    <option value="USA">USA - Avançada</option>
                    <option value="MOTOLANCIA">Motolância</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">
                    {unitData.type === 'MOTOLANCIA' ? 'Número das Motos' : 'Número da VTR'}
                  </label>
                  <input
                    ref={plateRef}
                    required
                    placeholder={unitData.type === 'MOTOLANCIA' ? "Ex: M-01 / M-02" : "Ex: USB-05"}
                    className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                    value={unitData.plate}
                    onChange={e => setUnitData({ ...unitData, plate: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-4">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2">Composição da Equipe</p>

                {unitData.type === 'USA' && (
                  <>
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Médico(a)</label>
                      <input
                        required
                        className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                        value={unitData.team?.doctor || ''}
                        onChange={e => setUnitData({ ...unitData, team: { ...unitData.team, doctor: e.target.value.toUpperCase() } })}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Enfermeiro(a)</label>
                      <input
                        required
                        className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                        value={unitData.team?.nurse || ''}
                        onChange={e => setUnitData({ ...unitData, team: { ...unitData.team, nurse: e.target.value.toUpperCase() } })}
                      />
                    </div>
                  </>
                )}

                {(unitData.type === 'USA' || unitData.type === 'USB') && (
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Socorrista (Condutor)</label>
                    <input
                      required
                      className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                      value={unitData.team?.driver || ''}
                      onChange={e => setUnitData({ ...unitData, team: { ...unitData.team, driver: e.target.value.toUpperCase() } })}
                    />
                  </div>
                )}

                {unitData.type === 'USB' && (
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Técnico(a) de Enfermagem</label>
                    <input
                      required
                      className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                      value={unitData.team?.tech || ''}
                      onChange={e => setUnitData({ ...unitData, team: { ...unitData.team, tech: e.target.value.toUpperCase() } })}
                    />
                  </div>
                )}

                {unitData.type === 'MOTOLANCIA' && (
                  <div className="space-y-4">
                    <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Socorristas (Motolância)</label>
                    {(unitData.team?.members || ['']).map((member, index) => (
                      <div key={index} className="flex gap-2 animate-in slide-in-from-left-2">
                        <input
                          required
                          placeholder={`Nome do Socorrista ${index + 1}`}
                          className="flex-1 p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500"
                          value={member}
                          onChange={e => {
                            const newMembers = [...(unitData.team?.members || [''])];
                            newMembers[index] = e.target.value.toUpperCase();
                            setUnitData({ ...unitData, team: { ...unitData.team, members: newMembers } });
                          }}
                        />
                        {index === (unitData.team?.members || ['']).length - 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const newMembers = [...(unitData.team?.members || ['']), ''];
                              setUnitData({ ...unitData, team: { ...unitData.team, members: newMembers } });
                            }}
                            className="w-14 h-14 bg-emerald-500 text-white rounded-xl flex items-center justify-center text-2xl hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100"
                          >
                            +
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const newMembers = (unitData.team?.members || ['']).filter((_, i) => i !== index);
                              setUnitData({ ...unitData, team: { ...unitData.team, members: newMembers } });
                            }}
                            className="w-14 h-14 bg-red-100 text-red-500 rounded-xl flex items-center justify-center text-xl hover:bg-red-200 transition-all"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Status Inicial</label>
                <select
                  className="w-full p-4 rounded-xl border-2 border-slate-400 font-bold text-slate-700 outline-none focus:border-emerald-500 bg-white"
                  value={unitData.status}
                  onChange={e => setUnitData({ ...unitData, status: e.target.value as any })}
                >
                  <option value="DISPONÍVEL">DISPONÍVEL</option>
                  <option value="OCUPADA">OCUPADA</option>
                  <option value="BAIXADA">BAIXADA (Inoperante)</option>
                </select>
              </div>

              {unitData.status === 'BAIXADA' && (
                <div className="animate-in fade-in slide-in-from-top-2">
                  <label className="text-[10px] font-black text-red-400 uppercase tracking-widest block mb-2">Motivo da Baixa</label>
                  <textarea
                    required
                    className="w-full p-4 rounded-xl border-2 border-red-200 font-bold text-slate-700 outline-none focus:border-red-500"
                    placeholder="Descreva o motivo..."
                    value={unitData.reason || ''}
                    onChange={e => setUnitData({ ...unitData, reason: e.target.value })}
                  />
                </div>
              )}

              <button type="submit" className="w-full bg-emerald-600 text-white p-5 rounded-xl font-black uppercase text-sm tracking-widest shadow-xl shadow-emerald-200 hover:bg-emerald-700 active:scale-[0.98] transition-all">
                Salvar Configuração
              </button>
            </form>
          </div>
        </div>
      )}

      <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-4 flex justify-between items-center shrink-0 z-50 shadow-sm">
        <div className="flex items-center gap-4">
          <h1 className="hidden md:block text-lg md:text-xl font-black text-slate-800 tracking-tight uppercase">Painel do Socorrista</h1>
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100 shadow-inner">
            <div className={`w-2 h-2 rounded-full animate-pulse ${isOnline ? 'bg-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-red-600 shadow-[0_0_10px_rgba(239,68,68,0.5)]'}`}></div>
            <span className={`text-[10px] font-black uppercase tracking-widest ${isOnline ? 'text-emerald-600' : 'text-red-600'}`}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-3 ml-4 bg-slate-100 px-4 py-2 rounded-full border border-slate-200">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">
              {currentTime.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
            <div className="w-1 h-1 bg-slate-300 rounded-full"></div>
            <span className="text-xs font-black text-slate-700 tabular-nums">
              {currentTime.toLocaleTimeString('pt-BR')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-4">
          <div className="text-right mr-2 md:mr-4">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{unitData.type} {unitData.plate || 'VTR N/A'}</p>
            <p className="text-xs md:text-sm font-bold text-slate-800">{user?.nome}</p>
          </div>
          <button 
            onClick={() => {
              checkMissions();
              // Feedback visual simples
              const btn = document.activeElement as HTMLElement;
              if(btn) {
                btn.classList.add('scale-90');
                setTimeout(() => btn.classList.remove('scale-90'), 150);
              }
            }}
            className="bg-emerald-100 hover:bg-emerald-200 text-emerald-600 px-3 py-1.5 rounded-lg border border-emerald-200 transition-all active:scale-95 flex items-center gap-2"
            title="Clique para atualizar os dados manualmente"
          >
            <span className="text-sm">🔄</span>
            <span className="text-[10px] font-black uppercase tracking-wider">Atualizar</span>
          </button>

          <button 
            onClick={() => {
              setHasInteracted(true);
              if (sirenAudioRef.current) {
                sirenAudioRef.current.volume = 0.3;
                sirenAudioRef.current.play().then(() => {
                  setTimeout(() => {
                    sirenAudioRef.current?.pause();
                    if (sirenAudioRef.current) sirenAudioRef.current.currentTime = 0;
                  }, 2000);
                  alert("Áudio testado com sucesso!");
                }).catch(e => alert("Erro ao testar áudio. Clique na página primeiro."));
              }
            }}
            className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 py-1.5 rounded-lg border border-slate-200 transition-all active:scale-95 flex items-center gap-2"
          >
            <span className="text-sm">🔊</span>
            <span className="text-[10px] font-black uppercase tracking-wider">Testar Áudio</span>
          </button>
          
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="bg-red-600 text-white hover:bg-red-700 font-bold text-[10px] md:text-[11px] uppercase tracking-widest px-4 py-2 rounded-lg transition-colors shadow-sm"
          >
            SAIR
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-8 flex flex-col gap-6 md:gap-8 max-w-[1200px] mx-auto w-full">
        {/* Active Mission Compact Card */}
        {activeMission ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div
              className="bg-white p-4 md:p-6 rounded-3xl md:rounded-[2rem] shadow-sm border-4 border-emerald-500 hover:shadow-xl transition-all relative overflow-hidden"
            >
              <div className="relative z-10">
                <div className="flex justify-between items-start mb-4">
                  <span className="bg-black text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                    #{activeMission?.id?.slice(0, 8) || 'N/A'}
                  </span>
                  {activeMission?.status === 'Despachado' ? (
                    <span className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider animate-pulse">
                      Pendente
                    </span>
                  ) : activeMission?.status === 'Realizado' || activeMission?.status === 'QTA' ? (
                    <div className="flex items-center gap-2">
                      <span className="bg-blue-100 text-blue-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                        Dados Atualizados
                      </span>
                      <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-[10px] font-black tabular-nums border border-slate-200">
                        ✅ Concluído
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="bg-emerald-100 text-emerald-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                        Em Andamento
                      </span>
                      <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-[10px] font-black tabular-nums border border-slate-200">
                        ⏱️ {elapsedTime}
                      </span>
                    </div>
                  )}
                </div>

                <h3 className="text-xl font-black text-slate-800 mb-2 line-clamp-2 leading-tight">
                  {activeMission?.motivo || 'Motivo não informado'}
                </h3>

                <div className="flex items-center gap-1 mb-4">
                  <button 
                    onClick={() => toggleAddressExpand(activeMission.id)}
                    className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${expandedAddressIds.has(activeMission.id) ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                    title={expandedAddressIds.has(activeMission.id) ? "Fechar Endereço" : "Abrir Endereço"}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-300 ${expandedAddressIds.has(activeMission.id) ? 'rotate-90' : ''}`}>
                      <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                  </button>
                  <div className={`transition-all duration-300 font-mono truncate max-w-[150px] text-xs ${expandedAddressIds.has(activeMission.id) ? 'max-w-none text-slate-800 font-bold' : 'text-slate-300'}`}>
                    {expandedAddressIds.has(activeMission.id) 
                      ? (revealedAddressIds.has(activeMission.id) ? activeMission.endereco : '••••••••••••••••••••') 
                      : '••••••••'}
                  </div>
                  {expandedAddressIds.has(activeMission.id) && (
                    <button 
                      onClick={() => toggleAddressReveal(activeMission.id)}
                      className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${revealedAddressIds.has(activeMission.id) ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                      title={revealedAddressIds.has(activeMission.id) ? "Ocultar" : "Mostrar"}
                    >
                      {revealedAddressIds.has(activeMission.id) ? (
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

                {activeMission?.observacoes && (
                  <div className="bg-red-50 p-3 rounded-xl border border-red-100 mb-4">
                    <p className="text-[9px] font-black text-red-400 uppercase tracking-widest mb-1">Observações</p>
                    <p className="text-[11px] font-bold text-red-700 line-clamp-2">{activeMission.observacoes}</p>
                  </div>
                )}

                <div className="flex gap-3 mt-4">
                  {activeMission.status === 'Despachado' ? (
                    <button
                      onClick={handleAcceptCall}
                      className="flex-[2] bg-orange-500 text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-orange-600 transition-all flex items-center justify-center gap-2 shadow-lg shadow-orange-200 animate-pulse"
                    >
                      ✅ Aceitar
                    </button>
                  ) : activeMission.status === 'Em Atendimento' ? (
                    !mapClicked ? (
                      <button
                        onClick={() => {
                          const url = activeMission?.linkLocalizacao || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeMission?.endereco || '')}`;
                          window.open(url, '_blank');
                          setMapClicked(true);
                        }}
                        className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200"
                      >
                        🗺️ Abrir Mapa
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => setShowMissionDetails(true)}
                          className="flex-1 bg-blue-100 text-blue-600 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-200 transition-all flex items-center justify-center gap-2"
                        >
                          📋 Dados Ocorrência
                        </button>
                        <button
                          onClick={handleArrival}
                          className="flex-1 bg-red-600 text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-red-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-200"
                        >
                          🚩 Dar Chegada
                        </button>
                      </>
                    )
                  ) : (
                    <>
                      <button
                        onClick={() => setShowMissionDetails(true)}
                        className="flex-1 bg-blue-100 text-blue-600 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-200 transition-all flex items-center justify-center gap-2"
                      >
                        📋 Dados Ocorrência
                      </button>
                      <button
                        onClick={() => setShowDeathDeclarationModal(true)}
                        className="flex-1 bg-red-100 text-red-600 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-red-200 transition-all flex items-center justify-center gap-2"
                      >
                        <span className="text-lg">✞</span>
                        Rel. Óbito
                      </button>
                    </>
                  )}
                  {activeMission.status === 'Despachado' && (
                    <a
                      href={activeMission?.linkLocalizacao || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeMission?.endereco || '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 bg-emerald-100 text-emerald-600 py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-emerald-200 transition-all flex items-center justify-center gap-2"
                    >
                      🗺️ Mapa
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-20 md:py-32">
            <div className="relative mb-8">
              <div className="absolute inset-0 bg-emerald-100 rounded-full animate-ping opacity-20"></div>
              <div className="relative w-24 h-24 bg-white rounded-full flex items-center justify-center text-5xl shadow-inner border-2 border-slate-100">
                📡
              </div>
            </div>
            <div className="text-center space-y-2">
              <h3 className="text-xl md:text-2xl font-black text-slate-400 uppercase tracking-[0.2em]">Pronto para Atendimento</h3>
              <p className="text-xs md:text-sm font-bold text-slate-300 uppercase tracking-widest">Aguardando novos chamados via rádio...</p>
            </div>
            <div className="mt-8 flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-full border border-slate-200">
              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Monitoramento Ativo</span>
            </div>
          </div>
        )}

        {/* Histórico de Missões Recentes */}
        <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex justify-between items-center">
            <h3 className="text-sm font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
              📋 Histórico Recente
            </h3>
            <span className="bg-slate-100 text-slate-500 px-3 py-1 rounded-full text-[10px] font-black uppercase">
              Últimos 5 registros
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">ID / Data</th>
                  <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Motivo / Endereço</th>
                  <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                  <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Tempo Atend.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentMissions.length > 0 ? (
                  recentMissions.map((mission) => (
                    <tr key={mission.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="text-xs font-black text-slate-800">#{mission.id.slice(0, 8)}</p>
                        <p className="text-[10px] font-bold text-slate-400">{mission.date} - {mission.timestamp}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs font-bold text-slate-700">{mission.motivo}</p>
                        <div className="flex items-center gap-1 mt-1">
                          <button 
                            onClick={() => toggleAddressExpand(mission.id)}
                            className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${expandedAddressIds.has(mission.id) ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                            title={expandedAddressIds.has(mission.id) ? "Fechar Endereço" : "Abrir Endereço"}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-300 ${expandedAddressIds.has(mission.id) ? 'rotate-90' : ''}`}>
                              <polyline points="9 18 15 12 9 6"></polyline>
                            </svg>
                          </button>
                          <div className={`transition-all duration-300 font-mono truncate max-w-[100px] text-[10px] ${expandedAddressIds.has(mission.id) ? 'max-w-none text-slate-600 font-bold' : 'text-slate-300'}`}>
                            {expandedAddressIds.has(mission.id) 
                              ? (revealedAddressIds.has(mission.id) ? mission.endereco : '••••••••••••••••••••') 
                              : '••••••••'}
                          </div>
                          {expandedAddressIds.has(mission.id) && (
                            <button 
                              onClick={() => toggleAddressReveal(mission.id)}
                              className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-lg transition-all ${revealedAddressIds.has(mission.id) ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                              title={revealedAddressIds.has(mission.id) ? "Ocultar" : "Mostrar"}
                            >
                              {revealedAddressIds.has(mission.id) ? (
                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
                                  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
                                  <path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
                                  <line x1="2" y1="2" x2="22" y2="22"/>
                                </svg>
                              ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                                  <circle cx="12" cy="12" r="3"/>
                                </svg>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                          mission.status === 'Realizado' ? 'bg-emerald-100 text-emerald-600' : 'bg-orange-100 text-orange-600'
                        }`}>
                          {mission.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-xs font-black text-slate-600 tabular-nums">
                          ⏱️ {mission.driverTime || '--:--:--'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-6 py-10 text-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                      Nenhum registro encontrado
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Mission Details Modal com Relatório de Atendimento */}
      {showMissionDetails && activeMission && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-5xl max-h-[95vh] overflow-y-auto rounded-3xl md:rounded-[3.5rem] shadow-2xl relative">
            <button
              onClick={() => {
                setShowMissionDetails(false);
              }}
              className="absolute top-6 right-6 w-12 h-12 bg-black/10 hover:bg-black/20 text-white rounded-full flex items-center justify-center transition-all z-50 font-black backdrop-blur-md"
            >
              ✕
            </button>

            <div className="bg-slate-900 p-4 md:p-8 text-white flex justify-between items-center border-b-4 border-emerald-500 sticky top-0 z-40">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">MENSAGEM DE DESPACHO #{activeMission.id}</p>
              </div>
              <div className="text-right mr-12">
                {activeMission.status === 'Despachado' ? (
                  <button
                    onClick={() => {
                      handleAcceptCall();
                    }}
                    className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase shadow-lg shadow-orange-900/20 transition-all animate-bounce"
                  >
                    Aceitar Ocorrência
                  </button>
                ) : (
                  <span className="bg-emerald-500 text-white px-4 py-2 rounded-full font-black text-xs uppercase animate-pulse">
                    {activeMission.status === 'VTR NO QTH' ? 'VTR NO QTH' : 'Em Atendimento'}
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 md:p-10 space-y-6 md:space-y-8">
              {/* Observações Importantes */}
              <div className="bg-red-600 p-6 rounded-[2rem] border-4 border-red-700 shadow-xl shadow-red-900/20">
                <p className="text-[10px] font-black text-white uppercase tracking-[0.2em] mb-2 opacity-80">Observações Importantes</p>
                <p className="text-xl font-black text-white whitespace-pre-wrap leading-tight">
                  {activeMission.observacoes || 'NENHUMA OBSERVAÇÃO ADICIONAL'}
                </p>
              </div>

              {/* Classificação Médica (MOVIDO PARA CIMA) */}
              {activeMission.medicalClassification && (
                <div className="bg-blue-50 p-6 rounded-3xl border-2 border-blue-100">
                  <h3 className="text-sm font-black text-blue-700 uppercase tracking-widest mb-4 border-b border-blue-200 pb-2">🩺 Regulação Médica</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-[10px] font-black text-blue-400 uppercase mb-1">Natureza</p>
                      <p className="font-bold text-blue-900">{activeMission.medicalClassification.natureza}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-blue-400 uppercase mb-1">Complexidade</p>
                      <p className="font-bold text-blue-900">{activeMission.medicalClassification.complexidade}</p>
                    </div>
                    {activeMission.medicalClassification.triagemMedica && (
                      <div className="col-span-2">
                        <p className="text-[10px] font-black text-blue-400 uppercase mb-1">Triagem / Conduta</p>
                        <p className="text-sm font-bold text-blue-800 bg-white p-3 rounded-xl border border-blue-100">{activeMission.medicalClassification.triagemMedica}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Dados da Ocorrência */}
              <div className="bg-slate-50 p-6 rounded-3xl border-2 border-slate-100">
                <h3 className="text-sm font-black text-slate-700 uppercase tracking-widest mb-4 border-b pb-2">📋 Dados da Ocorrência</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Solicitante</p>
                    <p className="font-bold text-slate-800">{activeMission.solicitante}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Telefone</p>
                    <p className="font-bold text-slate-800">{activeMission.telefone}</p>
                  </div>
                  <div className="md:col-span-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Endereço</p>
                    <p className="font-bold text-slate-800">{activeMission.endereco}</p>
                  </div>
                  <div className="md:col-span-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Ponto de Referência</p>
                    <p className="font-bold text-slate-800">{activeMission.referencia || 'Não informado'}</p>
                  </div>
                </div>
              </div>



              {(activeMission.status === 'Em Atendimento' || activeMission.status === 'VTR NO QTH') && (
                <>
                  {/* Sinais Vitais */}
                  <div className="bg-red-50 p-6 rounded-3xl border-2 border-red-100">
                    <h3 className="text-sm font-black text-red-700 uppercase tracking-widest mb-4 border-b border-red-200 pb-2">❤️ Sinais Vitais</h3>
                    <div className="space-y-4">
                      {/* Linha 1: PA, FC, FR */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">PA (mmHg)</label>
                          <div className="flex gap-2 items-center bg-white p-3 rounded-xl border-2 border-red-200">
                            <input
                              type="number"
                              className="flex-1 font-bold outline-none text-center bg-transparent"
                              placeholder="120"
                              value={reportData.sinaisVitais.paSistolica}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, paSistolica: e.target.value.replace(/\D/g, '') } })}
                            />
                            <span className="font-black text-red-400">/</span>
                            <input
                              type="number"
                              className="flex-1 font-bold outline-none text-center bg-transparent"
                              placeholder="80"
                              value={reportData.sinaisVitais.paDiastolica}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, paDiastolica: e.target.value.replace(/\D/g, '') } })}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">FC (bpm)</label>
                          <input
                            type="number"
                            className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                            placeholder="80"
                            value={reportData.sinaisVitais.fc}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, fc: e.target.value.replace(/\D/g, '') } })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">FR (irpm)</label>
                          <input
                            type="number"
                            className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                            placeholder="18"
                            value={reportData.sinaisVitais.fr}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, fr: e.target.value.replace(/\D/g, '') } })}
                          />
                        </div>
                      </div>

                      {/* Linha 2: Temperatura, SpO2, Glasgow */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Temperatura (°C)</label>
                          <input
                            type="number"
                            step="0.1"
                            className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                            placeholder="36.5"
                            value={reportData.sinaisVitais.temperatura}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, temperatura: e.target.value.replace(/[^0-9.]/g, '') } })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">SpO₂ (%)</label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              className="flex-1 p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                              placeholder="98"
                              value={reportData.sinaisVitais.spo2}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, spo2: e.target.value.replace(/\D/g, '') } })}
                            />
                            <select
                              className="px-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none bg-white"
                              value={reportData.sinaisVitais.tipoOxigenio}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, tipoOxigenio: e.target.value as 'AA' | 'O2' } })}
                            >
                              <option value="AA">AA</option>
                              <option value="O2">O₂</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">
                            {reportData.sinaisVitais.tipoOxigenio === 'O2' ? 'O₂ L/min' : 'Glasgow'}
                          </label>
                          {reportData.sinaisVitais.tipoOxigenio === 'O2' ? (
                            <input
                              type="number"
                              className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                              placeholder="3"
                              value={reportData.sinaisVitais.litrosOxigenio}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, litrosOxigenio: e.target.value.replace(/\D/g, '') } })}
                            />
                          ) : (
                            <input
                              type="number"
                              className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                              placeholder="15"
                              value={reportData.sinaisVitais.glasgow}
                              onKeyDown={handleEnterKey}
                              onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, glasgow: e.target.value.replace(/\D/g, '') } })}
                            />
                          )}
                        </div>
                      </div>

                      {/* Linha 3: HGT (Novo Campo) */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">HGT (mg/dL)</label>
                          <input
                            type="number"
                            className="w-full p-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-100 font-bold outline-none"
                            placeholder="98"
                            value={reportData.sinaisVitais.hgt}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, sinaisVitais: { ...reportData.sinaisVitais, hgt: e.target.value.replace(/\D/g, '') } })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Triagem de Natureza */}
                  <div className="bg-emerald-50 p-6 rounded-3xl border-2 border-emerald-100">
                    <h3 className="text-sm font-black text-emerald-700 uppercase tracking-widest mb-4 border-b border-emerald-200 pb-2">📋 Triagem de Natureza</h3>
                    <select
                      className="w-full p-4 rounded-xl border-2 border-emerald-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 font-bold outline-none bg-white"
                      value={reportData.natureza}
                      onChange={e => setReportData({ ...reportData, natureza: e.target.value })}
                    >
                      <option value="">Selecione a natureza do atendimento...</option>
                      {natureCategories.map(cat => (
                        <optgroup key={cat.id} label={`${cat.icon} ${cat.title}`}>
                          {cat.items.map(item => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  {/* Relatório de Atendimento */}
                  <div className="bg-blue-50 p-6 rounded-3xl border-2 border-blue-100">
                    <h3 className="text-sm font-black text-blue-700 uppercase tracking-widest mb-4 border-b border-blue-200 pb-2">📝 Relatório de Atendimento</h3>
                    <div className="relative">
                      <textarea
                        ref={relatorioRef}
                        className="w-full p-4 pr-20 rounded-xl border-2 border-blue-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 font-bold outline-none min-h-[120px]"
                        placeholder="Descreva o atendimento realizado, procedimentos, intercorrências..."
                        value={reportData.relatorio}
                        onChange={e => setReportData({ ...reportData, relatorio: e.target.value.toUpperCase() })}
                      />
                      <div className="absolute right-4 top-4 flex items-center gap-2">
                        {isRecording && (
                          <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-100 text-red-600 text-[10px] font-black uppercase tracking-widest rounded-full border border-red-200 animate-pulse">
                            <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span>
                            Áudio Ativo
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => startSpeechRecognition('relatorio')}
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
                        {reportData.relatorio && (
                          <button 
                            type="button" 
                            onClick={() => setReportData({ ...reportData, relatorio: '' })} 
                            className="text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>



                  {/* Contrarregulação */}
                  <div className="bg-purple-50 p-6 rounded-3xl border-2 border-purple-100">
                    <h3 className="text-sm font-black text-purple-700 uppercase tracking-widest mb-4 border-b border-purple-200 pb-2">🏥 Contrarregulação</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Descrição</label>
                        <textarea
                          className="w-full p-4 rounded-xl border-2 border-purple-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 font-bold outline-none min-h-[80px]"
                          placeholder="Informações sobre contrarregulação..."
                          value={reportData.contrarregulacao.texto}
                          onChange={e => setReportData({ ...reportData, contrarregulacao: { ...reportData.contrarregulacao, texto: e.target.value.toUpperCase() } })}
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Destino</label>
                          <input
                            type="text"
                            className="w-full p-3 rounded-xl border-2 border-purple-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 font-bold outline-none"
                            placeholder="Hospital/UPA..."
                            value={reportData.contrarregulacao.destino}
                            onChange={e => setReportData({ ...reportData, contrarregulacao: { ...reportData.contrarregulacao, destino: e.target.value.toUpperCase() } })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Local que deixou paciente</label>
                          <input
                            type="text"
                            className="w-full p-3 rounded-xl border-2 border-purple-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 font-bold outline-none"
                            placeholder="Sala de emergência, leito..."
                            value={reportData.contrarregulacao.localPaciente}
                            onChange={e => setReportData({ ...reportData, contrarregulacao: { ...reportData.contrarregulacao, localPaciente: e.target.value.toUpperCase() } })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Nome do Recebedor</label>
                          <input
                            type="text"
                            className="w-full p-3 rounded-xl border-2 border-purple-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 font-bold outline-none"
                            placeholder="Nome completo do profissional"
                            value={reportData.contrarregulacao.nomeRecebedor}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, contrarregulacao: { ...reportData.contrarregulacao, nomeRecebedor: e.target.value.toUpperCase() } })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">CRM/COREN</label>
                          <input
                            type="text"
                            className="w-full p-3 rounded-xl border-2 border-purple-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 font-bold outline-none"
                            placeholder="12345"
                            value={reportData.contrarregulacao.crm}
                            onKeyDown={handleEnterKey}
                            onChange={e => setReportData({ ...reportData, contrarregulacao: { ...reportData.contrarregulacao, crm: e.target.value.toUpperCase() } })}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-700 uppercase mb-2 block">Assinatura Eletrônica</label>
                        {reportData.contrarregulacao.assinatura ? (
                          <div className="relative">
                            <img src={reportData.contrarregulacao.assinatura} alt="Assinatura" className="w-full h-32 object-contain bg-white rounded-xl border-2 border-purple-200 p-2" />
                            <button
                              type="button"
                              onClick={() => setShowSignatureModal(true)}
                              className="absolute top-2 right-2 bg-purple-600 text-white px-3 py-1 rounded-lg text-xs font-black hover:bg-purple-700 transition-all"
                            >
                              ✏️ Editar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowSignatureModal(true)}
                            className="w-full p-4 rounded-xl border-2 border-dashed border-purple-300 hover:border-purple-500 bg-white font-bold text-purple-700 hover:bg-purple-50 transition-all flex items-center justify-center gap-2"
                          >
                            ✍️ Clique para Assinar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Botões de Ação */}
                  <div className="flex gap-4">
                    {!reportSaved ? (
                      <button
                        onClick={handleSaveReport}
                        className="w-full bg-blue-600 text-white p-4 rounded-2xl font-black uppercase text-sm tracking-widest shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all"
                      >
                        💾 Salvar Relatório
                      </button>
                    ) : (
                      <button
                        onClick={() => setShowCompletionConfirm(true)}
                        className="w-full bg-emerald-600 text-white p-4 rounded-2xl font-black uppercase text-sm tracking-widest shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-all animate-pulse"
                      >
                        ✅ Finalizar Ocorrência
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Finalização */}
      {showCompletionConfirm && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 text-center animate-in zoom-in-95">
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center text-4xl mx-auto mb-6">✅</div>
            <h3 className="text-2xl font-black text-slate-800 mb-3 uppercase tracking-tight">Finalizar Atendimento?</h3>
            <p className="text-slate-600 font-bold mb-8">Ao confirmar, a viatura será marcada como DISPONÍVEL e o chamado será concluído.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCompletionConfirm(false)}
                className="flex-1 bg-slate-100 text-slate-700 py-4 rounded-xl font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={handleCompleteMission}
                className="flex-1 bg-emerald-600 text-white py-4 rounded-xl font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Salvando Dados - 10 segundos */}
      {showSavingModal && (
        <div className="fixed inset-0 z-[145] flex items-center justify-center bg-[#800000]/95 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-[#990000] w-full max-w-xl rounded-[3rem] shadow-2xl p-12 text-center relative overflow-hidden border-4 border-white/20">
            {/* Animated Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-red-900/50 via-transparent to-red-900/50 animate-pulse"></div>

            <div className="relative z-10">
              {/* Spinner Animation */}
              <div className="w-32 h-32 mx-auto mb-8 relative">
                <div className="absolute inset-0 border-8 border-white/10 rounded-full"></div>
                <div className="absolute inset-0 border-8 border-white rounded-full border-t-transparent animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center text-5xl animate-bounce">
                  💾
                </div>
              </div>

              {/* Title */}
              <h3 className="text-3xl font-black text-white mb-3 uppercase tracking-tighter animate-pulse">
                Salvando Dados...
              </h3>

              {/* Subtitle */}
              <p className="text-red-100 font-bold text-lg mb-8">
                Aguarde enquanto finalizamos o atendimento
              </p>

              {/* Progress Bar */}
              <div className="w-full bg-white/20 rounded-full h-3 mb-6 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-white to-red-300 rounded-full animate-[progress_10s_linear]"></div>
              </div>

              {/* Loading Steps */}
              <div className="space-y-2 text-sm font-bold text-red-200/80">
                <div className="flex items-center justify-center gap-2 animate-pulse">
                  <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                  <span>Salvando relatório de atendimento</span>
                </div>
                <div className="flex items-center justify-center gap-2 animate-pulse animation-delay-200">
                  <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                  <span>Registrando sinais vitais</span>
                </div>
                <div className="flex items-center justify-center gap-2 animate-pulse animation-delay-400">
                  <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                  <span>Finalizando contrarregulação</span>
                </div>
              </div>


            </div>
          </div>
        </div>
      )}

      {/* Modal de Viatura Disponível */}
      {showUnitAvailableModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-emerald-600/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl p-12 text-center animate-bounce border-8 border-emerald-500">
            <div className="w-32 h-32 bg-emerald-100 rounded-full flex items-center justify-center text-7xl mx-auto mb-8 shadow-lg animate-pulse">🚑</div>
            <h3 className="text-4xl font-black text-emerald-600 mb-4 uppercase tracking-tighter">Viatura Disponível!</h3>
            <p className="text-slate-600 font-bold text-xl mb-2">Atendimento Concluído</p>
            <p className="text-emerald-600 font-black text-2xl uppercase tracking-widest">{unitData.plate}</p>
          </div>
        </div>
      )}

      {/* Modal de Assinatura Eletrônica */}
      {showSignatureModal && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoo m-in-95">
            <div className="bg-purple-600 p-6 text-white flex justify-between items-center">
              <h3 className="text-xl font-black uppercase tracking-tight">✍️ Assinatura Eletrônica</h3>
              <button
                onClick={() => setShowSignatureModal(false)}
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center transition-all"
              >
                ✕
              </button>
            </div>
            <div className="p-8 space-y-6">
              <p className="text-sm font-bold text-slate-600 text-center">
                Desenhe sua assinatura abaixo usando o mouse ou o dedo (em dispositivos touch)
              </p>
              <div className="relative">
                <canvas
                  ref={signatureCanvasRef}
                  width={600}
                  height={200}
                  className="w-full border-2 border-purple-300 rounded-2xl bg-white cursor-crosshair touch-none"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-200 text-xs font-bold pointer-events-none select-none">
                  Assine aqui
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={clearSignature}
                  className="flex-1 bg-slate-100 text-slate-700 py-3 rounded-xl font-black uppercase text-sm tracking-widest hover:bg-slate-200 transition-all"
                >
                  🗑️ Limpar
                </button>
                <button
                  onClick={saveSignature}
                  className="flex-2 bg-purple-600 text-white py-3 px-8 rounded-xl font-black uppercase text-sm tracking-widest hover:bg-purple-700 transition-all shadow-lg shadow-purple-200"
                >
                  ✅ Salvar Assinatura
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Welcome Back Modal */}
      {showWelcomeBackModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl p-8 text-center animate-in zoom-in-95 border-4 border-emerald-100">
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center text-4xl mx-auto mb-6 shadow-sm">👋</div>
            <h3 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-tight">Bem-vindo de volta!</h3>
            <p className="text-slate-500 font-bold text-sm mb-6">
              Que bom ter <span className="text-emerald-600">{user?.nome}</span> e a viatura <span className="text-emerald-600">{unitData.plate}</span> operando novamente.
            </p>
            <button
              onClick={() => setShowWelcomeBackModal(false)}
              className="w-full bg-emerald-600 text-white py-4 rounded-xl font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {/* Modal de Ações Pós-Aceite */}
      {showActionModal && activeMission && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-[3.5rem] shadow-2xl p-10 text-center border-8 border-emerald-500 animate-in zoom-in-95 duration-300 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-3 bg-emerald-500"></div>

            <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner">✅</div>

            <h2 className="text-3xl font-black text-slate-800 uppercase tracking-tighter mb-2">Ocorrência Aceita!</h2>
            <p className="text-slate-500 font-bold mb-10 uppercase tracking-widest text-sm">Selecione o próximo passo</p>

            <div className="w-full max-w-sm mx-auto">
              {!mapClicked ? (
                <button
                  onClick={() => setShowMapSelection(true)}
                  className="w-full flex flex-col items-center gap-6 p-10 bg-gradient-to-br from-blue-600 to-blue-700 rounded-[3rem] shadow-xl shadow-blue-300 hover:shadow-2xl hover:scale-[1.02] active:scale-95 transition-all border-4 border-white/20"
                >
                  <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center text-5xl backdrop-blur-sm shadow-inner">🗺️</div>
                  <div className="flex flex-col items-center">
                    <span className="font-black text-white text-2xl uppercase tracking-widest">ABRIR MAPA</span>
                    <span className="text-blue-100 font-bold text-sm uppercase tracking-wide mt-2">Iniciar Navegação GPS</span>
                  </div>
                </button>
              ) : (
                activeMission.status !== 'VTR NO QTH' ? (
                  <button
                    onClick={handleArrival}
                    className="w-full flex flex-col items-center gap-6 p-10 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-[3rem] shadow-xl shadow-emerald-300 hover:shadow-2xl hover:scale-[1.02] active:scale-95 transition-all border-4 border-white/20 animate-in zoom-in duration-300"
                  >
                    <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center text-5xl backdrop-blur-sm shadow-inner">📍</div>
                    <div className="flex flex-col items-center">
                      <span className="font-black text-white text-2xl uppercase tracking-widest">DAR CHEGADA</span>
                      <span className="text-emerald-100 font-bold text-sm uppercase tracking-wide mt-2">Confirmar Chegada no Local</span>
                    </div>
                  </button>
                ) : (
                  <div className="w-full flex flex-col items-center gap-6 p-10 bg-slate-800 text-white rounded-[3rem] shadow-xl border-4 border-slate-700">
                    <div className="w-24 h-24 bg-emerald-500/20 rounded-full flex items-center justify-center text-5xl text-emerald-500 border-4 border-emerald-500/30">✅</div>
                    <div className="flex flex-col items-center">
                      <span className="font-black text-2xl uppercase tracking-widest">NO LOCAL</span>
                      <span className="text-slate-400 font-bold text-sm uppercase tracking-wide mt-2">Viatura Posicionada</span>
                    </div>
                  </div>
                )
              )}
            </div>

            {showMapSelection && (
              <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/40 backdrop-blur-md animate-in fade-in">
                <div className="bg-white rounded-[3rem] p-8 shadow-2xl border-4 border-blue-100 w-full max-w-sm animate-in zoom-in-95">
                  <h3 className="text-lg font-black uppercase text-slate-800 mb-6 tracking-tight">Escolha o Navegador</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => openExternalMap('google')}
                      className="flex flex-col items-center gap-3 p-6 bg-slate-50 rounded-3xl border-2 border-slate-100 hover:border-emerald-500 hover:bg-emerald-50 transition-all"
                    >
                      <svg className="w-12 h-12 drop-shadow-sm" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                        <path fill="#EA4335" d="M24 4c-7.73 0-14 6.27-14 14 0 10.5 14 26 14 26s14-15.5 14-26c0-7.73-6.27-14-14-14zm0 19c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/>
                        <circle fill="#FFF" cx="24" cy="18" r="5"/>
                      </svg>
                      <span className="font-black text-[10px] uppercase">Google Maps</span>
                    </button>
                    <button
                      onClick={() => openExternalMap('waze')}
                      className="flex flex-col items-center gap-3 p-6 bg-slate-50 rounded-3xl border-2 border-slate-100 hover:border-blue-500 hover:bg-blue-50 transition-all"
                    >
                      <svg className="w-12 h-12 drop-shadow-sm" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                        <path fill="#33CCFF" d="M40 20c0 11-9 20-20 20S0 31 0 20 9 0 20 0s20 9 20 20z"/>
                        <circle fill="#FFF" cx="14" cy="18" r="4"/>
                        <circle fill="#FFF" cx="26" cy="18" r="4"/>
                        <path fill="none" stroke="#FFF" strokeWidth="3" strokeLinecap="round" d="M16 28s2 3 4 3 4-3 4-3"/>
                        <circle fill="#333" cx="38" cy="36" r="6"/>
                        <circle fill="#333" cx="10" cy="36" r="6"/>
                      </svg>
                      <span className="font-black text-[10px] uppercase">Waze</span>
                    </button>
                  </div>
                  <button
                    onClick={() => setShowMapSelection(false)}
                    className="mt-6 w-full py-4 text-slate-400 font-black uppercase text-[10px] tracking-widest hover:text-slate-600"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => setShowActionModal(false)}
              className="mt-10 text-slate-400 font-black uppercase text-[10px] tracking-[0.3em] hover:text-red-500 transition-colors"
            >
              Fechar Painel
            </button>
          </div>
        </div>
      )}

      {/* Áudio da Sirene - Mesmo do Médico */}
      <audio
        ref={sirenAudioRef}
        src="https://www.myinstants.com/media/sounds/campainha-do-roda-roda.mp3"
        preload="auto"
        loop
      />
      <InactivityOverlay />

      {/* Modal de Notificação QTA */}
      {showQTAModal && qtaData && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl p-10 text-center border-8 border-orange-500 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-orange-500 animate-pulse"></div>
            
            <div className="w-24 h-24 bg-orange-100 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner animate-bounce">
              🛑
            </div>
            
            <h3 className="text-3xl font-black text-slate-800 mb-2 uppercase tracking-tighter">
              ORDEM DE QTA
            </h3>
            
            <p className="text-orange-600 font-black text-sm uppercase tracking-[0.2em] mb-6">
              Cancelamento de Ocorrência
            </p>

            <div className="bg-slate-50 p-6 rounded-3xl border-2 border-slate-100 mb-8">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Mensagem do Rádio</p>
              <p className="text-xl font-black text-slate-700 leading-tight">
                {qtaData.message || `OCORRÊNCIA #${qtaData.occurrenceId} CANCELADA`}
              </p>
            </div>

            <button
              onClick={() => {
                setShowQTAModal(false);
                stopSiren();
              }}
              className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm hover:bg-black transition-all shadow-xl active:scale-[0.98]"
            >
              Ciente / Retornar à Base
            </button>
          </div>
        </div>
      )}

      {/* Modal de Conflito de Telefone */}
      {showPhoneConflictModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl p-10 text-center border-8 border-red-500 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-red-500 animate-pulse"></div>
            
            <div className="w-24 h-24 bg-red-100 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner">
              📞
            </div>
            
            <h3 className="text-3xl font-black text-slate-800 mb-4 uppercase tracking-tighter">
              TELEFONE JÁ CADASTRADO
            </h3>
            
            <div className="bg-slate-50 p-6 rounded-3xl border-2 border-slate-100 mb-8">
              <p className="text-lg font-bold text-slate-700 leading-tight">
                {phoneConflictMessage}
              </p>
            </div>

            <button
              onClick={() => {
                setShowPhoneConflictModal(false);
                // Focar no campo de telefone principal após fechar o modal
                setTimeout(() => {
                  const phoneInput = document.querySelector('input[placeholder*="Principal"]') as HTMLInputElement;
                  phoneInput?.focus();
                }, 100);
              }}
              className="w-full bg-red-600 text-white py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm hover:bg-red-700 transition-all shadow-xl active:scale-[0.98]"
            >
              ENTENDIDO - CORRIGIR
            </button>
          </div>
        </div>
      )}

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
    </DashboardWithChat>
  );
};

export default DriverDashboard;
