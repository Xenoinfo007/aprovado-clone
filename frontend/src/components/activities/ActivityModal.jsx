import React, { useEffect, useState } from 'react';
import { X, Check, Trash2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { STUDY_METHODS } from '../../utils/studyConstants';

function toLocalDateInput(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTimeInput(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return '09:00';
  const h = String(dt.getHours()).padStart(2, '0');
  const m = String(dt.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export default function ActivityModal() {
  const { subjects = [], modalState, closeActivityModal, saveActivity, deleteActivity } = useStudy();
  const { isOpen, activity, prefill } = modalState || {};

  const [subjectId, setSubjectId] = useState('');
  const [contentId, setContentId] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('09:00');
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [studyType, setStudyType] = useState('VIDEO');
  const [exercisesTotal, setExercisesTotal] = useState(0);
  const [exercisesCorrect, setExercisesCorrect] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (activity) {
      setSubjectId(activity.subjectId || '');
      setContentId(activity.contentId || '');
      setDateStr(toLocalDateInput(activity.startedAt));
      setTimeStr(toLocalTimeInput(activity.startedAt));
      const totalSec = Math.max(0, Number(activity.durationSeconds) || 0);
      setHours(Math.floor(totalSec / 3600));
      setMinutes(Math.floor((totalSec % 3600) / 60));
      setSeconds(totalSec % 60);
      setStudyType(activity.studyType || 'VIDEO');
      setExercisesTotal(activity.exercisesTotal || 0);
      setExercisesCorrect(activity.exercisesCorrect || 0);
      setNotes(activity.notes || '');
    } else {
      setSubjectId(prefill?.subjectId || subjects[0]?.id || '');
      setContentId(prefill?.contentId || '');
      setDateStr(toLocalDateInput(prefill?.startedAt));
      setTimeStr(toLocalTimeInput(prefill?.startedAt));
      setHours(1);
      setMinutes(0);
      setSeconds(0);
      setStudyType(prefill?.studyType || 'VIDEO');
      setExercisesTotal(0);
      setExercisesCorrect(0);
      setNotes(prefill?.notes || '');
    }
  }, [isOpen, activity, prefill, subjects]);

  if (!isOpen) return null;

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const availableContents = selectedSubject?.contents || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!subjectId || saving) return;

    const durationSeconds =
      (Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60 + (Number(seconds) || 0);
    const startedAt = new Date(`${dateStr || toLocalDateInput()}T${timeStr || '09:00'}:00`).toISOString();

    setSaving(true);
    try {
      await saveActivity(
        {
          subjectId,
          contentId: contentId || null,
          startedAt,
          durationSeconds: Math.max(0, durationSeconds),
          studyType,
          exercisesTotal: Number(exercisesTotal) || 0,
          exercisesCorrect: Math.min(Number(exercisesCorrect) || 0, Number(exercisesTotal) || 0),
          notes: notes.trim() || null,
        },
        activity?.id || null
      );
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar atividade.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activity?.id) return;
    if (!window.confirm('Deseja excluir esta atividade?')) return;
    try {
      await deleteActivity(activity.id);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao excluir atividade.');
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="modal-panel bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-800">
            {activity ? 'Editar Atividade' : 'Nova Atividade de Estudo'}
          </h3>
          <button
            type="button"
            onClick={closeActivityModal}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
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
                <option value="">Sem conteúdo específico</option>
                {availableContents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Data</label>
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Horário de Início
              </label>
              <input
                type="time"
                required
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Duração</label>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="block text-[10px] text-gray-400 mb-0.5">Horas</span>
                <input
                  type="number"
                  min="0"
                  max="24"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <span className="block text-[10px] text-gray-400 mb-0.5">Minutos</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <span className="block text-[10px] text-gray-400 mb-0.5">Segundos</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={seconds}
                  onChange={(e) => setSeconds(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Método de Estudo
            </label>
            <select
              value={studyType}
              onChange={(e) => setStudyType(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-gray-800"
            >
              {STUDY_METHODS.map((t) => (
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
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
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
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Anotações</label>
            <textarea
              rows={3}
              placeholder="Onde parou, observações ou tópicos importantes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            {activity ? (
              <button
                type="button"
                onClick={handleDelete}
                className="text-[#CC2947] hover:bg-rose-50 text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1"
              >
                <Trash2 size={13} />
                Excluir
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeActivityModal}
                className="bg-white border border-gray-300 text-gray-700 text-xs font-medium px-4 py-1.5 rounded-full"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-medium px-5 py-1.5 rounded-full flex items-center gap-1"
              >
                <Check size={13} />
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
