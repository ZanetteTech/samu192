
import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { UserRole, User } from './types';
import SplashScreen from './components/SplashScreen';
import Home from './pages/Home';
import Register from './pages/Register';
import Login from './pages/Login';
import DoctorDashboard from './pages/dashboards/DoctorDashboard';
import RadioDashboard from './pages/dashboards/RadioDashboard';
import AttendantDashboard from './pages/dashboards/AttendantDashboard';
import DriverDashboard from './pages/dashboards/DriverDashboard';
import AdminDashboard from './pages/dashboards/AdminDashboard';
import { AuthContext, useAuth } from './contexts/AuthContext';
import { chatService } from './services/chatService';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Check local storage for session
    const storedUser = localStorage.getItem('samu_current_user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
    
    const timer = setTimeout(() => {
      setLoading(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!user) return;

    // Configurar serviço de chat
    chatService.setCurrentUser(user);
    
    // Inscrever-se em mudanças de presença
    const presenceSubscription = chatService.subscribeToPresence((updatedUser) => {
      // Ignorar o próprio usuário
      if (updatedUser.id === user.matricula) return;

      // Verificar se é um novo usuário online
      if (updatedUser.isOnline && !onlineUsers.has(updatedUser.id)) {
        // Mostrar notificação toast
        toast.info(`👤 ${updatedUser.name} (${updatedUser.role}) acabou de entrar`, {
          position: "bottom-right",
          autoClose: 3000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
          theme: "light",
        });

        // Adicionar usuário ao conjunto de online
        setOnlineUsers(prev => new Set([...prev, updatedUser.id]));
      } else if (!updatedUser.isOnline) {
        // Remover usuário do conjunto de online
        setOnlineUsers(prev => {
          const newSet = new Set(prev);
          newSet.delete(updatedUser.id);
          return newSet;
        });
      }
    });

    return () => {
      presenceSubscription?.unsubscribe();
    };
  }, [user, onlineUsers]);

  const login = async (userData: User) => {
    setUser(userData);
    localStorage.setItem('samu_current_user', JSON.stringify(userData));
    
    // Atualizar status do usuário como online no chat
    try {
      chatService.setCurrentUser(userData);
      await chatService.updateUserPresence(true);
      console.log(`Usuário ${userData.nome} (${userData.role}) está online no chat`);
    } catch (error) {
      console.error('Erro ao atualizar status online do usuário:', error);
    }
  };

  const logout = async () => {
    // Atualizar status do usuário como offline no chat antes de fazer logout
    if (user) {
      try {
        chatService.setCurrentUser(user);
        await chatService.updateUserPresence(false);
        console.log(`Usuário ${user.nome} (${user.role}) está offline no chat`);
      } catch (error) {
        console.error('Erro ao atualizar status offline do usuário:', error);
      }
    }
    
    setUser(null);
    localStorage.removeItem('samu_current_user');
  };

  if (loading) return <SplashScreen />;

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<DashboardRouter />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </HashRouter>
      
      {/* Container para notificações toast */}
      <ToastContainer
        position="bottom-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
    </AuthContext.Provider>
  );
};

const DashboardRouter: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/" />;

  switch (user.role) {
    case UserRole.MEDICO: return <DoctorDashboard />;
    case UserRole.RADIO_OPERADOR: return <RadioDashboard />;
    case UserRole.ATENDENTE: return <AttendantDashboard />;
    case UserRole.MOTORISTA: return <DriverDashboard />;
    case UserRole.ADMIN: return <AdminDashboard />;
    default: 
      console.warn('Role desconhecida:', user.role);
      return (
        <div className="flex flex-col items-center justify-center h-screen bg-slate-100">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Erro de Acesso</h1>
          <p className="text-slate-600 mb-2">Perfil de usuário não reconhecido.</p>
          <p className="font-mono bg-slate-200 px-4 py-2 rounded">Role: {user.role}</p>
          <button 
            onClick={() => {
              localStorage.removeItem('samu_current_user');
              window.location.reload();
            }}
            className="mt-6 px-6 py-3 bg-slate-900 text-white rounded-xl hover:bg-slate-800"
          >
            Voltar ao Início
          </button>
        </div>
      );
  }
};

export default App;
