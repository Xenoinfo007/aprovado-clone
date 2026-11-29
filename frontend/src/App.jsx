import React, { useState } from 'react';
import { StudyProvider } from './context/StudyContext';
import AppShell from './components/layout/AppShell';
import Dashboard from './pages/Dashboard';
import Activities from './pages/Activities';
import Subjects from './pages/Subjects';
import Analytics from './pages/Analytics';
import StudyCycle from './pages/StudyCycle';
import Planning from './pages/Planning';
import Reviews from './pages/Reviews';
import ActivityModal from './components/activities/ActivityModal';

export default function App() {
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
        return <Dashboard />;
    }
  };

  return (
    <StudyProvider>
      <AppShell activeTab={activeTab} onChangeTab={setActiveTab}>
        <div key={activeTab} className="page-transition">
          {renderPage()}
        </div>
      </AppShell>
      <ActivityModal />
    </StudyProvider>
  );
}
