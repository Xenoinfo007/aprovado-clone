import React, { useEffect, useState } from 'react';
import { ChevronDown, LogOut, User } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StudyTimerBar from './StudyTimerBar';

const NAV_ITEMS = [
  { id: 'inicio', label: 'Início' },
  { id: 'atividades', label: 'Atividades' },
  { id: 'materias', label: 'Matérias' },
  { id: 'revisoes', label: 'Revisões' },
  { id: 'planejamento', label: 'Planejamento' },
  { id: 'ciclo', label: 'Ciclo de estudos' },
  { id: 'acompanhamento', label: 'Acompanhamento' },
];

export default function AppShell({ activeTab, onChangeTab, children }) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingReviews, setPendingReviews] = useState(0);

  useEffect(() => {
    api
      .get('/reviews')
      .then(({ data }) => {
        const count = Array.isArray(data)
          ? data.filter((r) => r.status === 'PENDENTE').length
          : 0;
        setPendingReviews(count);
      })
      .catch(() => {});
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-[#F3F4F6] flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <button
            onClick={() => onChangeTab('inicio')}
            className="flex items-center gap-2 shrink-0"
          >
            <div className="w-7 h-7 rounded bg-[#5252D4] text-white font-bold text-sm flex items-center justify-center">
              A
            </div>
            <span className="text-lg font-bold text-[#5252D4] tracking-tight">Aprovado</span>
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-black text-white'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  {item.label}
                  {item.id === 'revisoes' && pendingReviews > 0 && (
                    <span className="bg-[#CC2947] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight">
                      {pendingReviews}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 border border-gray-200 hover:border-gray-300 bg-gray-50 rounded px-2.5 py-1.5 text-xs text-gray-700"
            >
              <span className="w-5 h-5 rounded bg-[#5252D4] text-white flex items-center justify-center">
                <User size={12} />
              </span>
              <span className="max-w-[150px] truncate hidden sm:inline">
                {user?.email || 'estudante@aprovado.com'}
              </span>
              <ChevronDown size={13} className="text-gray-400" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-white border border-gray-200 rounded shadow-lg py-1 z-50">
                <div className="px-3 py-2 border-b border-gray-100">
                  <p className="text-xs font-semibold text-gray-800 truncate">{user?.name}</p>
                  <p className="text-[11px] text-gray-400 truncate">{user?.email}</p>
                </div>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    logout();
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-[#CC2947] hover:bg-red-50 flex items-center gap-2"
                >
                  <LogOut size={13} />
                  Sair da conta
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => onChangeTab(item.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 ${
                activeTab === item.id ? 'bg-black text-white' : 'text-gray-600 bg-gray-100'
              }`}
            >
              {item.label}
              {item.id === 'revisoes' && pendingReviews > 0 && (
                <span className="bg-[#CC2947] text-white text-[10px] font-bold px-1.5 rounded-full">
                  {pendingReviews}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 pb-24">{children}</main>

      <StudyTimerBar />
    </div>
  );
}