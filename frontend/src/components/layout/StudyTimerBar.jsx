import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  PlusSquare,
  Timer,
  Clock,
  Check,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useStudy } from '../../context/StudyContext';

const STUDY_TYPES = [
  { value: 'VIDEO', label: 'Videoaula' },
  { value: 'LEITURA', label: 'Leitura / PDF' },
  { value: 'QUESTOES', label: 'Questões' },
  { value: 'REVISAO', label: 'Revisão' },
  { value: 'RESUMO', label: 'Resumo' },
  { value: 'AULA', label: 'Aula Presencial' },
];

const QUICK_COLORS = ['#5252D4', '#CC2947', '#10B981', '#F59E0B', '#3B82F6', '#8B5CF6'];

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignora caso o navegador bloqueie áudio automático
  }
}

export default function StudyTimerBar() {
  const studyCtx = useStudy();
  const subjects = studyCtx.subjects || [];

  const [subjectId, setSubjectId] = useState('');
  const [contentId, setContentId] = useState('');

  // Modo: 'stopwatch' (progressivo) | 'pomodoro' (regressivo)
  const [mode, setMode] = useState('stopwatch');
  const [pomodoroMinutes, setPomodoroMinutes] = useState(25);

  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused'
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startedAt, setStartedAt] = useState(null);

  // Modal de Finalizar & Salvar atividade
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [studyType, setStudyType] = useState('VIDEO');
  const [exercisesTotal, setExercisesTotal] = useState(0);
  const [exercisesCorrect, setExercisesCorrect] = useState(0);
  const [notes, setNotes] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  // Modal rápido de Nova Matéria
  const [showNewSubject, setShowNewSubject] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubColor, setNewSubColor] = useState(QUICK_COLORS[0]);

  const intervalRef = useRef(null);

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const availableContents = selectedSubject?.contents || [];
  const pomodoroTarget = pomodoroMinutes * 60;
  const displaySeconds =
    mode === 'pomodoro' ? Math.max(0, pomodoroTarget - elapsedSeconds) : elapsedSeconds;

  const syncContext = async () => {
    if (typeof studyCtx.refreshData === 'function') await studyCtx.refreshData();
    else if (typeof studyCtx.fetchData === 'function') await studyCtx.fetchData();
    else if (typeof studyCtx.loadData === 'function') await studyCtx.loadData();
    else window.location.reload();
  };

  // Loop do relógio
  useEffect(() => {
    if (status === 'running') {
      intervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (mode === 'pomodoro' && next >= pomodoroTarget) {
            clearInterval(intervalRef.current);
            setStatus('paused');
            playBeep();
            setShowSaveModal(true);
            return pomodoroTarget;
          }
          return next;
        });
      }, 1000);
    } else {
      clearInterval(intervalRef.current);
    }

    return () => clearInterval(intervalRef.current);
  }, [status, mode, pomodoroTarget]);

  // Atualiza título da aba do navegador enquanto estiver cronometrando
  useEffect(() => {
    if (status === 'running' || status === 'paused') {
      const subName = selectedSubject?.name || 'Estudando';
      document.title = `${formatClock(displaySeconds)} • ${subName} | Aprovado`;
    } else {
      document.title = 'Aprovado';
    }
    return () => {
      document.title = 'Aprovado';
    };
  }, [status, displaySeconds, selectedSubject]);

  const handleStart = () => {
    if (!subjectId) {
      alert('Selecione uma matéria antes de iniciar o cronômetro.');
      return;
    }
    if (status === 'idle') {
      setStartedAt(new Date().toISOString());
      setElapsedSeconds(0);
    }
    setStatus('running');
  };

  const handlePauseToggle = () => {
    setStatus((prev) => (prev === 'running' ? 'paused' : 'running'));
  };

  const handleReset = () => {
    setStatus('idle');
    setElapsedSeconds(0);
    setStartedAt(null);
  };

  const handleOpenFinish = () => {
    setStatus('paused');
    setShowSaveModal(true);
  };

  const handleSaveTimedActivity = async (e) => {
    e.preventDefault();
    if (!subjectId) return;

    setSavingActivity(true);
    try {
      const payload = {
        subjectId,
        contentId: contentId || null,
        startedAt: startedAt || new Date().toISOString(),
        durationSeconds: Math.max(60, elapsedSeconds), // mínimo 1 min para exibir bem nos gráficos
        studyType,
        exercisesTotal: Number(exercisesTotal) || 0,
        exercisesCorrect: Math.min(Number(exercisesCorrect) || 0, Number(exercisesTotal) || 0),
        notes: notes.trim() || null,
      };

      if (typeof studyCtx.createActivity === 'function') {
        await studyCtx.createActivity(payload);
      } else {
        await api.post('/activities', payload);
        await syncContext();
      }

      setShowSaveModal(false);
      setExercisesTotal(0);
      setExercisesCorrect(0);
      setNotes('');
      handleReset();
    } catch (err) {
      console.error('Erro ao salvar atividade cronometrada:', err);
      alert('Erro ao salvar a sessão de estudo.');
    } finally {
      setSavingActivity(false);
    }
  };

  const handleCreateQuickSubject = async (e) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    try {
      const { data } = await api.post('/subjects', {
        name: newSubName.trim(),
        color: newSubColor,
      });
      await syncContext();
      setSubjectId(data.id);
      setContentId('');
      setNewSubName('');
      setShowNewSubject(false);
    } catch (err) {
      console.error('Erro ao criar matéria:', err);
    }
  };

  return (
    <>
      <footer className="fixed bottom-0 inset-x-0 bg-[#14171F] text-white border-t border-gray-800 z-40 px-4 py-2.5 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Esquerda: Alternador Cronômetro / Pomodoro */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setMode('stopwatch')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-50 ${
                mode === 'stopwatch'
                  ? 'bg-[#5252D4] text-white'
                  : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
              }`}
              title="Cronômetro progressivo"
            >
              <Clock size={12} />
              Livre
            </button>
            <button
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setMode('pomodoro')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-50 ${
                mode === 'pomodoro'
                  ? 'bg-[#5252D4] text-white'
                  : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
              }`}
              title="Modo Pomodoro regressivo"
            >
              <Timer size={12} />
              Pomodoro
            </button>
            {mode === 'pomodoro' && status === 'idle' && (
              <select
                value={pomodoroMinutes}
                onChange={(e) => setPomodoroMinutes(Number(e.target.value))}
                className="bg-gray-800 border border-gray-700 text-gray-200 text-[11px] rounded px-1.5 py-1"
              >
                <option value={25}>25m</option>
                <option value={30}>30m</option>
                <option value={45}>45m</option>
                <option value={50}>50m</option>
                <option value={60}>60m</option>
              </select>
            )}
          </div>

          {/* Centro: Seletores + Display ao Vivo + Controles */}
          <div className="flex flex-wrap items-center justify-center gap-2 flex-1">
            <select
              disabled={status !== 'idle'}
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setContentId('');
              }}
              className="bg-white text-gray-800 text-xs rounded px-3 py-1.5 min-w-[175px] disabled:opacity-75"
            >
              <option value="">Escolha uma matéria</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              disabled={status !== 'idle' || availableContents.length === 0}
              value={contentId}
              onChange={(e) => setContentId(e.target.value)}
              className="bg-white text-gray-800 text-xs rounded px-3 py-1.5 min-w-[165px] disabled:bg-gray-500 disabled:text-gray-200"
            >
              <option value="">Escolha um conteúdo</option>
              {availableContents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            {status === 'idle' ? (
              <button
                type="button"
                onClick={handleStart}
                className="bg-[#CC2947] hover:bg-[#B01F3B] text-white text-xs font-semibold px-5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Play size={12} fill="currentColor" />
                Iniciar
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-gray-900 border border-gray-700 rounded-full px-3 py-1">
                <span
                  className={`font-mono text-sm font-bold tracking-wider ${
                    status === 'running' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {formatClock(displaySeconds)}
                </span>

                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="bg-gray-700 hover:bg-gray-600 text-white p-1.5 rounded-full"
                  title={status === 'running' ? 'Pausar' : 'Retomar'}
                >
                  {status === 'running' ? <Pause size={12} /> : <Play size={12} />}
                </button>

                <button
                  type="button"
                  onClick={handleOpenFinish}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold px-3 py-1 rounded-full flex items-center gap-1"
                  title="Finalizar e salvar estudo"
                >
                  <Square size={10} fill="currentColor" />
                  Finalizar
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="text-gray-400 hover:text-red-400 p-1"
                  title="Descartar sessão"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}
          </div>

          {/* Direita: Botão Nova Matéria */}
          <button
            type="button"
            onClick={() => setShowNewSubject(true)}
            className="border border-gray-700 hover:border-gray-500 text-gray-200 text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors"
          >
            <PlusSquare size={13} />
            Nova matéria
          </button>
        </div>
      </footer>

      {/* Modal: Finalizar e Salvar Sessão Cronometrada */}
      {showSaveModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <div>
                <h3 className="text-lg font-medium text-gray-800">Salvar Sessão de Estudo</h3>
                <p className="text-xs text-gray-500">
                  {selectedSubject?.name} • Tempo registrado:{' '}
                  <strong>{formatClock(elapsedSeconds)}</strong>
                </p>
              </div>
              <button
                onClick={() => setShowSaveModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTimedActivity} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Tipo de Estudo
                </label>
                <select
                  value={studyType}
                  onChange={(e) => setStudyType(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-xs bg-white"
                >
                  {STUDY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Questões Feitas
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={exercisesTotal}
                    onChange={(e) => setExercisesTotal(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Acertos</label>
                  <input
                    type="number"
                    min="0"
                    max={exercisesTotal}
                    value={exercisesCorrect}
                    onChange={(e) => setExercisesCorrect(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Anotações (opcional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Resumo do que foi estudado nesta sessão..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  className="bg-white border border-gray-300 text-gray-700 text-xs font-medium px-4 py-1.5 rounded-full"
                >
                  Continuar estudando
                </button>
                <button
                  type="submit"
                  disabled={savingActivity}
                  className="bg-[#CC2947] hover:bg-[#B01F3B] text-white text-xs font-medium px-5 py-1.5 rounded-full flex items-center gap-1"
                >
                  <Check size={13} />
                  {savingActivity ? 'Salvando...' : 'Salvar Atividade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Rápido: Nova Matéria */}
      {showNewSubject && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200">
              <h3 className="text-base font-medium text-gray-800">Nova Matéria</h3>
              <button
                onClick={() => setShowNewSubject(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateQuickSubject} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Nome</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex.: Raciocínio Lógico"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Cor</label>
                <div className="flex items-center gap-2">
                  {QUICK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewSubColor(c)}
                      className={`w-6 h-6 rounded-full ${
                        newSubColor === c ? 'ring-2 ring-offset-2 ring-gray-700' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewSubject(false)}
                  className="bg-white border border-gray-300 text-gray-700 text-xs px-4 py-1.5 rounded-full"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#5252D4] text-white text-xs font-medium px-4 py-1.5 rounded-full"
                >
                  Criar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}