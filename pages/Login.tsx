
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const selectedRole = location.state?.selectedRole as UserRole || UserRole.ATENDENTE;
  const isDarkTheme = selectedRole === UserRole.ADMIN;

  const [matricula, setMatricula] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const [matriculaWarning, setMatriculaWarning] = useState(false);
  const matriculaTimeoutRef = useRef<number | null>(null);

  const matriculaRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    matriculaRef.current?.focus();

    // Default Admin User Injection (For demo/testing)
    if (selectedRole === UserRole.ADMIN) {
        const usersStr = localStorage.getItem('samu_users_db') || '[]';
        const users = JSON.parse(usersStr);
        const adminExists = users.some((u: any) => u.role === UserRole.ADMIN);
        if (!adminExists) {
            const defaultAdmin = {
                id: 'admin-001',
                matricula: '9999',
                password: 'admin',
                nome: 'Administrador Sistema',
                role: UserRole.ADMIN
            };
            users.push(defaultAdmin);
            localStorage.setItem('samu_users_db', JSON.stringify(users));
            console.log("Admin padrão criado: 9999 / admin");
        }
    }

    const saved = localStorage.getItem('samu_remembered_auth');
    if (saved) {
      try {
        const { matricula: savedMat, password: savedPass, role: savedRole } = JSON.parse(saved);
        if (savedRole === selectedRole) {
          setMatricula(savedMat);
          setPassword(savedPass);
          setRememberMe(true);
        }
      } catch (e) {
        console.error("Erro ao carregar credenciais salvas");
      }
    }

    return () => {
      if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current);
    };
  }, [selectedRole]);

  const handleMatriculaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === '' || /^\d+$/.test(value)) {
      setMatricula(value);
      setMatriculaWarning(false);
      if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current);
    } else {
      setMatriculaWarning(true);
      if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current);
      matriculaTimeoutRef.current = window.setTimeout(() => setMatriculaWarning(false), 3000);
    }
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length <= 6) {
      setPassword(value);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();

    if (matricula === '') {
      setError('Por favor, informe a matrícula.');
      return;
    }

    const usersStr = localStorage.getItem('samu_users_db') || '[]';
    const users = JSON.parse(usersStr);
    const user = users.find((u: any) =>
      u.matricula === matricula &&
      u.password === password &&
      u.role === selectedRole
    );

    if (user) {
      if (rememberMe) {
        localStorage.setItem('samu_remembered_auth', JSON.stringify({ matricula, password, role: selectedRole }));
      } else {
        localStorage.removeItem('samu_remembered_auth');
      }
      login(user);
      navigate('/dashboard');
    } else {
      setError('Credenciais incorretas ou não cadastradas.');
      setTimeout(() => setError(''), 4000);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, nextRef?: React.RefObject<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (nextRef && nextRef.current) {
        nextRef.current.focus();
      } else {
        handleSubmit();
      }
    }
  };

  return (
    <div className={`h-screen flex flex-col lg:items-center lg:justify-center lg:p-4 relative overflow-hidden transition-colors duration-500 ${isDarkTheme ? 'bg-slate-900' : 'bg-white lg:bg-[#990000]'}`}>
      {/* Desktop Background Elements */}
      <div className="hidden lg:block absolute top-0 left-0 w-full h-full pointer-events-none opacity-20">
        <div className={`absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full blur-[100px] ${isDarkTheme ? 'bg-red-900' : 'bg-white'}`}></div>
        <div className={`absolute bottom-[-10%] left-[-10%] w-[300px] h-[300px] rounded-full blur-[80px] ${isDarkTheme ? 'bg-slate-700' : 'bg-black'}`}></div>
      </div>

      {/* Mobile Top Section */}
      <div className={`lg:hidden h-[35vh] rounded-b-[3rem] flex flex-col items-center justify-center relative shadow-2xl shrink-0 ${isDarkTheme ? 'bg-slate-800' : 'bg-gradient-to-b from-[#990000] to-[#800000]'}`}>
        <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="w-24 h-24 p-2">
          <img src="/Samu192.png" alt="SAMU 192" className="w-full h-full object-contain drop-shadow-2xl" />
        </div>
        
        {/* Branding text directly below logo */}
        <div className="mt-2 text-center space-y-1">
          {isDarkTheme ? (
            <h1 className="text-2xl font-black text-white tracking-tight uppercase">Acesso Administrativo</h1>
          ) : (
            <>
              <h1 className="text-3xl font-black text-white tracking-tight">SAMU 192 <span className="font-light">Digital</span></h1>
              <p className="text-white/60 text-[10px] font-bold uppercase tracking-[0.2em]">SAMU 192 Digital Gestão de Emergências</p>
            </>
          )}
        </div>

        <div className="mt-4 text-center">
          <span className={`px-3 py-1 text-white rounded-full text-[9px] font-black uppercase tracking-[0.2em] inline-block border border-white/20 ${isDarkTheme ? 'bg-red-600' : 'bg-white/10'}`}>
            {selectedRole}
          </span>
        </div>
      </div>

      <div className={`w-full lg:max-w-md lg:rounded-[2.5rem] lg:shadow-[0_40px_80px_-15px_rgba(0,0,0,0.6)] overflow-y-auto lg:overflow-hidden relative z-10 lg:border flex flex-col flex-1 ${isDarkTheme ? 'bg-slate-800 lg:border-slate-700' : 'bg-white lg:border-white/20'}`}>
        <div className="p-8 lg:p-10 flex flex-col justify-center">
          <div className="hidden lg:flex flex-col items-center text-center mb-10">
            <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] mb-4 border shadow-sm ${isDarkTheme ? 'bg-slate-900 text-white border-slate-700' : 'bg-red-50 text-red-600 border-red-100'}`}>
              {selectedRole}
            </span>
            <h1 className={`text-3xl font-black tracking-tight leading-tight ${isDarkTheme ? 'text-white' : 'text-slate-900'}`}>{isDarkTheme ? 'Painel Gestor' : 'Acesso ao Sistema'}</h1>
            <p className={`text-sm font-bold ${isDarkTheme ? 'text-slate-400' : 'text-slate-400'}`}>Portal Operacional SAMU 192</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 lg:space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Matrícula Profissional</label>
              <div className="relative group">
                <div className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${matriculaWarning ? 'text-red-700' : 'text-[#990000]'}`}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
                  </svg>
                </div>
                <input
                  ref={matriculaRef}
                  type="text"
                  required
                  className={`w-full pl-12 pr-12 py-4 rounded-2xl bg-slate-50 border-2 focus:bg-white outline-none transition-all font-bold text-slate-800 text-sm placeholder:text-slate-300 shadow-inner ${matriculaWarning ? 'border-red-500 animate-shake' : 'border-slate-200 focus:border-[#990000]'}`}
                  placeholder="Seu ID funcional"
                  value={matricula}
                  onChange={handleMatriculaChange}
                  onKeyDown={(e) => handleKeyDown(e, passwordRef)}
                />
                {matricula && (
                  <button
                    type="button"
                    onClick={() => { setMatricula(''); setMatriculaWarning(false); if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current); }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-200 text-slate-500 hover:bg-red-100 hover:text-red-600 transition-all text-[10px] font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
              {matriculaWarning && (
                <p className="text-[10px] font-black text-[#990000] uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">Aceita apenas números</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Senha de Acesso</label>
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#990000] group-focus-within:text-red-700 transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <input
                  ref={passwordRef}
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="w-full pl-12 pr-20 py-4 rounded-2xl bg-slate-50 border-2 border-slate-200 focus:border-[#990000] focus:bg-white outline-none transition-all font-bold text-slate-800 text-sm placeholder:text-slate-300 shadow-inner"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  onKeyDown={(e) => handleKeyDown(e)}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                  {password && (
                    <button
                      type="button"
                      onClick={() => setPassword('')}
                      className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-200 text-slate-500 hover:bg-red-100 hover:text-red-600 transition-all text-[10px] font-bold"
                    >
                      ✕
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1.5 text-slate-400 hover:text-[#990000] transition-colors"
                  >
                    {showPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1-5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-2 border-slate-300 text-[#990000] focus:ring-[#990000] transition-all cursor-pointer"
                />
                <span className="text-[11px] font-bold text-slate-500 group-hover:text-slate-700 transition-colors">Manter conectado</span>
              </label>
              <button type="button" className={`text-[11px] font-black ${isDarkTheme ? 'text-white' : 'text-[#990000]'} hover:underline`}>Recuperar Senha</button>
            </div>

            {error && (
              <div className="bg-red-50 text-[#990000] p-4 rounded-2xl text-[10px] font-black text-center border-2 border-red-100 animate-shake shadow-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-16 bg-[#990000] text-white font-black rounded-2xl shadow-xl shadow-red-900/20 hover:bg-[#800000] active:scale-[0.98] transition-all text-sm uppercase tracking-widest mt-2"
            >
              ENTRAR NO SISTEMA
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col items-center gap-4">
            <button
              onClick={() => navigate('/register', { state: { selectedRole } })}
              className={`${isDarkTheme ? 'text-white' : 'text-[#990000]'} font-black text-xs hover:underline uppercase tracking-tight`}
            >
              Não possui cadastro? Registre-se
            </button>
            <button
              onClick={() => navigate('/')}
              className="text-[11px] font-bold text-gray-600 hover:text-gray-900 uppercase tracking-[0.2em] transition-colors"
            >
              ← Alterar Perfil de Acesso
            </button>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        .animate-shake { animation: shake 0.3s ease-in-out; }
      `}</style>
    </div>
  );
};

export default Login;
