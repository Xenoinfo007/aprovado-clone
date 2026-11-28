import React, { useEffect, useState } from 'react';
import { Trash2, X, Check, Search, Pencil } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';

const STUDY_TYPES = [
  { value: 'VIDEO', label: 'Vídeo' },
  { value: 'LEITURA', label: 'Leitura' },
  { value: 'REVISAO', label: 'Revisão' },
  { value: 'QUESTOES', label: 'Questões' },
  { value: 'RESUMO', label: 'Resumo' },
  { value: 'AULA', label: 'Aula' },
];

export default function ActivityModal() {
  const { modalState, closeActivityModal, subjects, saveActivity, deleteActivity } = useStudy();
  const { isOpen, activity, prefill } = modalState;

  const [subjectId, setSubjectId] = useState('');
  const [contentId, setContentId] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [exercisesTotal, setExercisesTotal] = useState(0);
  const [exercisesCorrect, setExercisesCorrect] = useState(0);
  const [studyType, setStudyType] = useState('VIDEO');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const source = activity || prefill || {};
    const dt = source.startedAt ? new Date(source.startedAt) : new Date();
    const totalSec = source.durationSeconds || 0;

    setSubjectId(source.subjectId || subjects[0]?.id || '');
    setContentId(source.contentId || '');
    setContentSearch('');
    setDate(dt.toISOString().slice(0, 10));
    setTime(dt.toTimeString().slice(0, 5));
    setHours(Math.floor(totalSec / 3600));
    setMinutes(Math.floor((totalSec % 3600) / 60));
    setSeconds(totalSec % 60);
    setExercisesTotal(source.exercisesTotal || 0);
    setExercisesCorrect(source.exercisesCorrect || 0);
    setStudyType(source.studyType || 'VIDEO');
    setNotes(source.notes || '');
  }, [isOpen, activity, prefill, subjects]);

  if (!isOpen) return null;

  const currentSubject = subjects.find((s) => s.id === subjectId);
  const filteredContents = (currentSubject?.contents || []).filter((c) =>
    c.title.toLowerCase().includes(contentSearch.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!subjectId) return alert('Selecione uma matéria.');

    const durationSeconds =
      (Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60 + (Number(seconds) || 0);

    const startedAt = new Date(`${date}T${time || '00:00'}:00`).toISOString();

    try {
      setSaving(true);
      await saveActivity(
        {
          subjectId,
          contentId: contentId || null,
          startedAt,
          durationSeconds,
          exercisesTotal: Number(exercisesTotal) || 0,
          exercisesCorrect: Math.min(Number(exercisesCorrect) || 0, Number(exercisesTotal) || 0),
          studyType,
          notes,
        },
        activity?.id || null
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded shadow-2xl w-full max-w-2xl border border-gray-200 overflow-hidden my-auto"
      >
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-2xl font-light text-gray-700 tracking-tight">
            {activity ? 'Editar atividade' : 'Nova atividade'}
          </h2>
          <button
            type="button"
            onClick={closeActivityModal}
            className="text-gray-400 hover:text-gray-700 p-1"
          >
            <X size={20} />
          </button>
        </div>

        {/* Corpo do Formulário */}
        <div className="px-6 py-5 space-y-4 text-sm">
          {/* Matéria */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <label className="sm:col-span-3 sm:text-right text-gray-500 pt-2 text-xs">
              Matéria
            </label>
            <div className="sm:col-span-7 space-y-1">
              <select
                required
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setContentId('');
                }}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm bg-white outline-none focus:border-[#5252D4]"
              >
                <option value="">Escolha uma matéria</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-[#5252D4] hover:underline font-medium"
              >
                Editar matéria <Pencil size={11} />
              </button>
            </div>
          </div>

          {/* Conteúdo com busca */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <label className="sm:col-span-3 sm:text-right text-gray-500 pt-2 text-xs">
              Conteúdo
            </label>
            <div className="sm:col-span-7 space-y-2">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={contentSearch}
                  onChange={(e) => setContentSearch(e.target.value)}
                  placeholder="Filtrar conteúdo..."
                  className="w-full border border-gray-200 rounded pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#5252D4]"
                />
              </div>
              <select
                value={contentId}
                onChange={(e) => setContentId(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm bg-white outline-none focus:border-[#5252D4]"
              >
                <option value="">Escolha um conteúdo</option>
                {filteredContents.map((cnt) => (
                  <option key={cnt.id} value={cnt.id}>
                    {cnt.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Início (Data e Horário) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <label className="sm:col-span-3 sm:text-right text-gray-500 text-xs">Início</label>
            <div className="sm:col-span-7 flex gap-2">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="border border-gray-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#5252D4]"
              />
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="border border-gray-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#5252D4]"
              />
            </div>
          </div>

          {/* Duração (Horas, Min, Seg) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <label className="sm:col-span-3 sm:text-right text-gray-500 text-xs">Duração</label>
            <div className="sm:col-span-7 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className="w-14 border border-gray-300 rounded px-2 py-1.5 text-xs text-center outline-none focus:border-[#5252D4]"
                />
                <span className="text-xs font-bold text-gray-700">Horas</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className="w-14 border border-gray-300 rounded px-2 py-1.5 text-xs text-center outline-none focus:border-[#5252D4]"
                />
                <span className="text-xs font-bold text-gray-700">Min</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={seconds}
                  onChange={(e) => setSeconds(e.target.value)}
                  className="w-14 border border-gray-300 rounded px-2 py-1.5 text-xs text-center outline-none focus:border-[#5252D4]"
                />
                <span className="text-xs font-bold text-gray-700">Seg</span>
              </div>
            </div>
          </div>

          {/* Registro de exercícios */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <label className="sm:col-span-3 sm:text-right text-gray-500 pt-4 text-xs">
              Registro de exercícios
            </label>
            <div className="sm:col-span-7 flex gap-4">
              <div>
                <span className="block text-[11px] font-bold text-gray-700 mb-1">Quantidade</span>
                <input
                  type="number"
                  min="0"
                  value={exercisesTotal}
                  onChange={(e) => setExercisesTotal(e.target.value)}
                  className="w-20 border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#5252D4]"
                />
              </div>
              <div>
                <span className="block text-[11px] font-bold text-gray-700 mb-1">Acertos</span>
                <input
                  type="number"
                  min="0"
                  max={exercisesTotal}
                  value={exercisesCorrect}
                  onChange={(e) => setExercisesCorrect(e.target.value)}
                  className="w-20 border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#5252D4]"
                />
              </div>
            </div>
          </div>

          {/* Tipo de estudos */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <label className="sm:col-span-3 sm:text-right text-gray-500 text-xs">
              Tipo de estudos
            </label>
            <div className="sm:col-span-4">
              <select
                value={studyType}
                onChange={(e) => setStudyType(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white outline-none focus:border-[#5252D4]"
              >
                {STUDY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Anotações */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <label className="sm:col-span-3 sm:text-right text-gray-500 pt-2 text-xs">
              Anotações
            </label>
            <div className="sm:col-span-7">
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Continuar terceiro vídeo sobre Análise Combinatória..."
                className="w-full border border-gray-300 rounded p-2.5 text-xs outline-none focus:border-[#5252D4]"
              />
            </div>
          </div>
        </div>

        {/* Rodapé de Ações */}
        <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
          <div>
            {activity && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Tem certeza que deseja excluir esta atividade?')) {
                    deleteActivity(activity.id);
                  }
                }}
                className="bg-white border border-gray-300 hover:border-red-400 hover:text-[#CC2947] text-gray-700 text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors"
              >
                <Trash2 size={13} />
                Excluir atividade
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeActivityModal}
              className="bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
            >
              <X size={13} />
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="bg-[#CC2947] hover:bg-[#B01F3B] disabled:opacity-60 text-white text-xs font-medium px-5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors"
            >
              <Check size={13} />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}