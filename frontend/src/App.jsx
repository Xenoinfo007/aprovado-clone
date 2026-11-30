import React, { useEffect, useState } from 'react';
import { StudyProvider } from './context/StudyContext';
import AppShell from './components/layout/AppShell';
import Dashboard from './pages/Dashboard';
import Activities from './pages/Activities';
import Subjects from './pages/Subjects';
import Analytics from './pages/Analytics';
import StudyCycle from './pages/StudyCycle';
import Planning from './pages/Planning';
import Reviews from './pages/Reviews';
import Jurisprudence from './pages/Jurisprudence';
import ActivityModal from './components/activities/ActivityModal';
import OnboardingTutorial from './components/tutorial/OnboardingTutorial';

const TUTORIAL_STORAGE_KEY = 'aprovado_tutorial_seen_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('inicio');
  const [showTutorial, setShowTutorial] = useState(false);

  useEffect(() => {
    try {
      const alreadySeen = localStorage.getItem(TUTORIAL_STORAGE_KEY);
      if (!alreadySeen) {
        setShowTutorial(true);
      }
    } catch {
      // Ignora caso storage não esteja disponível
    }
  }, []);

  const handleCloseTutorial = () => {
    setShowTutorial(false);
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch {
      // Ignora erro de storage
    }
  };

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
      case 'jurisprudencia':
        return <Jurisprudence />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <StudyProvider>
      <AppShell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onOpenTutorial={() => setShowTutorial(true)}
      >
        <div key={activeTab} className="page-transition">
          {renderPage()}
        </div>
      </AppShell>
      <ActivityModal />
      <OnboardingTutorial
        isOpen={showTutorial}
        onClose={handleCloseTutorial}
        onGoToSubjects={() => setActiveTab('materias')}
      />
    </StudyProvider>
  );
}
