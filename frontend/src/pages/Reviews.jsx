import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle2, Trash2, Calendar } from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';

const INTERVALS = [1, 7, 30, 60, 90, 120];

export default function Reviews() {
  const { subjects } = useStudy();
  const [tab, setTab] = useState('PENDENTE');
  const [filterSubject, setFilterSubject] = useState('');
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(false);

  const [newSubjectId, setNewSubjectId] = useState('');
  const [newContentId, setNewContentId] = useState('');
  const [newInterval, setNewInterval] = useState(1);

  const selectedSubject = subjects.find((s) => s.id === newSubjectId);
  const availableContents = selectedSubject?.contents || [];

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/reviews');
      setReviews(data);
    } catch (err) {
      console.error('Erro ao buscar revisões:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, []);

  const addReview = async (e) => {
    e.preventDefault();
    if (!newSubjectId) return;
    try {
      const { data } = await api.post('/reviews', {
        subjectId: newSubjectId,
        contentId: newContentId || null,
        intervalDays: Number(newInterval),
      });
      setReviews((prev) => [data, ...prev]);
      setNewSubjectId('');
      setNewContentId('');
    } catch (err) {
      console.error('Erro ao criar revisão:', err);
    }
  };

  const completeReview = async (id) => {
    try {
      const { data } = await api.patch(`/reviews/${id}/complete`, { scheduleNext: true });
      setReviews((prev) => {
        const updated = prev.map((r) => (r.id === id ? data.completed : r));
        return data.nextReview ? [...updated, data.nextReview] : updated;
      });
    } catch (err) {
      console.error('Erro ao concluir revisão:', err);
    }
  };

  const deleteReview = async (id) => {
    try {
      await api.delete(`/reviews/${id}`);
      setReviews((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error('Erro ao excluir revisão:', err);
    }
  };

  const filtered = reviews.filter(
    (r) => r.status === tab && (!filterSubject || r.subjectId === filterSubject)
  );

  const counts = {
    PENDENTE: reviews.filter((r) => r.status === 'PENDENTE').length,
    AGENDADA: reviews.filter((r) => r.status === 'AGENDADA').length,
    CONCLUIDA: reviews.filter((r) => r.status === 'CONCLUIDA').length,
  };

  return (
    <div className="space-y-0">
      <div className="flex">
        {[
          { id: 'PENDENTE', label: `Pendentes (${counts.PENDENTE})` },
          { id: 'AGENDADA', label: `Agendadas (${counts.AGENDADA})` },
          { id: 'CONCLUIDA', label: `Concluídas (${counts.CONCLUIDA})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-5 py-2.5 text-xs font-semibold uppercase tracking-wide border-t border-l border-r rounded-t ${
              tab === t.id
                ? 'bg-white text-gray-800 border-gray-200'
                : 'bg-gray-200/80 text-gray-500 border-transparent hover:bg-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-b rounded-tr border border-gray-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <h2 className="text-2xl font-light text-gray-700">Revisão de Estudos</h2>

          <form onSubmit={addReview} className="flex flex-wrap items-center gap-2">
            <select
              required
              value={newSubjectId}
              onChange={(e) => {
                setNewSubjectId(e.target.value);
                setNewContentId('');
              }}
              className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white"
            >
              <option value="">Matéria...</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {availableContents.length > 0 && (
              <select
                value={newContentId}
                onChange={(e) => setNewContentId(e.target.value)}
                className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white"
              >
                <option value="">Conteúdo (opcional)</option>
                {availableContents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            <select
              value={newInterval}
              onChange={(e) => setNewInterval(e.target.value)}
              className="border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white"
            >
              {INTERVALS.map((d) => (
                <option key={d} value={d}>
                  {d} {d === 1 ? 'dia' : 'dias'}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
            >
              <Plus size={13} />
              Nova Revisão
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-3 space-y-2 border-r border-gray-100 pr-4">
            <label className="text-xs text-gray-400 block">Filtrar por Matéria</label>
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 text-xs bg-white"
            >
              <option value="">Todas Matérias</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-9 space-y-4">
            <h3 className="text-lg font-light text-gray-500">
              {tab === 'PENDENTE' ? 'Para revisar' : tab === 'AGENDADA' ? 'Próximas' : 'Histórico'} (
              {filtered.length})
            </h3>

            {loading && reviews.length === 0 ? (
              <p className="text-xs text-gray-400 py-8">Carregando revisões...</p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-gray-400 py-8">Nenhuma revisão nesta aba.</p>
            ) : (
              filtered.map((rev) => (
                <div
                  key={rev.id}
                  className="border-b border-gray-100 pb-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: rev.subject?.color || '#5252D4' }}
                      />
                      <span className="text-sm font-semibold text-gray-700">
                        {rev.subject?.name || 'Matéria'}
                      </span>
                      {rev.content?.title && (
                        <span className="text-xs text-gray-400">• {rev.content.title}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {INTERVALS.map((days) => {
                        const active = rev.intervalDays === days;
                        return (
                          <span
                            key={days}
                            className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center ${
                              active
                                ? 'bg-[#5252D4] text-white shadow-sm'
                                : 'bg-gray-100 text-gray-400'
                            }`}
                          >
                            {days}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400 flex items-center gap-1">
                      <Calendar size={12} />
                      {new Date(rev.scheduledFor).toLocaleDateString('pt-BR')}
                    </span>
                    <span className="text-xs italic text-gray-400">
                      {rev.intervalDays} {rev.intervalDays === 1 ? 'dia' : 'dias'}
                    </span>
                    {rev.status !== 'CONCLUIDA' && (
                      <button
                        onClick={() => completeReview(rev.id)}
                        className="text-emerald-600 hover:text-emerald-700"
                        title="Concluir e agendar próxima revisão"
                      >
                        <CheckCircle2 size={18} />
                      </button>
                    )}
                    <button
                      onClick={() => deleteReview(rev.id)}
                      className="text-gray-400 hover:text-[#CC2947]"
                      title="Excluir"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}