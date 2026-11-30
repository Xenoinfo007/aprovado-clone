import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Clock,
  Trash2,
  RotateCcw,
  Calendar,
  Sparkles,
  Filter,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { REVIEW_METHODS, getReviewMethodMeta } from '../utils/studyConstants';
import { ListSkeleton } from '../components/common/SkeletonLoaders';

function formatDateBR(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

function getLocalDateKey(dateInput) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function Reviews() {
  const { subjects = [] } = useStudy();

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDENTE'); // 'PENDENTE' | 'CONCLUIDA' | 'TODAS'
  const [methodFilter, setMethodFilter] = useState(''); // '' | 'FLASHCARDS' | 'QUESTOES' | 'RESUMOS'

  // Formulário de nova revisão
  const [showForm, setShowForm] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [contentId, setContentId] = useState('');
  const [method, setMethod] = useState('FLASHCARDS');
  const [scheduleMode, setScheduleMode] = useState('cycle'); // 'cycle' (1/7/30d) | 'single'
  const [singleDate, setSingleDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return getLocalDateKey(tomorrow);
  });
  const [saving, setSaving] = useState(false);

  const fetchReviews = useCallback(async () => {
    try {
      const { data } = await api.get('/reviews');
      setReviews(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Erro ao buscar revisões:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const availableContents = selectedSubject?.contents || [];
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (statusFilter !== 'TODAS' && r.status !== statusFilter) return false;
      if (methodFilter && (r.method || 'QUESTOES') !== methodFilter) return false;
      return true;
    });
  }, [reviews, statusFilter, methodFilter]);

  const counts = useMemo(() => {
    let pending = 0;
    let overdue = 0;
    let completed = 0;
    const byMethod = { FLASHCARDS: 0, QUESTOES: 0, RESUMOS: 0 };

    reviews.forEach((r) => {
      if (r.status === 'PENDENTE') {
        pending += 1;
        if (getLocalDateKey(r.scheduledFor) < todayKey) overdue += 1;
        const m = r.method || 'QUESTOES';
        if (byMethod[m] !== undefined) byMethod[m] += 1;
      } else {
        completed += 1;
      }
    });

    return { pending, overdue, completed, byMethod };
  }, [reviews, todayKey]);

  const handleCreateReview = async (e) => {
    e.preventDefault();
    if (!subjectId || saving) return;

    setSaving(true);
    try {
      const payload =
        scheduleMode === 'cycle'
          ? {
              subjectId,
              contentId: contentId || null,
              intervals: [1, 7, 30],
              method,
            }
          : {
              subjectId,
              contentId: contentId || null,
              scheduledFor: new Date(`${singleDate}T09:00:00`).toISOString(),
              intervalDays: 1,
              method,
            };

      await api.post('/reviews', payload);
      await fetchReviews();
      setShowForm(false);
      setContentId('');
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao agendar revisão.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (review) => {
    try {
      if (review.status === 'PENDENTE') {
        const { data } = await api.patch(`/reviews/${review.id}/complete`, {
          method: review.method,
        });
        setReviews((prev) => prev.map((r) => (r.id === review.id ? data : r)));
      } else {
        const { data } = await api.patch(`/reviews/${review.id}`, {
          status: 'PENDENTE',
        });
        setReviews((prev) => prev.map((r) => (r.id === review.id ? data : r)));
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao atualizar revisão.');
    }
  };

  const handleChangeReviewMethod = async (reviewId, newMethod) => {
    try {
      const { data } = await api.patch(`/reviews/${reviewId}`, { method: newMethod });
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? data : r)));
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao alterar método de revisão.');
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Deseja excluir esta revisão?')) return;
    try {
      await api.delete(`/reviews/${reviewId}`);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao excluir revisão.');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700">Revisões Programadas</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Organize suas revisões espaçadas escolhendo o método ideal: Flashcards, Questões ou Resumos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
        >
          <Plus
            size={14}
            className={`transition-transform duration-200 ${showForm ? 'rotate-45' : ''}`}
          />
          Agendar Revisão
        </button>
      </div>

      {/* Cards de Resumo por Método de Revisão */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {REVIEW_METHODS.map((m) => {
          const MethodIcon = m.icon;
          const active = methodFilter === m.value;
          return (
            <button
              key={m.value}
              type="button"
              onClick={() => setMethodFilter((prev) => (prev === m.value ? '' : m.value))}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                active
                  ? 'border-[#5252D4] bg-indigo-50/60 ring-1 ring-[#5252D4]'
                  : 'border-gray-200 bg-gray-50/60 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${m.badge}`}
                >
                  <MethodIcon size={13} />
                  {m.label}
                </span>
                <span className="text-lg font-bold text-gray-700">
                  {counts.byMethod[m.value] || 0}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-2">{m.description}</p>
            </button>
          );
        })}
      </div>

      {/* Formulário de Agendamento */}
      {showForm && (
        <form
          onSubmit={handleCreateReview}
          className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Matéria *</label>
              <select
                required
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setContentId('');
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-gray-800"
              >
                <option value="">Selecione uma matéria</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Conteúdo (opcional)
              </label>
              <select
                value={contentId}
                onChange={(e) => setContentId(e.target.value)}
                disabled={availableContents.length === 0}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-gray-800 disabled:bg-gray-100"
              >
                <option value="">Revisão geral da matéria</option>
                {availableContents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Seletor visual de Método de Revisão */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">
              Método de Revisão
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {REVIEW_METHODS.map((m) => {
                const MethodIcon = m.icon;
                const selected = method === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setMethod(m.value)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-[#5252D4] text-white border-[#5252D4] shadow-sm'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                    }`}
                  >
                    <MethodIcon size={14} />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="radio"
                name="scheduleMode"
                checked={scheduleMode === 'cycle'}
                onChange={() => setScheduleMode('cycle')}
              />
              <Sparkles size={13} className="text-[#5252D4]" />
              Ciclo espaçado automático (24h, 7 dias e 30 dias)
            </label>

            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="radio"
                name="scheduleMode"
                checked={scheduleMode === 'single'}
                onChange={() => setScheduleMode('single')}
              />
              Data específica:
              {scheduleMode === 'single' && (
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="border border-gray-300 rounded px-2 py-1 text-xs bg-white"
                />
              )}
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="bg-white border border-gray-300 text-gray-600 text-xs font-medium px-4 py-1.5 rounded-full"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-[#CC2947] hover:bg-[#B01F3B] disabled:opacity-60 text-white text-xs font-medium px-5 py-1.5 rounded-full"
            >
              {saving ? 'Agendando...' : 'Salvar Revisão'}
            </button>
          </div>
        </form>
      )}

      {/* Filtros de status e método */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'PENDENTE', label: `Pendentes (${counts.pending})` },
            { id: 'CONCLUIDA', label: `Concluídas (${counts.completed})` },
            { id: 'TODAS', label: `Todas (${reviews.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Filter size={13} />
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="border border-gray-300 rounded-full px-3 py-1 text-xs bg-white text-gray-700"
          >
            <option value="">Todos os métodos</option>
            {REVIEW_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista de Revisões */}
      {loading ? (
        <ListSkeleton rows={4} />
      ) : filteredReviews.length === 0 ? (
        <div className="text-center py-12 space-y-2 border border-dashed border-gray-200 rounded-xl">
          <Calendar size={30} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500">Nenhuma revisão encontrada para este filtro.</p>
          <p className="text-xs text-gray-400">
            Clique em <strong>Agendar Revisão</strong> para programar revisões por Flashcards, Questões ou Resumos.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredReviews.map((rev) => {
            const isDone = rev.status === 'CONCLUIDA';
            const dateKey = getLocalDateKey(rev.scheduledFor);
            const isOverdue = !isDone && dateKey < todayKey;
            const isToday = !isDone && dateKey === todayKey;
            const methodMeta = getReviewMethodMeta(rev.method);
            const MethodIcon = methodMeta.icon;

            return (
              <div
                key={rev.id}
                className={`pro-card-hover flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${
                  isDone
                    ? 'bg-gray-50/70 border-gray-200 opacity-75'
                    : isOverdue
                    ? 'bg-rose-50/40 border-rose-200'
                    : isToday
                    ? 'bg-white border-indigo-200 shadow-[0_1px_3px_rgba(82,82,212,0.08)]'
                    : 'bg-white border-gray-200'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span
                    className="w-3 h-3 rounded-full mt-1 shrink-0"
                    style={{ backgroundColor: rev.subject?.color || '#5252D4' }}
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          isDone ? 'line-through text-gray-500' : 'text-gray-800'
                        }`}
                      >
                        {rev.subject?.name || 'Matéria'}
                      </span>

                      {rev.content?.title && (
                        <span className="text-xs text-gray-500">• {rev.content.title}</span>
                      )}

                      <span className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {rev.reviewNumber}ª revisão ({rev.intervalDays}d)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Clock size={12} />
                        {isDone
                          ? `Concluída em ${formatDateBR(rev.completedAt || rev.scheduledFor)}`
                          : `Agendada para ${formatDateBR(rev.scheduledFor)}`}
                      </span>

                      {isOverdue && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                          Atrasada
                        </span>
                      )}
                      {isToday && (
                        <span className="text-[10px] font-bold text-[#5252D4] bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                          Para hoje
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Método de Revisão + Ações */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isDone ? (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${methodMeta.badge}`}
                    >
                      <MethodIcon size={12} />
                      {methodMeta.label}
                    </span>
                  ) : (
                    <select
                      value={rev.method || 'QUESTOES'}
                      onChange={(e) => handleChangeReviewMethod(rev.id, e.target.value)}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border cursor-pointer ${methodMeta.badge}`}
                      title="Alterar método de revisão"
                    >
                      {REVIEW_METHODS.map((m) => (
                        <option key={m.value} value={m.value} className="bg-white text-gray-800">
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleComplete(rev)}
                    className={`text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1 ${
                      isDone
                        ? 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {isDone ? (
                      <>
                        <RotateCcw size={12} />
                        Reabrir
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={13} />
                        Concluir
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteReview(rev.id)}
                    className="p-1.5 text-gray-400 hover:text-[#CC2947] rounded hover:bg-gray-100"
                    title="Excluir revisão"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
