import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StudyProvider } from './context/StudyContext';
import AppShell from './components/layout/AppShell';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import Activities from './pages/Activities';
import Subjects from './pages/Subjects';
import Analytics from './pages/Analytics';
import StudyCycle from './pages/StudyCycle';
import Planning from './pages/Planning';
import Reviews from './pages/Reviews';
import ActivityModal from './components/activities/ActivityModal';

function AuthenticatedApp() {
  const [activeTab, setActiveTab] = useState('inicio');

  const renderPage = () => {
    switch (activeTab) {
      case 'inicio':
        return <Dashboard />;
      case 'atividades':
        return <Activities />;
      case 'materias':
        return <Subjects />;
      case 'acompanhamento':
        return <Analytics />;
      case 'ciclo':
        return <StudyCycle />;
      case 'planejamento':
        return <Planning />;
      case 'revisoes':
        return <Reviews />;
      default:
        return (
          <div className="bg-white rounded border border-gray-200 p-8 text-center text-sm text-gray-500">
            Seção <strong>{activeTab}</strong> em desenvolvimento.
          </div>
        );
    }
  };

  return (
    <StudyProvider>
      <AppShell activeTab={activeTab} onChangeTab={setActiveTab}>
        {renderPage()}
      </AppShell>
      <ActivityModal />
    </StudyProvider>
  );
}

function AppRouter() {
  const { user, loadingAuth } = useAuth();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#F3F4F6] flex items-center justify-center text-xs text-gray-500">
        Carregando sessão...
      </div>
    );
  }

  return user ? <AuthenticatedApp /> : <AuthPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}