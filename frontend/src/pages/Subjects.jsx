import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  BookOpen,
  Clock,
  FileText,
} from 'lucide-react';
import { api } from '../services/api';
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
  const studyCtx = useStudy();
  const { activities = [] } = studyCtx;

  const [subjects, setSubjects] = useState(studyCtx.subjects || []);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  // Estado de criação de nova matéria
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLOR_PALETTE[0]);

  // Estado de edição de matéria
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#5252D4');

  // Estado de novo conteúdo por matéria
  const [newContentTitle, setNewContentTitle] = useState('');

  // Sincroniza o contexto global (para atualizar rodapé e modal automaticamente)
  const syncGlobalContext = async () => {
    if (typeof studyCtx.refreshData === 'function') await studyCtx.refreshData();
    else if (typeof studyCtx.fetchData === 'function') await studyCtx.fetchData();
    else if (typeof studyCtx.loadData === 'function') await studyCtx.loadData();
    else if (typeof studyCtx.fetchSubjects === 'function') await studyCtx.fetchSubjects();
  };

  const fetchSubjects = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/subjects');
      setSubjects(data);
    } catch (err) {
      console.error('Erro ao buscar matérias:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

  // Soma o tempo estudado por matéria usando as atividades já carregadas
  const timeBySubject = useMemo(() => {
    const map = {};
    activities.forEach((act) => {
      map[act.subjectId] = (map[act.subjectId] || 0) + (act.durationSeconds || 0);
    });
    return map;
  }, [activities]);

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const { data } = await api.post('/subjects', {
        name: newName.trim(),
        color: newColor,
      });
      setSubjects((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      setNewName('');
      setShowNewForm(false);
      setExpandedId(data.id);
      await syncGlobalContext();
    } catch (err) {
      console.error('Erro ao criar matéria:', err);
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
      const { data } = await api.put(`/subjects/${id}`, {
        name: editName.trim(),
        color: editColor,
      });
      setSubjects((prev) => prev.map((s) => (s.id === id ? data : s)));
      setEditingId(null);
      await syncGlobalContext();
    } catch (err) {
      console.error('Erro ao editar matéria:', err);
    }
  };

  const handleDeleteSubject = async (sub) => {
    const ok = window.confirm(
      `Excluir a matéria "${sub.name}"? Todos os conteúdos e atividades vinculados a ela também serão removidos.`
    );
    if (!ok) return;
    try {
      await api.delete(`/subjects/${sub.id}`);
      setSubjects((prev) => prev.filter((s) => s.id !== sub.id));
      if (expandedId === sub.id) setExpandedId(null);
      await syncGlobalContext();
    } catch (err) {
      console.error('Erro ao excluir matéria:', err);
    }
  };

  const handleAddContent = async (e, subjectId) => {
    e.preventDefault();
    if (!newContentTitle.trim()) return;
    try {
      const { data } = await api.post(`/subjects/${subjectId}/contents`, {
        title: newContentTitle.trim(),
      });
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId ? { ...s, contents: [...(s.contents || []), data] } : s
        )
      );
      setNewContentTitle('');
      await syncGlobalContext();
    } catch (err) {
      console.error('Erro ao adicionar conteúdo:', err);
    }
  };

  const handleDeleteContent = async (subjectId, contentId) => {
    try {
      await api.delete(`/subjects/contents/${contentId}`);
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId
            ? { ...s, contents: (s.contents || []).filter((c) => c.id !== contentId) }
            : s
        )
      );
      await syncGlobalContext();
    } catch (err) {
      console.error('Erro ao excluir conteúdo:', err);
    }
  };

  return (
    <div className="bg-white rounded border border-gray-200 shadow-sm p-6 space-y-6">
      {/* Cabeçalho */}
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
          <Plus size={14} />
          Nova Matéria
        </button>
      </div>

      {/* Formulário de Nova Matéria */}
      {showNewForm && (
        <form
          onSubmit={handleCreateSubject}
          className="bg-gray-50 border border-gray-200 rounded p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              required
              autoFocus
              placeholder="Nome da matéria (ex.: Matemática, Direito Penal...)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 min-w-[220px] border border-gray-300 rounded px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
            />

            <div className="flex items-center gap-1.5">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  className={`w-6 h-6 rounded-full transition-transform ${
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
              className="bg-[#CC2947] hover:bg-[#B01F3B] text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
            >
              <Check size={13} />
              Salvar Matéria
            </button>
          </div>
        </form>
      )}

      {/* Lista de Matérias */}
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
                className="border border-gray-200 rounded overflow-hidden transition-shadow hover:shadow-sm"
              >
                {/* Linha principal da Matéria */}
                <div
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border-l-4"
                  style={{ borderLeftColor: sub.color || '#5252D4' }}
                >
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-3 flex-1">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="border border-gray-300 rounded px-2.5 py-1 text-xs flex-1 min-w-[180px]"
                      />
                      <div className="flex items-center gap-1">
                        {COLOR_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`w-5 h-5 rounded-full ${
                              editColor === c ? 'ring-2 ring-offset-1 ring-gray-700' : ''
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
                        <span className="text-gray-400">
                          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </span>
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

                {/* Painel Expandido: Conteúdos da Matéria */}
                {isExpanded && (
                  <div className="bg-gray-50/70 border-t border-gray-100 px-6 py-4 space-y-3">
                    <form
                      onSubmit={(e) => handleAddContent(e, sub.id)}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        placeholder={`Adicionar conteúdo em ${sub.name}...`}
                        value={newContentTitle}
                        onChange={(e) => setNewContentTitle(e.target.value)}
                        className="flex-1 min-w-[200px] border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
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
                      <ul className="divide-y divide-gray-200/70 bg-white border border-gray-200 rounded">
                        {sub.contents.map((content) => (
                          <li
                            key={content.id}
                            className="flex items-center justify-between px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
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