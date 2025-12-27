import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { UserRole } from '../../types';

interface CallRecord {
  id: string;
  solicitante: string;
  telefone: string;
  endereco: string;
  motivo: string;
  observacoes: string;
  status: 'Pendente' | 'Em Regulação' | 'Despachado' | 'Realizado';
  timestamp: string; // HH:mm
  date: string; // YYYY-MM-DD
  tipoServico?: 'Atendimento' | 'Transporte';
  assignedUnitId?: string;
  assignedUnitType?: string;
  medicalClassification?: any;
  transportDetails?: any;
  fastTrack?: boolean;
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
  attendantTime?: string;
  doctorTime?: string;
  radioTime?: string;
  driverTime?: string;
}

const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'stats' | 'reports' | 'management'>('stats');
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    // Clock
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Load Calls
    const loadCalls = () => {
      const saved = localStorage.getItem('samu_calls_db');
      if (saved) {
        setCalls(JSON.parse(saved));
      }
    };
    loadCalls();
    // Poll for updates
    const interval = setInterval(loadCalls, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleLogout = () => {
    logout();
  };

  const timeToSeconds = (timeStr: string | undefined) => {
    if (!timeStr) return 0;
    const [h, m, s] = timeStr.split(':').map(Number);
    return (h * 3600) + (m * 60) + (s || 0);
  };

  const secondsToTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const calculateTotalTime = (call: CallRecord) => {
    const totalSeconds = timeToSeconds(call.attendantTime) + 
                         timeToSeconds(call.doctorTime) + 
                         timeToSeconds(call.radioTime) + 
                         timeToSeconds(call.driverTime);
    return secondsToTime(totalSeconds);
  };

  // --- STATISTICS LOGIC ---
  const getStatistics = () => {
    const total = calls.length;
    
    // Periodos
    const periods = {
      morning: calls.filter(c => {
        const hour = parseInt(c.timestamp.split(':')[0]);
        return hour >= 6 && hour < 12;
      }).length,
      afternoon: calls.filter(c => {
        const hour = parseInt(c.timestamp.split(':')[0]);
        return hour >= 12 && hour < 18;
      }).length,
      night: calls.filter(c => {
        const hour = parseInt(c.timestamp.split(':')[0]);
        return hour >= 18 || hour < 6;
      }).length
    };

    // Tipos
    const types = {
      clinical: calls.filter(c => c.medicalClassification?.natureza?.toLowerCase().includes('clínico')).length,
      trauma: calls.filter(c => c.medicalClassification?.natureza?.toLowerCase().includes('trauma')).length,
      transport: calls.filter(c => c.tipoServico === 'Transporte').length,
      others: calls.filter(c => !c.medicalClassification?.natureza?.toLowerCase().includes('clínico') && !c.medicalClassification?.natureza?.toLowerCase().includes('trauma') && c.tipoServico !== 'Transporte').length
    };

    // Real Averages
    const completedCalls = calls.filter(c => c.status === 'Realizado');
    
    const getAvg = (field: keyof CallRecord) => {
      const valid = calls.filter(c => c[field] && typeof c[field] === 'string');
      if (valid.length === 0) return "00:00:00";
      const totalSec = valid.reduce((acc, c) => acc + timeToSeconds(c[field] as string), 0);
      return secondsToTime(Math.floor(totalSec / valid.length));
    };

    const avgTimes = {
      attendant: getAvg('attendantTime'),
      doctor: getAvg('doctorTime'),
      radio: getAvg('radioTime'),
      driver_acceptance: getAvg('driverTime'),
      total: completedCalls.length > 0 
        ? secondsToTime(Math.floor(completedCalls.reduce((acc, c) => acc + timeToSeconds(calculateTotalTime(c)), 0) / completedCalls.length))
        : "00:00:00"
    };

    return { total, periods, types, avgTimes };
  };

  const [expandedAddressIds, setExpandedAddressIds] = useState<Set<string>>(new Set());
    const [contactModalOpen, setContactModalOpen] = useState(false);
    const [selectedCallForContact, setSelectedCallForContact] = useState<CallRecord | null>(null);

  const toggleAddressExpand = (id: string) => {
    const newSet = new Set(expandedAddressIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setExpandedAddressIds(newSet);
  };

  const stats = getStatistics();

  // --- REPORT FILTERS ---
  const [reportFilters, setReportFilters] = useState({
    startDate: '',
    endDate: '',
    unit: '',
    user: ''
  });

  const getFilteredCalls = () => {
    return calls.filter(c => {
      const matchDate = (!reportFilters.startDate || c.date >= reportFilters.startDate) &&
                        (!reportFilters.endDate || c.date <= reportFilters.endDate);
      const matchUnit = !reportFilters.unit || c.assignedUnitId === reportFilters.unit;
      // User filter would require tracking who created the call, which we might not have fully implemented, skipping for now or matching generic
      return matchDate && matchUnit;
    });
  };

  const handleExport = (type: 'pdf' | 'excel') => {
    if (type === 'excel') {
      const filtered = getFilteredCalls();
      const csvContent = "data:text/csv;charset=utf-8," 
        + "ID,Data,Hora,Status,Solicitante,Motivo,Endereco,T. Atendente,T. Medico,T. Radio,T. Motorista,T. Total\n"
        + filtered.map(c => `${c.id},${c.date},${c.timestamp},${c.status},"${c.solicitante}","${c.motivo}","${c.endereco}",${c.attendantTime || ''},${c.doctorTime || ''},${c.radioTime || ''},${c.driverTime || ''},${calculateTotalTime(c)}`).join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `relatorio_samu_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      setPrintTarget('report');
      setShowPrintModal(true);
    }
  };

  const handlePrintSingle = (call: CallRecord) => {
    setSelectedCallForPrint(call);
    setPrintTarget('single');
    setShowPrintModal(true);
  };

  // --- MANAGEMENT ---
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'view' | 'edit'>('list');

  // --- PRINT MODAL ---
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printTarget, setPrintTarget] = useState<'report' | 'single'>('report');
  const [selectedCallForPrint, setSelectedCallForPrint] = useState<CallRecord | null>(null);
  const [isVisualizing, setIsVisualizing] = useState(false);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans print:bg-white">
      {/* Header - Hidden in Print */}
      <header className="bg-slate-900 text-white px-8 py-4 flex justify-between items-center print:hidden">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-black tracking-tight">SAMU 192 <span className="text-red-500">ADMIN</span></h1>
          <div className="hidden md:flex items-center gap-3 bg-slate-800 px-4 py-1 rounded-full border border-slate-700">
             <span className="text-xs font-bold text-slate-300">
                {currentTime.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
             </span>
             <span className="text-xs font-bold text-slate-300">
                {currentTime.toLocaleTimeString('pt-BR')}
             </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
            <span className="text-xs font-bold uppercase text-slate-400">{user?.nome}</span>
            <button onClick={handleLogout} className="text-xs font-black bg-red-600 text-white hover:bg-red-700 px-4 py-2 rounded-lg transition-all">SAIR</button>
        </div>
      </header>

      {/* Tabs - Hidden in Print */}
      <div className="bg-white border-b border-slate-200 px-8 py-2 flex gap-4 print:hidden">
        <button 
            onClick={() => setActiveTab('stats')}
            className={`px-4 py-2 text-sm font-bold uppercase tracking-wider rounded-lg transition-all ${activeTab === 'stats' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
        >
            Estatísticas
        </button>
        <button 
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 text-sm font-bold uppercase tracking-wider rounded-lg transition-all ${activeTab === 'reports' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
        >
            Relatórios
        </button>
        <button 
            onClick={() => setActiveTab('management')}
            className={`px-4 py-2 text-sm font-bold uppercase tracking-wider rounded-lg transition-all ${activeTab === 'management' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
        >
            Gerenciar Ocorrências
        </button>
      </div>

      <main className="flex-1 p-8 overflow-y-auto print:p-0 print:overflow-visible">
        
        {/* STATISTICS TAB */}
        {activeTab === 'stats' && (
            <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border-l-4 border-blue-500">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Total Ocorrências</p>
                        <p className="text-4xl font-black text-slate-800">{stats.total}</p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border-l-4 border-orange-500">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Período Manhã</p>
                        <p className="text-4xl font-black text-slate-800">{stats.periods.morning}</p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border-l-4 border-yellow-500">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Período Tarde</p>
                        <p className="text-4xl font-black text-slate-800">{stats.periods.afternoon}</p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border-l-4 border-indigo-500">
                        <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Período Noite/Madrugada</p>
                        <p className="text-4xl font-black text-slate-800">{stats.periods.night}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Types Chart (Visual Representation) */}
                    <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                        <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight mb-6 flex items-center gap-2">
                            <span className="w-2 h-6 bg-slate-900 rounded-full"></span>
                            Tipos de Ocorrência
                        </h3>
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm font-bold text-slate-600">
                                    <span>Clínico</span>
                                    <span>{stats.types.clinical}</span>
                                </div>
                                <div className="h-4 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(stats.types.clinical / stats.total) * 100}%` }}></div>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm font-bold text-slate-600">
                                    <span>Trauma</span>
                                    <span>{stats.types.trauma}</span>
                                </div>
                                <div className="h-4 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-red-500 rounded-full" style={{ width: `${(stats.types.trauma / stats.total) * 100}%` }}></div>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm font-bold text-slate-600">
                                    <span>Transporte</span>
                                    <span>{stats.types.transport}</span>
                                </div>
                                <div className="h-4 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-green-500 rounded-full" style={{ width: `${(stats.types.transport / stats.total) * 100}%` }}></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Timings */}
                    <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                        <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight mb-6 flex items-center gap-2">
                            <span className="w-2 h-6 bg-slate-900 rounded-full"></span>
                            Tempos Médios de Resposta
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Atendente</p>
                                <p className="text-xl font-black text-slate-700">{stats.avgTimes.attendant}</p>
                            </div>
                            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Médico</p>
                                <p className="text-xl font-black text-slate-700">{stats.avgTimes.doctor}</p>
                            </div>
                            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Rádio Operador</p>
                                <p className="text-xl font-black text-slate-700">{stats.avgTimes.radio}</p>
                            </div>
                            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Aceite Socorrista</p>
                                <p className="text-xl font-black text-slate-700">{stats.avgTimes.driver_acceptance}</p>
                            </div>
                            <div className="col-span-2 p-4 bg-slate-900 rounded-2xl border border-slate-800">
                                <p className="text-[10px] font-black uppercase text-slate-400 mb-1">Tempo Total (Início ao Fim)</p>
                                <p className="text-2xl font-black text-white">{stats.avgTimes.total}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* REPORTS TAB */}
        {activeTab === 'reports' && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-wrap gap-4 items-end">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data Início</label>
                        <input type="date" value={reportFilters.startDate} onChange={e => setReportFilters({...reportFilters, startDate: e.target.value})} className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold" />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data Fim</label>
                        <input type="date" value={reportFilters.endDate} onChange={e => setReportFilters({...reportFilters, endDate: e.target.value})} className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold" />
                    </div>
                    <div className="ml-auto flex gap-2">
                        <button onClick={() => handleExport('excel')} className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-green-200">
                            <span>📊</span> Exportar Excel
                        </button>
                        <button onClick={() => handleExport('pdf')} className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-red-200">
                            <span>📄</span> Imprimir / PDF
                        </button>
                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:shadow-none print:border-0">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-500 font-black uppercase text-xs">
                            <tr>
                                <th className="px-6 py-4">ID</th>
                                <th className="px-6 py-4">Data/Hora</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4">Solicitante</th>
                                <th className="px-6 py-4">Motivo</th>
                                <th className="px-6 py-4 text-center">T. Atendente</th>
                                <th className="px-6 py-4 text-center">T. Médico</th>
                                <th className="px-6 py-4 text-center">T. Rádio</th>
                                <th className="px-6 py-4 text-center">T. Motorista</th>
                                <th className="px-6 py-4 text-center">T. Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {getFilteredCalls().map(call => (
                                <tr key={call.id} className="hover:bg-slate-50">
                                    <td className="px-6 py-4 font-bold text-slate-700">#{call.id}</td>
                                    <td className="px-6 py-4 font-medium text-slate-600">
                                        {new Date(call.date).toLocaleDateString('pt-BR')} <br/>
                                        <span className="text-xs text-slate-400">{call.timestamp}</span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 rounded-full text-[10px] font-black uppercase ${
                                            call.status === 'Realizado' ? 'bg-green-100 text-green-700' :
                                            call.status === 'Despachado' ? 'bg-blue-100 text-blue-700' :
                                            'bg-orange-100 text-orange-700'
                                        }`}>
                                            {call.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 font-medium text-slate-700">
                                        <div className="flex items-center justify-between group">
                                            <span>{call.solicitante}</span>
                                            <button 
                                                onClick={() => {
                                                    setSelectedCallForContact(call);
                                                    setContactModalOpen(true);
                                                }}
                                                className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                                title="Contatar Solicitante"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                                                </svg>
                                            </button>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 font-medium text-slate-700 max-w-xs truncate">{call.motivo}</td>
                                    <td className="px-6 py-4 text-center text-slate-500 font-mono text-xs">{call.attendantTime || '-'}</td>
                                    <td className="px-6 py-4 text-center text-slate-500 font-mono text-xs">{call.doctorTime || '-'}</td>
                                    <td className="px-6 py-4 text-center text-slate-500 font-mono text-xs">{call.radioTime || '-'}</td>
                                    <td className="px-6 py-4 text-center text-slate-500 font-mono text-xs">{call.driverTime || '-'}</td>
                                    <td className="px-6 py-4 text-center text-slate-800 font-bold font-mono text-xs">{calculateTotalTime(call)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* MANAGEMENT TAB */}
        {activeTab === 'management' && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                {viewMode === 'list' && (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-slate-50 text-slate-500 font-black uppercase text-xs">
                                <tr>
                                    <th className="px-6 py-4">ID</th>
                                    <th className="px-6 py-4">Solicitante</th>
                                    <th className="px-6 py-4">Endereço</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {calls.map(call => (
                                    <tr key={call.id} className="hover:bg-slate-50">
                                        <td className="px-6 py-4 font-bold text-slate-700">#{call.id}</td>
                                        <td className="px-6 py-4 font-medium text-slate-600">
                                            <div className="flex items-center justify-between group">
                                                <span>{call.solicitante}</span>
                                                <button 
                                                    onClick={() => {
                                                        setSelectedCallForContact(call);
                                                        setContactModalOpen(true);
                                                    }}
                                                    className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title="Contatar Solicitante"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l2.27-2.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 font-medium text-slate-600 min-w-[150px]">
                                            <div className="flex items-center gap-2">
                                                <div className={`transition-all duration-300 ${expandedAddressIds.has(call.id) ? 'max-w-none' : 'max-w-[120px] truncate'}`}>
                                                    {call.endereco}
                                                </div>
                                                <button 
                                                    onClick={() => toggleAddressExpand(call.id)}
                                                    className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 transition-all ${expandedAddressIds.has(call.id) ? 'rotate-180 text-blue-600' : 'text-slate-400'}`}
                                                    title={expandedAddressIds.has(call.id) ? "Recolher Endereço" : "Expandir Endereço"}
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="m6 9 6 6 6-6"/>
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2 py-1 rounded-full text-[10px] font-black uppercase ${
                                                call.status === 'Realizado' ? 'bg-green-100 text-green-700' :
                                                'bg-slate-100 text-slate-700'
                                            }`}>
                                                {call.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 flex justify-end gap-2">
                                            <button 
                                                onClick={() => { setSelectedCall(call); setViewMode('view'); }}
                                                className="w-8 h-8 flex items-center justify-center bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-all"
                                                title="Visualizar"
                                            >
                                                👁️
                                            </button>
                                            <button 
                                                onClick={() => { setSelectedCall(call); setViewMode('edit'); }}
                                                className="w-8 h-8 flex items-center justify-center bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg transition-all"
                                                title="Editar"
                                            >
                                                ✏️
                                            </button>
                                            <button 
                                                onClick={() => handlePrintSingle(call)}
                                                className="w-8 h-8 flex items-center justify-center bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-lg transition-all"
                                                title="Imprimir"
                                            >
                                                🖨️
                                            </button>
                                            <button 
                                                onClick={() => {
                                                    const confirmed = window.confirm("Deseja realmente excluir esta ocorrência?");
                                                    if (confirmed) {
                                                        const updated = calls.filter(c => c.id !== call.id);
                                                        setCalls(updated);
                                                        localStorage.setItem('samu_calls_db', JSON.stringify(updated));
                                                    }
                                                }}
                                                className="w-8 h-8 flex items-center justify-center bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-all"
                                                title="Excluir"
                                            >
                                                🗑️
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {viewMode === 'view' && selectedCall && (
                    <div className="w-full max-w-4xl mx-auto rounded-[2.5rem] shadow-2xl flex flex-col bg-white overflow-hidden animate-in zoom-in-95 duration-200 my-8">
                        <div className="bg-slate-50 p-6 flex justify-between items-center border-b border-slate-100">
                          <h2 className="text-lg font-black uppercase tracking-widest text-slate-800 flex items-center gap-3">
                            <span className="text-2xl">📋</span> Dados Ocorrência #{selectedCall.id}
                          </h2>
                          <button onClick={() => setViewMode('list')} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-red-600 transition-all font-bold">✕</button>
                        </div>

                        <div className="p-8 space-y-8 bg-white">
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
                              </div>
                              <div className="md:col-span-2 bg-white p-4 rounded-xl border border-slate-200">
                                <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Observações</p>
                                <p className="text-sm text-slate-600">{selectedCall.observacoes}</p>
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
                            onClick={() => setViewMode('list')}
                            className="w-full bg-slate-200 hover:bg-slate-300 text-slate-700 p-4 rounded-xl font-black uppercase text-xs tracking-widest transition-all"
                          >
                            Fechar
                          </button>
                        </div>
                    </div>
                )}

                {viewMode === 'edit' && selectedCall && (
                     <div className="bg-white p-8 rounded-3xl shadow-lg border border-slate-200 max-w-3xl mx-auto animate-in zoom-in-95">
                        <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
                            <h2 className="text-2xl font-black text-slate-800 uppercase">Editar Ocorrência #{selectedCall.id}</h2>
                            <button onClick={() => setViewMode('list')} className="text-sm font-bold text-slate-500 hover:text-slate-800">CANCELAR</button>
                        </div>
                        <form onSubmit={(e) => {
                            e.preventDefault();
                            const updatedCalls = calls.map(c => c.id === selectedCall.id ? selectedCall : c);
                            setCalls(updatedCalls);
                            localStorage.setItem('samu_calls_db', JSON.stringify(updatedCalls));
                            setViewMode('list');
                            alert('Ocorrência atualizada com sucesso!');
                        }} className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase mb-1">Solicitante</label>
                                <input 
                                    value={selectedCall.solicitante} 
                                    onChange={e => setSelectedCall({...selectedCall, solicitante: e.target.value})}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase mb-1">Nome do Condomínio</label>
                                <input 
                                    value={selectedCall.nomeCondominio || ''} 
                                    onChange={e => setSelectedCall({...selectedCall, nomeCondominio: e.target.value})}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700"
                                    placeholder="Caso seja condomínio"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase mb-1">Endereço</label>
                                <input 
                                    value={selectedCall.endereco} 
                                    onChange={e => setSelectedCall({...selectedCall, endereco: e.target.value})}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase mb-1">Motivo</label>
                                <input 
                                    value={selectedCall.motivo} 
                                    onChange={e => setSelectedCall({...selectedCall, motivo: e.target.value})}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700"
                                />
                            </div>
                            <button type="submit" className="w-full bg-slate-900 text-white font-black uppercase py-4 rounded-xl hover:bg-slate-800 transition-all">
                                Salvar Alterações
                            </button>
                        </form>
                     </div>
                )}
            </div>
        )}

      </main>

      {/* MODAL DE IMPRESSÃO */}
      {/* Modal de Contato */}
      {contactModalOpen && selectedCallForContact && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:hidden">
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
                              <p className="text-blue-100 text-sm">Ocorrência Nº {selectedCallForContact.id}</p>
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
                                    const msg = encodeURIComponent(`Olá ${selectedCallForContact.solicitante}, aqui é do SAMU 192 - Estou entrando em contato sobre a ocorrência aberta Nº ${selectedCallForContact.id}, preciso falar com o solicitante.`);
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

      {showPrintModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/90 backdrop-blur-md p-4 animate-in fade-in">
          <div className="bg-white rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-slate-200 animate-in zoom-in-95 flex flex-col">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🖨️</span>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-widest">Opções de Impressão</h2>
                  <p className="text-[10px] opacity-80 font-bold uppercase">
                    {printTarget === 'report' ? 'Relatório Completo' : `Ocorrência #${selectedCallForPrint?.id}`}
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
                  {printTarget === 'report' ? <PrintLayoutReport calls={getFilteredCalls()} filters={reportFilters} /> : <PrintLayoutSingle call={selectedCallForPrint} />}
               </div>
            </div>
          </div>
        </div>
      )}

      {/* LAYOUT DE IMPRESSÃO (OCULTO NA TELA, VISÍVEL NO PRINT) */}
      <div className="hidden print:block fixed inset-0 bg-white z-[9999]">
        <div className="p-[1cm] w-full max-w-[21cm] mx-auto bg-white min-h-screen">
          {printTarget === 'report' ? <PrintLayoutReport calls={getFilteredCalls()} filters={reportFilters} /> : <PrintLayoutSingle call={selectedCallForPrint} />}
        </div>
      </div>
    </div>
  );
};

// --- COMPONENTES DE LAYOUT DE IMPRESSÃO ---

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

const PrintLayoutReport: React.FC<{ calls: any[], filters: any }> = ({ calls, filters }) => (
  <div>
    <PrintLayoutHeader />
    <div className="mb-8">
      <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight mb-2">Relatório de Ocorrências</h2>
      <div className="flex gap-4 text-[10px] font-black text-slate-500 uppercase">
        <span>Período: {filters.startDate || 'Início'} até {filters.endDate || 'Fim'}</span>
        <span>•</span>
        <span>Total de Registros: {calls.length}</span>
      </div>
    </div>

    <table className="w-full text-[10px] border-collapse">
      <thead>
        <tr className="bg-slate-100 border-b-2 border-slate-900">
          <th className="px-3 py-2 text-left font-black uppercase">ID</th>
          <th className="px-3 py-2 text-left font-black uppercase">Data/Hora</th>
          <th className="px-3 py-2 text-left font-black uppercase">Solicitante</th>
          <th className="px-3 py-2 text-left font-black uppercase">Motivo</th>
          <th className="px-3 py-2 text-left font-black uppercase">Status</th>
          <th className="px-3 py-2 text-left font-black uppercase">Viatura</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {calls.map(call => (
          <tr key={call.id}>
            <td className="px-3 py-3 font-bold">#{call.id.slice(0, 8)}</td>
            <td className="px-3 py-3">{call.date} {call.timestamp}</td>
            <td className="px-3 py-3 font-medium uppercase">{call.solicitante}</td>
            <td className="px-3 py-3">{call.motivo}</td>
            <td className="px-3 py-3 font-bold uppercase">{call.status}</td>
            <td className="px-3 py-3">{call.assignedUnitId || 'N/A'}</td>
          </tr>
        ))}
      </tbody>
    </table>

    <div className="mt-12 pt-8 border-t border-slate-200 flex justify-between items-end">
      <div className="text-[10px] text-slate-400 font-medium italic">
        * Relatório gerado automaticamente pelo sistema de gestão SAMU 192 Digital Gestão de Emergências.
      </div>
      <div className="w-48 border-t-2 border-slate-900 pt-2 text-center">
        <p className="text-[10px] font-black text-slate-900 uppercase">Assinatura do Responsável</p>
      </div>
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

export default AdminDashboard;
