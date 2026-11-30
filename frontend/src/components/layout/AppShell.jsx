import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  DownloadCloud,
  RefreshCw,
  RotateCw,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import StudyTimerBar from './StudyTimerBar';

const NAV_ITEMS = [
  { id: 'inicio', label: 'Início' },
  { id: 'atividades', label: 'Atividades' },
  { id: 'materias', label: 'Matérias' },
  { id: 'revisoes', label: 'Revisões' },
  { id: 'planejamento', label: 'Planejamento' },
  { id: 'ciclo', label: 'Ciclo de estudos' },
  { id: 'jurisprudencia', label: 'Jurisprudência' },
  { id: 'acompanhamento', label: 'Acompanhamento' },
];

export default function AppShell({ activeTab, onChangeTab, onOpenTutorial, children }) {
  const [pendingReviews, setPendingReviews] = useState(0);
  const [appVersion, setAppVersion] = useState('');
  const [updateStatus, setUpdateStatus] = useState({
    state: 'idle',
    percent: 0,
    message: '',
    manual: false,
    releaseUrl: 'https://github.com/Xenoinfo007/aprovado-clone/releases/latest',
  });
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Refs e posição do indicador deslizante nas abas do menu superior
  const navContainerRef = useRef(null);
  const tabButtonRefs = useRef({});
  const [sliderStyle, setSliderStyle] = useState({ left: 0, width: 0, ready: false });

  const updateSliderPosition = useCallback(() => {
    const activeBtn = tabButtonRefs.current[activeTab];
    const container = navContainerRef.current;
    if (!activeBtn || !container) return;

    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width > 0) {
      setSliderStyle({ left, width, ready: true });
    }
  }, [activeTab]);

  useLayoutEffect(() => {
    updateSliderPosition();
  }, [updateSliderPosition, pendingReviews]);

  useEffect(() => {
    const handleResize = () => updateSliderPosition();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateSliderPosition]);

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

  useEffect(() => {
    const updater = window.aprovadoUpdater;
    if (!updater) return;

    updater.getVersion().then((v) => setAppVersion(v)).catch(() => {});
    const unsubscribe = updater.onStatus((payload) => {
      setBannerDismissed(false);
      setUpdateStatus((prev) => ({ ...prev, ...payload }));
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (updateStatus.state === 'not-available' && updateStatus.manual) {
      const timer = setTimeout(() => setBannerDismissed(true), 5000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [updateStatus.state, updateStatus.manual]);

  const handleCheckUpdate = () => {
    setBannerDismissed(false);
    window.aprovadoUpdater?.checkForUpdates();
  };

  const handleInstallUpdate = () => {
    window.aprovadoUpdater?.installNow();
  };

  const showProgressBanner =
    updateStatus.state === 'available' ||
    updateStatus.state === 'downloading' ||
    updateStatus.state === 'downloaded';

  const showManualFeedbackBanner =
    !bannerDismissed &&
    updateStatus.manual &&
    (updateStatus.state === 'not-available' || updateStatus.state === 'error');

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {showProgressBanner && (
        <div className="slide-down-in bg-[#5252D4] text-white text-xs px-4 py-2 flex flex-wrap items-center justify-center gap-3 shadow-sm">
          <DownloadCloud size={15} className="shrink-0" />
          <span className="font-medium">{updateStatus.message}</span>

          {updateStatus.state === 'downloading' && (
            <div className="w-32 bg-white/25 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-white h-full progress-bar-fill"
                style={{ width: `${updateStatus.percent || 0}%` }}
              />
            </div>
          )}

          {updateStatus.state === 'downloaded' && (
            <button
              type="button"
              onClick={handleInstallUpdate}
              className="bg-white text-[#5252D4] hover:bg-indigo-50 font-bold px-3 py-1 rounded-full flex items-center gap-1 shadow-sm"
            >
              <RotateCw size={12} />
              Reiniciar e Atualizar
            </button>
          )}
        </div>
      )}

      {showManualFeedbackBanner && (
        <div
          className={`slide-down-in text-xs px-4 py-2 flex flex-wrap items-center justify-center gap-3 shadow-sm ${
            updateStatus.state === 'error'
              ? 'bg-rose-50 text-rose-900 border-b border-rose-200'
              : 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
          }`}
        >
          {updateStatus.state === 'error' ? (
            <AlertCircle size={14} className="shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
          )}
          <span className="font-medium">{updateStatus.message}</span>

          {updateStatus.state === 'error' && updateStatus.releaseUrl && (
            <a
              href={updateStatus.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-rose-600 hover:bg-rose-700 text-white font-semibold px-3 py-0.5 rounded-full inline-flex items-center gap-1"
            >
              Baixar no GitHub
              <ExternalLink size={11} />
            </a>
          )}

          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="opacity-70 hover:opacity-100 p-0.5"
            title="Fechar aviso"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <header className="app-topbar sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onChangeTab('inicio')}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#5252D4] to-[#7C3AED] text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-indigo-500/25 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
              A
            </div>
            <span className="text-lg font-extrabold bg-gradient-to-r from-[#4338CA] to-[#6D28D9] bg-clip-text text-transparent tracking-tight">
              Aprovado
            </span>
          </button>

          {/* Navegação desktop com indicador deslizante suave */}
          <nav
            ref={navContainerRef}
            className="relative hidden md:flex items-center gap-1 bg-slate-100/85 p-1 rounded-full border border-slate-200/75"
          >
            <div
              className="nav-pill-slider"
              style={{
                width: `${sliderStyle.width}px`,
                transform: `translate3d(${sliderStyle.left}px, 0, 0)`,
                opacity: sliderStyle.ready ? 1 : 0,
              }}
            />
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={(el) => {
                    tabButtonRefs.current[item.id] = el;
                  }}
                  onClick={() => onChangeTab(item.id)}
                  className={`relative z-10 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {item.id === 'revisoes' && pendingReviews > 0 && (
                    <span className="badge-pop bg-[#CC2947] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight">
                      {pendingReviews}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                title="Abrir tutorial de como usar o Aprovado"
                className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200/80 hover:text-slate-900 border border-slate-200/80 px-2.5 py-1.5 rounded-full"
              >
                <HelpCircle size={13} className="text-[#5252D4]" />
                <span className="hidden sm:inline">Tutorial</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCheckUpdate}
              title={updateStatus.message || 'Verificar se há nova atualização'}
              className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/70 px-3 py-1.5 rounded-full"
            >
              {updateStatus.state === 'checking' ? (
                <RefreshCw size={12} className="animate-spin text-[#5252D4]" />
              ) : updateStatus.state === 'error' ? (
                <AlertCircle size={12} className="text-rose-600" />
              ) : (
                <CheckCircle2 size={12} className="text-emerald-600" />
              )}
              <span>{appVersion ? `v${appVersion}` : 'Local'}</span>
            </button>
          </div>
        </div>

        <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2.5">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 ${
                activeTab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
              }`}
            >
              {item.label}
              {item.id === 'revisoes' && pendingReviews > 0 && (
                <span className="badge-pop bg-[#CC2947] text-white text-[10px] font-bold px-1.5 rounded-full">
                  {pendingReviews}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 pb-28">{children}</main>

      <StudyTimerBar />
    </div>
  );
}
