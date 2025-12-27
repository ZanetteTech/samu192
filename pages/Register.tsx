
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { UserRole } from '../types';

const Register: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedRole = location.state?.selectedRole as UserRole || UserRole.ATENDENTE;

  const [formData, setFormData] = useState({
    nome: '',
    matricula: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const [nomeWarning, setNomeWarning] = useState(false);
  const [matriculaWarning, setMatriculaWarning] = useState(false);

  const nomeTimeoutRef = useRef<number | null>(null);
  const matriculaTimeoutRef = useRef<number | null>(null);

  const nomeRef = useRef<HTMLInputElement>(null);
  const matriculaRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const [existingUsers, setExistingUsers] = useState<any[]>([]);
  const [isNewMatricula, setIsNewMatricula] = useState(false);

  useEffect(() => {
    if (isNewMatricula) {
      // Pequeno delay para garantir que o input foi renderizado
      setTimeout(() => matriculaRef.current?.focus(), 100);
    }
  }, [isNewMatricula]);

  useEffect(() => {
    nomeRef.current?.focus();
    const usersStr = localStorage.getItem('samu_users_db') || '[]';
    try {
      const users = JSON.parse(usersStr);
      setExistingUsers(users);
    } catch (e) {
      console.error('Erro ao carregar usuários', e);
    }
    return () => {
      if (nomeTimeoutRef.current) clearTimeout(nomeTimeoutRef.current);
      if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current);
    };
  }, []);

  const handleNomeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase();
    if (value === '' || /^[A-ZÀ-Ÿ\s]+$/.test(value)) {
      setFormData({ ...formData, nome: value });
      setNomeWarning(false);
      if (nomeTimeoutRef.current) clearTimeout(nomeTimeoutRef.current);
    } else {
      setNomeWarning(true);
      if (nomeTimeoutRef.current) clearTimeout(nomeTimeoutRef.current);
      nomeTimeoutRef.current = window.setTimeout(() => setNomeWarning(false), 3000);
    }
  };

  const handleMatriculaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === '' || /^\d+$/.test(value)) {
      setFormData({ ...formData, matricula: value });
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
      setFormData({ ...formData, password: value });
    }
  };

  const handleConfirmPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length <= 6) {
      setFormData({ ...formData, confirmPassword: value });
    }
  };

  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password);
  const hasNumber = /\d/.test(formData.password);
  const passwordInvalida = formData.password.length > 0 && (!hasSpecialChar || !hasNumber);
  const passwordsMatch = formData.password && formData.confirmPassword && formData.password === formData.confirmPassword;

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();

    if (!formData.nome || !formData.matricula || !formData.password) {
      setError('Todos os campos são obrigatórios.');
      return;
    }
    if (formData.password.length > 6) {
      setError('A senha deve ter no máximo 6 dígitos.');
      return;
    }
    if (!hasSpecialChar || !hasNumber) {
      setError('A senha deve conter números e ao menos um caractere especial.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('As senhas digitadas são diferentes.');
      return;
    }

    const usersStr = localStorage.getItem('samu_users_db') || '[]';
    const users = JSON.parse(usersStr);

    if (users.some((u: any) => u.matricula === formData.matricula)) {
      setError('Esta matrícula já está cadastrada no sistema.');
      return;
    }

    const newUser = {
      id: Math.random().toString(36).substr(2, 9),
      nome: formData.nome,
      role: selectedRole,
      matricula: formData.matricula,
      password: formData.password
    };

    users.push(newUser);
    localStorage.setItem('samu_users_db', JSON.stringify(users));

    navigate('/login', { state: { selectedRole } });
  };

  const clearField = (field: keyof typeof formData) => {
    setFormData({ ...formData, [field]: '' });
    if (field === 'nome') {
      setNomeWarning(false);
      if (nomeTimeoutRef.current) clearTimeout(nomeTimeoutRef.current);
    }
    if (field === 'matricula') {
      setMatriculaWarning(false);
      if (matriculaTimeoutRef.current) clearTimeout(matriculaTimeoutRef.current);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, nextRef?: React.RefObject<HTMLInputElement>) => {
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
    <div className="min-h-screen bg-white lg:bg-[#990000] flex flex-col lg:items-center lg:justify-center lg:p-4 md:p-8 relative overflow-hidden">
      {/* Desktop Background Elements */}
      <div className="hidden lg:block absolute top-0 right-0 w-[500px] h-[500px] bg-white/5 rounded-full blur-[100px]"></div>
      <div className="hidden lg:block absolute bottom-0 left-0 w-[400px] h-[400px] bg-black/10 rounded-full blur-[80px]"></div>

      {/* Mobile Top Section */}
      <div className="lg:hidden h-[30vh] bg-gradient-to-b from-[#990000] to-[#800000] rounded-b-[3rem] flex flex-col items-center justify-center relative shadow-2xl shrink-0">
        <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="w-20 h-20 p-2">
          <img src="/Samu192.png" alt="SAMU 192" className="w-full h-full object-contain drop-shadow-2xl" />
        </div>
        <div className="mt-4 text-center">
          <h1 className="text-xl font-black text-white tracking-tight uppercase">Novo Cadastro</h1>
          <span className="px-3 py-1 bg-white/10 text-white rounded-full text-[9px] font-black uppercase tracking-[0.2em] mt-1 inline-block border border-white/20">
            {selectedRole}
          </span>
        </div>
      </div>

      <div className="w-full lg:max-w-4xl bg-white lg:rounded-[3.5rem] lg:shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] overflow-y-auto lg:overflow-hidden relative z-10 lg:border lg:border-white/20 flex-1 lg:flex-none">
        <div className="grid grid-cols-1 lg:grid-cols-5 h-full">
          <div className="hidden lg:flex lg:col-span-2 bg-slate-50 p-10 md:p-14 border-r-2 border-slate-200 flex-col justify-center">
            <div>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-none mb-4">Registro do Profissional</h1>
              <p className="text-slate-400 font-bold mb-8 italic">Preencha os dados oficiais para ativação da sua conta.</p>

              <div className="space-y-4">
                <div className="flex items-center gap-4 p-5 bg-[#990000] rounded-2xl border-2 border-red-800 shadow-xl shadow-red-900/20 animate-in fade-in slide-in-from-left-4 duration-700">
                  <div className="bg-white/20 p-2.5 rounded-xl">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8 text-white">
                      <path d="M19.5 9.75h-1.65l-2.433-2.433A1.5 1.5 0 0 0 14.354 6.88H12.75V5.25a.75.75 0 0 0-.75-.75H3a.75.75 0 0 0-.75.75v10.5a.75.75 0 0 0 .75.75h.35a3 3 0 0 0 5.8 0h5.7a3 3 0 0 0 5.8 0h.35a.75.75 0 0 0 .75-.75V11.25a1.5 1.5 0 0 0-1.5-1.5Zm-13.25 7.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm10.5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM12.75 8.38h1.604l1.37 1.37h-2.974V8.38Z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-white/60 uppercase tracking-widest">Posto de Trabalho</p>
                    <p className="text-sm font-black text-white uppercase tracking-tight">{selectedRole}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 p-8 lg:p-14">
            <form onSubmit={handleSubmit} className="space-y-4 lg:space-y-5">
              <div className="grid grid-cols-1 gap-4 lg:gap-5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Nome Completo Profissional</label>
                  <div className="relative group">
                    <div className={`absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${nomeWarning ? 'text-red-600' : 'text-[#990000]'}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </div>
                    <input
                      ref={nomeRef}
                      type="text"
                      className={`w-full pl-12 pr-12 py-4 rounded-2xl bg-slate-50 lg:bg-white border-2 outline-none transition-all font-bold text-slate-800 placeholder:text-slate-300 shadow-sm ${nomeWarning ? 'border-red-500 animate-shake' : 'border-slate-300 focus:border-[#990000]'}`}
                      placeholder="Nome Social ou de Registro"
                      value={formData.nome}
                      onChange={handleNomeChange}
                      onKeyDown={(e) => handleKeyDown(e, matriculaRef)}
                    />
                    {formData.nome && (
                      <button
                        type="button"
                        onClick={() => clearField('nome')}
                        className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-all text-[10px] font-black"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {nomeWarning && (
                    <p className="text-[10px] font-black text-[#990000] uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">Aceita apenas letras</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Matrícula</label>
                  <div className="relative group">
                    <div className={`absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${matriculaWarning ? 'text-red-600' : 'text-[#990000]'}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <line x1="19" y1="8" x2="19" y2="14" />
                        <line x1="22" y1="11" x2="16" y2="11" />
                      </svg>
                    </div>
                    {existingUsers.length > 0 && !isNewMatricula ? (
                       <select
                         className="w-full pl-12 pr-12 py-4 rounded-2xl bg-slate-50 lg:bg-white border-2 outline-none transition-all font-bold text-slate-800 placeholder:text-slate-300 shadow-sm border-slate-300 focus:border-[#990000] appearance-none"
                         value={formData.matricula}
                         onChange={(e) => {
                            if (e.target.value === 'new') {
                              setIsNewMatricula(true);
                              setFormData({ ...formData, matricula: '' });
                            } else {
                              setFormData({ ...formData, matricula: e.target.value });
                            }
                         }}
                       >
                         <option value="">Selecione uma matrícula...</option>
                         {existingUsers.map((u, idx) => (
                           <option key={idx} value={u.matricula}>
                             {u.matricula} - {u.role}
                           </option>
                         ))}
                         <option value="new">+ NOVA MATRÍCULA</option>
                       </select>
                    ) : (
                      <input
                        ref={matriculaRef}
                        type="text"
                        className={`w-full pl-12 pr-12 py-4 rounded-2xl bg-slate-50 lg:bg-white border-2 outline-none transition-all font-bold text-slate-800 placeholder:text-slate-300 shadow-sm ${matriculaWarning ? 'border-red-500 animate-shake' : 'border-slate-300 focus:border-[#990000]'}`}
                        placeholder="Número de Registro do SUS"
                        value={formData.matricula}
                        onChange={handleMatriculaChange}
                        onKeyDown={(e) => handleKeyDown(e, passwordRef)}
                      />
                    )}
                    
                    {formData.matricula && (isNewMatricula || existingUsers.length === 0) && (
                      <button
                        type="button"
                        onClick={() => clearField('matricula')}
                        className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-all text-[10px] font-black"
                      >
                        ✕
                      </button>
                    )}
                    
                    {existingUsers.length > 0 && isNewMatricula && (
                       <button
                         type="button"
                         onClick={() => setIsNewMatricula(false)}
                         className="absolute right-12 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 hover:text-[#990000] uppercase tracking-wider"
                       >
                         Voltar
                       </button>
                    )}
                  </div>
                  {matriculaWarning && (
                    <p className="text-[10px] font-black text-[#990000] uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">Aceita apenas números</p>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Senha</label>
                    <div className="relative group">
                      <div className={`absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${passwordInvalida ? 'text-red-600' : 'text-[#990000]'}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </div>
                      <input
                        ref={passwordRef}
                        type={showPassword ? 'text' : 'password'}
                        className={`w-full pl-12 pr-20 py-4 rounded-2xl bg-slate-50 lg:bg-white border-2 outline-none transition-all font-bold text-slate-800 placeholder:text-slate-300 shadow-sm ${passwordInvalida ? 'border-red-400 bg-red-50/30' : 'border-slate-300 focus:border-[#990000]'}`}
                        placeholder="Ex: 123@45"
                        value={formData.password}
                        onChange={handlePasswordChange}
                        onKeyDown={(e) => handleKeyDown(e, confirmPasswordRef)}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                        {formData.password && (
                          <button
                            type="button"
                            onClick={() => clearField('password')}
                            className="absolute right-10 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-all text-[10px] font-black"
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
                    {passwordInvalida && (
                      <p className="text-[9px] font-black text-[#990000] uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">Números + Especial (Máx 6)</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Confirmação de Senha</label>
                    <div className="relative group">
                      <div className={`absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${formData.confirmPassword && !passwordsMatch ? 'text-red-600' : 'text-[#990000]'}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          <path d="m9 16 2 2 4-4" />
                        </svg>
                      </div>
                      <input
                        ref={confirmPasswordRef}
                        type={showPassword ? 'text' : 'password'}
                        className={`w-full pl-12 pr-20 py-4 rounded-2xl bg-slate-50 lg:bg-white border-2 outline-none transition-all font-bold text-slate-800 placeholder:text-slate-300 shadow-sm ${formData.confirmPassword && !passwordsMatch ? 'border-red-400 bg-red-50/30' : 'border-slate-300 focus:border-[#990000]'}`}
                        placeholder="••••••••"
                        value={formData.confirmPassword}
                        onChange={handleConfirmPasswordChange}
                        onKeyDown={(e) => handleKeyDown(e)}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                        {formData.confirmPassword && (
                          <button
                            type="button"
                            onClick={() => clearField('confirmPassword')}
                            className="absolute right-10 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-all text-[10px] font-black"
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
                    {passwordsMatch ? (
                      <p className="text-[10px] font-black text-green-600 uppercase tracking-tight ml-2 animate-in fade-in slide-in-from-left-1 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span> ✓ SENHAS COINCIDEM
                      </p>
                    ) : formData.confirmPassword ? (
                      <p className="text-[9px] font-black text-red-500 uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">Senhas não coincidem</p>
                    ) : null}
                  </div>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 text-[#990000] p-4 rounded-2xl text-[11px] font-black text-center border-2 border-red-100 animate-shake shadow-lg">
                  {error}
                </div>
              )}

              <div className="pt-4 lg:pt-6 flex flex-col gap-4">
                <button
                  type="submit"
                  className="w-full bg-[#990000] text-white font-black py-5 rounded-2xl shadow-xl shadow-red-900/30 hover:bg-[#800000] active:scale-[0.98] transition-all text-lg uppercase tracking-tight"
                >
                  CRIAR CONTA PROFISSIONAL
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full py-2 text-[10px] font-bold text-gray-600 hover:text-gray-900 transition-colors uppercase tracking-[0.2em]"
                >
                  Cancelar e retornar
                </button>
              </div>
            </form>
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

export default Register;
