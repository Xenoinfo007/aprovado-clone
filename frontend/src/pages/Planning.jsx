import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';
import { ListSkeleton } from '../components/common/SkeletonLoaders';

function toDateParam(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayMonth(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export default function Planning() {
  const { subjects = [] } = useStudy();

  const [weekRefDate, setWeekRefDate] = useState(() => new Date());
  const [plan, setPlan] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);
  const [draftItems, setDraftItems] = useState([]);
  const [feedback, setFeedback] = useState(null);

  const fetchPlan = useCallback(async (refDate) => {
    setLoadingPlan(true);
    try {
      const { data } = await api.get('/study-plan', {
        params: { weekDate: toDateParam(refDate) },
      });
      setPlan(data);
      setDraftItems(
        (data.items || []).map((it) => ({
          subjectId: it.subjectId,
          hours: Math.floor((it.targetSeconds || 0) / 3600),
          minutes: Math.floor(((it.targetSeconds || 0) % 3600) / 60),
          studiedSeconds: it.studiedSeconds || 0,
        }))
      );
    } catch (err) {
      console.error('Erro ao buscar planejamento:', err);
    } finally {
      setLoadingPlan(false);
    }
  }, []);

  useEffect(() => {
    fetchPlan(weekRefDate);
  }, [fetchPlan, weekRefDate]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const summary = useMemo(() => {
    let targetTotal = 0;
    let studiedTotal = 0;
    draftItems.forEach((it) => {
      targetTotal += (Number(it.hours) || 0) * 3600 + (Number(it.minutes) || 0) * 60;
      studiedTotal += it.studiedSeconds || 0;
    });
    const pct = targetTotal > 0 ? Math.min(100, Math.round((studiedTotal / targetTotal) * 100)) : 0;
    return { targetTotal, studiedTotal, pct };
  }, [draftItems]);

  const handleShiftWeek = (deltaDays) => {
    setWeekRefDate((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + deltaDays);
      return next;
    });
  };

  const handleAddManualRow = () => {
    const usedIds = new Set(draftItems.map((d) => d.subjectId));
    const available = subjects.find((s) => !usedIds.has(s.id)) || subjects[0];
    setDraftItems((prev) => [
      ...prev,
      { subjectId: available?.id || '', hours: 2, minutes: 0, studiedSeconds: 0 },
    ]);
  };

  const handleSaveManualPlan = async () => {
    setSavingPlan(true);
    setFeedback(null);
    try {
      const payloadItems = draftItems
        .filter((it) => it.subjectId)
        .map((it) => ({
          subjectId: it.subjectId,
          targetSeconds: Math.max(
            900,
            (Number(it.hours) || 0) * 3600 + (Number(it.minutes) || 0) * 60
          ),
        }));

      const { data } = await api.post('/study-plan', {
        weekDate: toDateParam(weekRefDate),
        items: payloadItems,
      });
      setPlan(data);
      setFeedback({ type: 'success', text: 'Metas semanais salvas com sucesso!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Erro ao salvar planejamento.',
      });
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700">Planejamento Semanal</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Defina suas metas semanais de horas por matéria e acompanhe automaticamente com seus estudos registrados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddManualRow}
            className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1"
          >
            <Plus size={13} />
            Adicionar Matéria
          </button>

          <button
            type="button"
            disabled={savingPlan}
            onClick={handleSaveManualPlan}
            className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
          >
            <Save size={13} />
            {savingPlan ? 'Salvando...' : 'Salvar Metas'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`slide-down-in flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="p-0.5">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleShiftWeek(-7)}
            className="bg-white hover:bg-gray-100 border border-gray-300 p-1.5 rounded-full text-gray-600"
            title="Semana anterior"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="text-center px-2">
            <p className="text-xs font-bold text-gray-800">
              {plan
                ? `${formatDayMonth(plan.weekStart)} a ${formatDayMonth(plan.weekEnd)}`
                : 'Semana Atual'}
            </p>
            <button
              type="button"
              onClick={() => setWeekRefDate(new Date())}
              className="text-[10px] text-[#5252D4] hover:underline font-medium"
            >
              Voltar para semana atual
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleShiftWeek(7)}
            className="bg-white hover:bg-gray-100 border border-gray-300 p-1.5 rounded-full text-gray-600"
            title="Próxima semana"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="flex-1 min-w-[220px] max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-600">
              Estudado:{' '}
              <strong className="text-gray-900">{formatDuration(summary.studiedTotal)}</strong>
            </span>
            <span className="font-semibold text-gray-600">
              Meta:{' '}
              <strong className="text-[#5252D4]">{formatDuration(summary.targetTotal)}</strong> (
              {summary.pct}%)
            </span>
          </div>
          <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#5252D4] to-emerald-500 progress-bar-fill"
              style={{ width: `${summary.pct}%` }}
            />
          </div>
        </div>
      </div>

      {loadingPlan ? (
        <ListSkeleton rows={4} />
      ) : draftItems.length === 0 ? (
        <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
          <Calendar size={32} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500">Nenhuma meta definida para esta semana.</p>
          <button
            type="button"
            onClick={handleAddManualRow}
            className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-2 rounded-full"
          >
            + Adicionar Primeira Meta
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {draftItems.map((item, idx) => {
            const sub = subjectMap.get(item.subjectId);
            const targetSec =
              (Number(item.hours) || 0) * 3600 + (Number(item.minutes) || 0) * 60;
            const pct =
              targetSec > 0
                ? Math.min(100, Math.round(((item.studiedSeconds || 0) / targetSec) * 100))
                : 0;

            return (
              <div
                key={`${item.subjectId}-${idx}`}
                className="border border-gray-200 rounded-xl p-4 bg-white space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: sub?.color || '#5252D4' }}
                    />
                    <select
                      value={item.subjectId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, subjectId: val } : row))
                        );
                      }}
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-800 bg-white flex-1 max-w-xs"
                    >
                      <option value="">Selecione a matéria</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-gray-500">Meta semanal:</span>
                    <input
                      type="number"
                      min="0"
                      max="80"
                      value={item.hours}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, hours: e.target.value } : row))
                        )
                      }
                      className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-xs text-center font-semibold"
                    />
                    <span className="text-gray-500">h</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={item.minutes}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, minutes: e.target.value } : row
                          )
                        )
                      }
                      className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-xs text-center font-semibold"
                    />
                    <span className="text-gray-500">m</span>

                    <button
                      type="button"
                      onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-gray-400 hover:text-[#CC2947] p-1 ml-1"
                      title="Remover matéria da meta"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full progress-bar-fill"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: sub?.color || '#5252D4',
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-gray-500 shrink-0">
                    {formatDuration(item.studiedSeconds || 0)} / {formatDuration(targetSec)} ({pct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
