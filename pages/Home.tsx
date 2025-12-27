
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserRole } from '../types';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [showRoles, setShowRoles] = useState(false);

  // Lock System State
  const [showLockModal, setShowLockModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lockAdmin, setLockAdmin] = useState<any>(null);
  const [lockForm, setLockForm] = useState({ matricula: '', senha: '' });

  useEffect(() => {
    const savedAdmin = localStorage.getItem('samu_lock_admin');
    if (savedAdmin) {
      setLockAdmin(JSON.parse(savedAdmin));
    }
  }, []);

  const handleLockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockAdmin) {
      // Register
      if (lockForm.matricula && lockForm.senha) {
        const newAdmin = { matricula: lockForm.matricula, senha: lockForm.senha };
        localStorage.setItem('samu_lock_admin', JSON.stringify(newAdmin));
        setLockAdmin(newAdmin);
        setLockForm({ matricula: '', senha: '' });
        setShowLockModal(false);
        setShowSuccessModal(true);
      } else {
        alert("Preencha todos os campos.");
      }
    } else {
      // Login
      if (lockForm.matricula === lockAdmin.matricula && lockForm.senha === lockAdmin.senha) {
        alert("Acesso autorizado!");
        setShowLockModal(false);
        setLockForm({ matricula: '', senha: '' });
      } else {
        alert("Matrícula ou senha incorretas.");
      }
    }
  };

  const roles = [
    { role: UserRole.ATENDENTE, icon: '🎧', color: 'bg-amber-500', border: 'border-amber-100', desc: 'Triagem e Recepção de Chamadas' },
    { role: UserRole.MEDICO, icon: '🩺', color: 'bg-rose-500', border: 'border-rose-100', desc: 'Regulação Médica Profissional' },
    { role: UserRole.RADIO_OPERADOR, icon: '📡', color: 'bg-indigo-600', border: 'border-indigo-100', desc: 'Logística e Gestão de Frota' },
    { role: UserRole.MOTORISTA, icon: '🚑', color: 'bg-emerald-600', border: 'border-emerald-100', desc: 'Socorrista e Condutor de Viatura' },
  ];

  const handleRoleSelection = (role: UserRole) => {
    navigate('/login', { state: { selectedRole: role } });
  };

  return (
    <div className="min-h-screen bg-[#990000] lg:bg-[#990000] flex flex-col items-center transition-all duration-700 overflow-x-hidden relative">
      {/* Admin Lock Button - Floating Fixed */}
      <button 
        onClick={() => navigate('/login', { state: { selectedRole: UserRole.ADMIN } })}
        className="fixed top-6 right-6 z-[100] w-12 h-12 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center text-white border border-white/20 transition-all shadow-2xl group active:scale-95"
        title="Acesso Restrito"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 group-hover:rotate-12 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </button>

      {/* Mobile Layout */}
      <div className="flex lg:hidden flex-col w-full min-h-screen bg-white">
        {/* Top Section - Gradient + Logo */}
        <div className="h-[40vh] bg-gradient-to-b from-[#990000] to-[#800000] rounded-b-[3rem] flex flex-col items-center justify-center relative shadow-2xl">
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>

          <div className="w-32 h-32 p-2">
            <img src="/Samu192.png" alt="SAMU 192" className="w-full h-full object-contain drop-shadow-2xl" />
          </div>

          <div className="mt-6 text-center">
            <h1 className="text-3xl font-black text-white tracking-tight">SAMU 192 <span className="font-light">Digital</span></h1>
            <p className="text-white/60 text-xs font-bold uppercase tracking-[0.3em] mt-1">Gestão de Emergências</p>
          </div>
        </div>

        {/* Bottom Section - Content */}
        <div className="flex-1 px-6 py-12 flex flex-col items-center">
          {!showRoles ? (
            <div className="w-full max-w-sm space-y-8">
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-black text-slate-800">Bem-vindo</h2>
                <p className="text-slate-400 text-sm font-medium">Acesse o sistema para iniciar seu plantão operacional.</p>
              </div>

              <button
                onClick={() => setShowRoles(true)}
                className="w-full bg-[#990000] text-white py-5 rounded-2xl font-black text-sm uppercase tracking-[0.2em] shadow-xl shadow-red-900/20 active:scale-95 transition-all"
              >
                ACESSAR SISTEMA
              </button>

              <p className="text-center text-slate-300 text-[10px] font-black uppercase tracking-[0.4em]">Versão 2.0.4 - 2024</p>
            </div>
          ) : (
            <div className="w-full max-w-sm space-y-4">
              <div className="text-center mb-8">
                <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">Selecione seu Perfil</h2>
                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mt-1">Identificação Obrigatória</p>
              </div>

              {roles.map((item, index) => (
                <button
                  key={item.role}
                  onClick={() => handleRoleSelection(item.role)}
                  className={`w-full group bg-slate-50 hover:bg-white p-4 rounded-2xl border-2 border-slate-100 hover:border-[#990000] flex items-center gap-4 transition-all active:scale-[0.98] shadow-sm hover:shadow-md ${item.role !== UserRole.MOTORISTA ? 'hidden' : 'flex'}`}
                >
                  <div className={`w-12 h-12 ${item.color} rounded-xl flex items-center justify-center text-xl shadow-lg group-hover:scale-110 transition-transform`}>
                    {item.icon}
                  </div>
                  <div className="flex-1 text-left">
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">{item.role}</h3>
                    <p className="text-[10px] font-bold text-slate-400 line-clamp-1">{item.desc}</p>
                  </div>
                  <div className="text-slate-300 group-hover:text-[#990000] transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </div>
                </button>
              ))}

              <button
                onClick={() => setShowRoles(false)}
                className="w-full py-4 text-slate-400 font-black text-[10px] uppercase tracking-widest hover:text-slate-600 transition-colors mt-4"
              >
                ← Voltar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Layout */}
      <div className="hidden lg:flex flex-col items-center w-full">
        <div className={`w-full transition-all duration-1000 ease-in-out ${showRoles ? 'pt-24 pb-32' : 'pt-40 pb-20'} px-6 relative overflow-hidden flex flex-col items-center text-center bg-gradient-to-b from-[#990000] to-[#800000]`}>
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>

          <h1 className="text-4xl md:text-7xl font-extrabold text-white mb-4 tracking-tight drop-shadow-sm">
            Portal <span className="font-light">SAMU 192 Digital</span>
          </h1>
          <p className="text-white/80 text-lg md:text-xl font-medium max-w-2xl">
            Sistema Integrado de Gestão de Emergências 192.
          </p>

          {!showRoles && (
            <div className="mt-16">
              <button
                onClick={() => setShowRoles(true)}
                className="group bg-white/10 hover:bg-white text-white/60 hover:text-[#990000] px-16 py-6 rounded-full font-black text-xl uppercase tracking-[0.2em] shadow-2xl hover:scale-105 active:scale-95 transition-all duration-500 border-2 border-slate-300 hover:border-white"
              >
                ACESSAR SISTEMA
              </button>
              <p className="mt-6 text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Autenticação Obrigatória</p>
            </div>
          )}
        </div>

        {showRoles && (
          <div className="max-w-7xl w-full px-6 -mt-16 z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
            {roles.map((item, index) => (
              <button
                key={item.role}
                onClick={() => handleRoleSelection(item.role)}
                style={{ animationDelay: `${index * 100}ms` }}
                className={`group bg-white p-8 rounded-[2.5rem] border-2 ${item.border} shadow-[0_20px_50px_rgba(0,0,0,0.3)] hover:shadow-[0_30px_60px_rgba(0,0,0,0.4)] transition-all duration-500 transform hover:-translate-y-4 flex flex-col items-center text-center relative overflow-hidden flex`}
              >
                <div className={`w-20 h-20 ${item.color} rounded-2xl flex items-center justify-center text-3xl mb-6 shadow-2xl transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3`}>
                  {item.icon}
                </div>

                <h2 className="text-xl font-black text-slate-800 mb-2">{item.role}</h2>
                <p className="text-slate-400 text-xs font-semibold px-4 leading-tight">{item.desc}</p>

                <div className="mt-8 w-full">
                  <span className="inline-block w-full bg-slate-50 text-slate-400 group-hover:bg-[#990000] group-hover:text-white py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-[0.1em] transition-all border border-slate-300 group-hover:border-[#990000] shadow-sm group-hover:shadow-lg">
                    ACESSAR SISTEMA
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <footer className="mt-auto py-10 w-full flex flex-col items-center gap-4 text-white/40 font-bold text-[10px] uppercase tracking-[0.4em]">
        <div className="flex items-center gap-6">
          <span>SAMU 192</span>
          <div className="w-1.5 h-1.5 bg-white/20 rounded-full animate-pulse"></div>
          <span>Ministério da Saúde</span>
        </div>
        <button
          onClick={() => {
            if (window.confirm('ATENÇÃO: Deseja limpar todos os dados do sistema (ocorrências, viaturas, histórico)?\n\nOs cadastros de usuários (logins) SERÃO MANTIDOS.\n\nEsta ação não pode ser desfeita.')) {
              // Lista de chaves para manter (whitelist) ou chaves para remover (blacklist)
              // Blacklist é mais seguro para garantir que logins fiquem
              const keysToRemove = [
                'samu_calls_db',
                'samu_active_units',
                'samu_history',
                'samu_notifications'
              ];

              // Remover chaves específicas
              keysToRemove.forEach(key => localStorage.removeItem(key));

              // Remover sessões de viaturas (chaves dinâmicas)
              Object.keys(localStorage).forEach(key => {
                if (key.startsWith('samu_unit_session_')) {
                  localStorage.removeItem(key);
                }
              });

              alert('Dados do sistema limpos com sucesso! O sistema será recarregado.');
              window.location.reload();
            }
          }}
          className="mt-4 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-lg transition-all text-[8px] hover:text-white"
        >
          [ADMIN] LIMPAR DADOS DO SISTEMA
        </button>
      </footer>

      {/* Lock System Modal */}
      {showLockModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-red-900/95 backdrop-blur-xl p-4 animate-in fade-in duration-300">
          <div className="bg-red-600 rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-white/20 animate-in zoom-in-95 relative">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/30 animate-pulse"></div>
            <div className="bg-red-700 p-8 border-b border-white/10 flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mb-4 shadow-inner text-white animate-pulse">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <h3 className="text-xl font-black uppercase tracking-tight text-white">
                {!lockAdmin ? 'Registrar Administrador' : 'Acesso Restrito'}
              </h3>
              <p className="text-xs font-bold text-red-100 mt-2 uppercase tracking-widest">
                {!lockAdmin ? 'Configure sua credencial de acesso' : 'Insira sua matrícula e senha'}
              </p>
            </div>

            <form onSubmit={handleLockSubmit} className="p-8 space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-red-100 uppercase tracking-widest ml-1">Matrícula</label>
                <input 
                  type="text" 
                  required
                  value={lockForm.matricula}
                  onChange={(e) => setLockForm({...lockForm, matricula: e.target.value})}
                  className="w-full p-4 rounded-xl border-2 border-white/10 font-bold text-white outline-none focus:border-white transition-all bg-red-700/50 placeholder:text-white/30"
                  placeholder="000000"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-red-100 uppercase tracking-widest ml-1">Senha</label>
                <input 
                  type="password" 
                  required
                  value={lockForm.senha}
                  onChange={(e) => setLockForm({...lockForm, senha: e.target.value})}
                  className="w-full p-4 rounded-xl border-2 border-white/10 font-bold text-white outline-none focus:border-white transition-all bg-red-700/50 placeholder:text-white/30"
                  placeholder="••••••••"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  type="button"
                  onClick={() => {
                    setShowLockModal(false);
                    setLockForm({ matricula: '', senha: '' });
                  }}
                  className="flex-1 bg-white/10 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-white/20 transition-all border border-white/10"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="flex-1 bg-white text-red-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl hover:bg-red-50 active:scale-95 transition-all"
                >
                  {!lockAdmin ? 'Registrar' : 'Entrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-red-900/95 backdrop-blur-xl p-4 animate-in fade-in duration-300">
          <div className="bg-red-600 rounded-[2.5rem] overflow-hidden max-w-sm w-full shadow-2xl border-4 border-white/20 animate-in zoom-in-95 p-8 flex flex-col items-center text-center relative">
            <div className="absolute top-0 left-0 w-full h-2 bg-white/30 animate-pulse"></div>
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center text-4xl mb-6 shadow-inner text-white animate-bounce">
              ✓
            </div>
            <h3 className="text-xl font-black uppercase tracking-tight text-white">
              Sucesso!
            </h3>
            <p className="text-sm font-bold text-red-100 mt-2 uppercase tracking-widest leading-relaxed">
              Administrador de Bloqueio registrado com sucesso!
            </p>
            <button 
              onClick={() => setShowSuccessModal(false)}
              className="mt-8 w-full bg-white text-red-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl hover:bg-red-50 active:scale-95 transition-all"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;
