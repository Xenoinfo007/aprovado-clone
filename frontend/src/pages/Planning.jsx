import React, { useMemo, useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';

export default function Planning() {
  const { subjects, activities } = useStudy();
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [hours, setHours] = useState(2);

  const fetchPlan = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/study-plan');
      setPlan(data);
    } catch (err) {
      console.error('Erro ao buscar planejamento:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlan();
  }, []);

  const goals = plan?.items || [];

  // Tempo estudado dentro do intervalo da semana atual
  const studiedWeekMap = useMemo(() => {
    const start = plan?.weekStart ? new Date(plan.weekStart) : new Date(Date.now() - 7 * 86400000);
    const end = plan?.weekEnd ? new Date(plan.weekEnd) : new Date();
    const map = {};
    activities.forEach((a) => {
      const d = new Date(a.startedAt);
      if (d >= start && d <= end) {
        map[a.subjectId] = (map[a.subjectId] || 0) + a.durationSeconds;
      }
    });
    return map;
  }, [activities, plan]);

  const addGoal = async (e) => {
    e.preventDefault();
    if (!subjectId) return;
    try {
      await api.post('/study-plan/items', {
        subjectId,
        targetSeconds: Math.round(Number(hours) * 3600),
      });
      setSubjectId('');
      await fetchPlan();
    } catch (err) {
      console.error('Erro ao salvar meta semanal:', err);
    }
  };

  const removeGoal = async (itemId) => {
    try {
      await api.delete(`/study-plan/items/${itemId}`);
      setPlan((prev) =>
        prev ? { ...prev, items: prev.items.filter((i) => i.id !== itemId) } : prev
      );
    } catch (err) {
      console.error('Erro ao remover meta:', err);
    }
  };

  const totalTarget = goals.reduce((s, g) => s + g.targetSeconds, 0);
  const totalDone = goals.reduce(
    (s, g) => s + Math.min(studiedWeekMap[g.subjectId] || 0, g.targetSeconds),
    0
  );
  const overallPercent = totalTarget > 0 ? ((totalDone / totalTarget) * 100).toFixed(1) : '0.0';

  const weekLabel =
    plan?.weekStart && plan?.weekEnd
      ? `${new Date(plan.weekStart).toLocaleDateString('pt-BR')} até ${new Date(
          plan.weekEnd
        ).toLocaleDateString('pt-BR')}`
      : '';

  return (
    <div className="bg-white rounded border border-gray-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-100 pb-4">
        <h2 className="text-2xl font-light text-gray-700">Planejamento de Estudos (Semanal)</h2>
        {weekLabel && <span className="text-xs text-gray-400">Semana: {weekLabel}</span>}
      </div>

      <form onSubmit={addGoal} className="flex flex-wrap gap-2 items-center bg-gray-50 p-3 rounded">
        <select
          required
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white flex-1 min-w-[180px]"
        >
          <option value="">Escolha uma matéria para definir meta semanal</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min="0.5"
            step="0.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="w-20 border border-gray-300 rounded px-2 py-1.5 text-xs text-center"
          />
          <span className="text-xs text-gray-500">horas/sem</span>
        </div>
        <button
          type="submit"
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
        >
          <Plus size={13} />
          Definir meta
        </button>
      </form>

      <div className="space-y-3">
        {loading && goals.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">Carregando metas...</p>
        ) : goals.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">
            Nenhuma meta semanal definida ainda. Selecione uma matéria acima.
          </p>
        ) : (
          goals.map((g) => {
            const done = studiedWeekMap[g.subjectId] || 0;
            const remaining = Math.max(0, g.targetSeconds - done);
            const pct = Math.min(100, (done / g.targetSeconds) * 100);
            const color = g.subject?.color || '#5252D4';

            return (
              <div
                key={g.id}
                className="flex flex-wrap items-center gap-4 border-l-4 pl-3 py-2 border-b border-gray-100"
                style={{ borderLeftColor: color }}
              >
                <div className="w-56">
                  <div className="text-sm font-semibold text-gray-700">
                    {g.subject?.name || 'Matéria'}
                  </div>
                  <div className="text-[11px] text-amber-600">
                    Falta: {formatDuration(remaining)}{' '}
                    <span className="text-gray-400">- Meta: {formatDuration(g.targetSeconds)}</span>
                  </div>
                </div>
                <div className="flex-1 min-w-[160px] bg-gray-100 h-6 rounded overflow-hidden relative">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-600">
                    {pct.toFixed(1).replace('.', ',')}%
                  </span>
                </div>
                <button
                  onClick={() => removeGoal(g.id)}
                  className="text-gray-400 hover:text-[#CC2947]"
                  title="Remover meta"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="pt-4 border-t border-gray-100 text-center space-y-2">
        <div className="text-3xl font-bold text-gray-500">
          {String(overallPercent).replace('.', ',')}%
        </div>
        <div className="w-full bg-gray-100 h-5 rounded overflow-hidden">
          <div
            className="h-full bg-[#5252D4] transition-all"
            style={{ width: `${Math.min(100, Number(overallPercent))}%` }}
          />
        </div>
      </div>
    </div>
  );
}