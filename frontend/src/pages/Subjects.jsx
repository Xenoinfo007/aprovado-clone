import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ChevronRight,
  Check,
  X,
  BookOpen,
  Clock,
  FileText,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';

const COLOR_PALETTE = [
  '#5252D4',
  '#CC2947',
  '#10B981',
  '#F59E0B',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#EA580C',
  '#475569',
];

export default function Subjects() {
  const {
    subjects,
    activities,
    loading,
    createSubject,
    updateSubject,
    deleteSubject,
    addContent,
    deleteContent,
  } = useStudy();

  const [expandedId, setExpandedId] = useState(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLOR_PALETTE[0]);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#5252D4');

  const [newContentTitle, setNewContentTitle] = useState('');

  const timeBySubject = useMemo(() => {
    const map = {};
    activities.forEach((act) => {
      map[act.subjectId] = (map[act.subjectId] || 0) + (act.durationSeconds || 0);
    });
    return map;
  }, [activities]);

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      const data = await createSubject(newName.trim(), newColor);
      setNewName('');
      setShowNewForm(false);
      setExpandedId(data.id);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Falha de conexão com o banco local.';
      alert(`Não foi possível criar a matéria: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (sub) => {
    setEditingId(sub.id);
    setEditName(sub.name);
    setEditColor(sub.color || '#5252D4');
  };

  const handleSaveEdit = async (id) => {
    if (!editName.trim()) return;
    try {
      await updateSubject(id, editName.trim(), editColor);
      setEditingId(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao editar matéria.');
    }
  };

  const handleDeleteSubject = async (sub) => {
    const ok = window.confirm(
      `Excluir a matéria "${sub.name}"? Todos os conteúdos e atividades vinculados a ela também serão removidos.`
    );
    if (!ok) return;
    try {
      await deleteSubject(sub.id);
      if (expandedId === sub.id) setExpandedId(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao excluir matéria.');
    }
  };

  const handleAddContent = async (e, subjectId) => {
    e.preventDefault();
    if (!newContentTitle.trim()) return;
    try {
      await addContent(subjectId, newContentTitle.trim());
      setNewContentTitle('');
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao adicionar conteúdo.');
    }
  };

  const handleDeleteContent = async (subjectId, contentId) => {
    try {
      await deleteContent(subjectId, contentId);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao excluir conteúdo.');
    }
  };

  return (
    <div className="bg-white rounded border border-gray-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700">Matérias e Conteúdos</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Organize suas disciplinas e cadastre os tópicos do edital para detalhar seus estudos.
          </p>
        </div>

        <button
          onClick={() => setShowNewForm((v) => !v)}
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
        >
          <Plus size={14} className={`transition-transform duration-200 ${showNewForm ? 'rotate-45' : ''}`} />
          Nova Matéria
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreateSubject}
          className="slide-down-in bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              required
              autoFocus
              placeholder="Nome da matéria (ex.: Matemática, Direito Penal...)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 min-w-[220px] border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
            />

            <div className="flex items-center gap-1.5">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  className={`color-swatch w-6 h-6 rounded-full ${
                    newColor === c ? 'ring-2 ring-offset-2 ring-gray-700 scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="bg-white border border-gray-300 text-gray-600 text-xs font-medium px-4 py-1.5 rounded-full"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-[#CC2947] hover:bg-[#B01F3B] disabled:opacity-60 text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
            >
              <Check size={13} />
              {saving ? 'Salvando...' : 'Salvar Matéria'}
            </button>
          </div>
        </form>
      )}

      {loading && subjects.length === 0 ? (
        <p className="text-center text-xs text-gray-400 py-10">Carregando matérias...</p>
      ) : subjects.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <BookOpen size={32} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500">Nenhuma matéria cadastrada ainda.</p>
          <p className="text-xs text-gray-400">
            Clique em <strong>Nova Matéria</strong> acima para começar.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {subjects.map((sub) => {
            const isExpanded = expandedId === sub.id;
            const isEditing = editingId === sub.id;
            const contentsCount = sub.contents?.length || 0;
            const totalSeconds = timeBySubject[sub.id] || 0;

            return (
              <div
                key={sub.id}
                className="subject-card-anim border border-gray-200 rounded-lg overflow-hidden"
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border-l-4"
                  style={{ borderLeftColor: sub.color || '#5252D4' }}
                >
                  {isEditing ? (
                    <div className="slide-down-in flex flex-wrap items-center gap-3 flex-1">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="border border-gray-300 rounded-lg px-2.5 py-1 text-xs flex-1 min-w-[180px]"
                      />
                      <div className="flex items-center gap-1">
                        {COLOR_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`color-swatch w-5 h-5 rounded-full ${
                              editColor === c ? 'ring-2 ring-offset-1 ring-gray-700 scale-110' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleSaveEdit(sub.id)}
                          className="bg-emerald-600 text-white p-1.5 rounded-full hover:bg-emerald-700"
                          title="Salvar"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="bg-gray-200 text-gray-600 p-1.5 rounded-full hover:bg-gray-300"
                          title="Cancelar"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setExpandedId(isExpanded ? null : sub.id);
                          setNewContentTitle('');
                        }}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-[200px]"
                      >
                        <ChevronRight
                          size={16}
                          className={`text-gray-400 transition-transform duration-200 ${
                            isExpanded ? 'rotate-90 text-[#5252D4]' : ''
                          }`}
                        />
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color || '#5252D4' }}
                        />
                        <span className="text-sm font-semibold text-gray-700">{sub.name}</span>
                      </button>

                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span className="flex items-center gap-1" title="Conteúdos cadastrados">
                          <FileText size={13} className="text-gray-400" />
                          {contentsCount} {contentsCount === 1 ? 'conteúdo' : 'conteúdos'}
                        </span>
                        <span className="flex items-center gap-1" title="Tempo total estudado">
                          <Clock size={13} className="text-gray-400" />
                          {formatDuration(totalSeconds)}
                        </span>

                        <div className="flex items-center gap-1 pl-2 border-l border-gray-100">
                          <button
                            onClick={() => startEditing(sub)}
                            className="p-1.5 text-gray-400 hover:text-[#5252D4] rounded hover:bg-gray-100"
                            title="Editar matéria"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteSubject(sub)}
                            className="p-1.5 text-gray-400 hover:text-[#CC2947] rounded hover:bg-gray-100"
                            title="Excluir matéria"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {isExpanded && (
                  <div className="slide-down-in bg-gray-50/70 border-t border-gray-100 px-6 py-4 space-y-3">
                    <form
                      onSubmit={(e) => handleAddContent(e, sub.id)}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        placeholder={`Adicionar conteúdo em ${sub.name}...`}
                        value={newContentTitle}
                        onChange={(e) => setNewContentTitle(e.target.value)}
                        className="flex-1 min-w-[200px] border border-gray-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                      />
                      <button
                        type="submit"
                        className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1"
                      >
                        <Plus size={13} />
                        Adicionar conteúdo
                      </button>
                    </form>

                    {contentsCount === 0 ? (
                      <p className="text-xs text-gray-400 italic py-1">
                        Nenhum conteúdo cadastrado nesta matéria ainda.
                      </p>
                    ) : (
                      <ul className="divide-y divide-gray-200/70 bg-white border border-gray-200 rounded-lg overflow-hidden">
                        {sub.contents.map((content) => (
                          <li
                            key={content.id}
                            className="activity-card-anim flex items-center justify-between px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                          >
                            <span>{content.title}</span>
                            <button
                              onClick={() => handleDeleteContent(sub.id, content.id)}
                              className="text-gray-400 hover:text-[#CC2947] p-1"
                              title="Excluir conteúdo"
                            >
                              <Trash2 size={13} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
