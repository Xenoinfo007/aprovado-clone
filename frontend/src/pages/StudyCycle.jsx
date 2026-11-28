import React, { useState, useEffect } from 'react';
import { Check, Plus, Play, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';

export default function StudyCycle() {
  const { subjects, activities, openActivityModal } = useStudy();
  const [cycle, setCycle] = useState(null);
  const [loading, setLoading] = useState(false);

  const [newSubjectId, setNewSubjectId] = useState('');
  const [newMinutes, setNewMinutes] = useState(90);

  const fetchCycle = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/study-cycle');
      setCycle(data);
    } catch (err) {
      console.error('Erro ao buscar ciclo de estudos:', err);
    } finally {
      setLoading(false);
    }
  };

  // Recarrega automaticamente sempre que uma nova atividade for salva ou editada
  useEffect(() => {
    fetchCycle();
  }, [activities]);

  const steps = cycle?.items || [];
  const completedCycles = cycle?.completedCount || 0;

  const addStep = async (e) => {
    e.preventDefault();
    if (!newSubjectId) return;
    try {
      await api.post('/study-cycle/items', {
        subjectId: newSubjectId,
        targetSeconds: Number(newMinutes) * 60,
      });
      setNewSubjectId('');
      await fetchCycle();
    } catch (err) {
      console.error('Erro ao adicionar etapa:', err);
    }
  };

  const removeStep = async (itemId) => {
    try {
      await api.delete(`/study-cycle/items/${itemId}`);
      await fetchCycle();
    } catch (err) {
      console.error('Erro ao remover etapa:', err);
    }
  };

  const finishCycle = async () => {
    try {
      const { data } = await api.post('/study-cycle/complete');
      setCycle(data);
    } catch (err) {
      console.error('Erro ao concluir ciclo:', err);
    }
  };

  const totalTarget = steps.reduce((s, item) => s + item.targetSeconds, 0);
  const totalStudied = steps.reduce(
    (s, item) => s + Math.min(item.studiedSeconds, item.targetSeconds),
    0
  );
  const overallPercent = totalTarget > 0 ? Math.round((totalStudied / totalTarget) * 100) : 0;

  return (
    <div className="bg-white rounded border border-gray-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700">Ciclo de Estudos</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            O progresso é atualizado automaticamente conforme você registra suas atividades.
          </p>
        </div>
        <button
          onClick={finishCycle}
          disabled={steps.length === 0}
          className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1.5"
        >
          <Check size={14} />
          Concluir ciclo
        </button>
      </div>

      <form onSubmit={addStep} className="flex flex-wrap gap-2 items-center bg-gray-50 p-3 rounded">
        <select
          required
          value={newSubjectId}
          onChange={(e) => setNewSubjectId(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white flex-1 min-w-[180px]"
        >
          <option value="">Selecione uma matéria para o ciclo</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min="15"
            step="15"
            value={newMinutes}
            onChange={(e) => setNewMinutes(e.target.value)}
            className="w-20 border border-gray-300 rounded px-2 py-1.5 text-xs text-center"
          />
          <span className="text-xs text-gray-500">min</span>
        </div>
        <button
          type="submit"
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
        >
          <Plus size={13} />
          Adicionar etapa
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-400">Etapas</h3>
        {loading && steps.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">Carregando ciclo...</p>
        ) : steps.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">
            Adicione matérias acima para montar seu ciclo de estudos.
          </p>
        ) : (
          steps.map((step) => {
            const remaining = Math.max(0, step.targetSeconds - step.studiedSeconds);
            const pct = Math.min(100, Math.round((step.studiedSeconds / step.targetSeconds) * 100));
            const color = step.subject?.color || '#5252D4';

            return (
              <div
                key={step.id}
                className="flex flex-wrap items-center gap-4 border-l-4 pl-3 py-2 border-b border-gray-100"
                style={{ borderLeftColor: color }}
              >
                <div className="w-56">
                  <div className="text-sm font-semibold text-gray-700">
                    {step.subject?.name || 'Matéria'}
                  </div>
                  <div className="text-[11px] text-amber-600">
                    Falta: {formatDuration(remaining)}{' '}
                    <span className="text-gray-400">
                      - Meta definida: {formatDuration(step.targetSeconds)}
                    </span>
                  </div>
                </div>

                <div className="flex-1 min-w-[160px] bg-gray-100 h-6 rounded overflow-hidden relative">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-600">
                    {pct}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openActivityModal(null, { subjectId: step.subjectId })}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs px-3 py-1 rounded-full flex items-center gap-1"
                  >
                    <Play size={11} />
                    Iniciar
                  </button>
                  <button
                    onClick={() => removeStep(step.id)}
                    className="text-gray-400 hover:text-[#CC2947] p-1"
                    title="Remover etapa"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="text-center pt-4 border-t border-gray-100 space-y-2">
        <div className="text-3xl font-bold text-gray-500">{overallPercent}%</div>
        <div className="text-xs text-gray-400">
          Ciclos concluídos:{' '}
          <span className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded font-bold">
            {completedCycles}
          </span>
        </div>
        <div className="text-xs text-amber-600">
          Falta: {formatDuration(Math.max(0, totalTarget - totalStudied))} — Meta definida:{' '}
          {formatDuration(totalTarget)}
        </div>
      </div>
    </div>
  );
}