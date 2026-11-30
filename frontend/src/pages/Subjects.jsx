import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  BookOpen,
  Clock,
  FileText,
  Upload,
  Download,
  StickyNote,
  Layers,
  CheckCircle2,
  AlertCircle,
  Palette,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatDuration, formatTimeHHMM } from '../utils/formatters';
import { getStudyMethodMeta } from '../utils/studyConstants';

const INITIAL_SUBJECT_ACTIVITIES = 25;
const SUBJECT_ACTIVITIES_STEP = 30;

function formatDateBR(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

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
    openActivityModal,
    deleteActivity,
    importHistoryXlsx,
    exportHistoryXlsx,
  } = useStudy();

  const fileInputRef = useRef(null);

  const [expandedId, setExpandedId] = useState(null);
  const [innerTabBySubject, setInnerTabBySubject] = useState({});
  const [visibleLimitBySubject, setVisibleLimitBySubject] = useState({});
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#5252D4');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#5252D4');

  const [newContentTitle, setNewContentTitle] = useState('');

  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState(null);

  const statsBySubject = useMemo(() => {
    const map = {};
    activities.forEach((act) => {
      if (!map[act.subjectId]) {
        map[act.subjectId] = {
          totalSeconds: 0,
          activities: [],
          notesCount: 0,
          typesMap: {},
        };
      }
      const entry = map[act.subjectId];
      entry.totalSeconds += act.durationSeconds || 0;
      entry.activities.push({
        raw: act,
        ts: new Date(act.startedAt).getTime() || 0,
        dateLabel: formatDateBR(act.startedAt),
        timeLabel: formatTimeHHMM(act.startedAt),
        durationLabel: formatDuration(act.durationSeconds || 0),
      });
      if (act.notes && act.notes.trim()) entry.notesCount += 1;

      const t = act.studyType || 'VIDEO';
      if (!entry.typesMap[t]) {
        entry.typesMap[t] = { count: 0, seconds: 0 };
      }
      entry.typesMap[t].count += 1;
      entry.typesMap[t].seconds += act.durationSeconds || 0;
    });

    Object.values(map).forEach((entry) => {
      entry.activities.sort((a, b) => b.ts - a.ts);
    });

    return map;
  }, [activities]);

  const handleToggleExpand = (subjectId) => {
    setExpandedId((prev) => (prev === subjectId ? null : subjectId));
    setNewContentTitle('');
  };

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setImportFeedback({
        type: 'error',
        text: 'Formato inválido. Selecione apenas arquivos no formato .xlsx.',
      });
      return;
    }

    setImporting(true);
    setImportFeedback(null);
    try {
      const result = await importHistoryXlsx(file);
      const parts = [];
      if (result.updatedActivities > 0) {
        parts.push(`${result.updatedActivities} registro(s) com data corrigida`);
      }
      if (result.createdSubjects > 0) parts.push(`${result.createdSubjects} matéria(s) nova(s)`);
      if (result.createdContents > 0) parts.push(`${result.createdContents} conteúdo(s)`);
      if (result.importedActivities > 0) {
        parts.push(`${result.importedActivities} novo(s) registro(s) importado(s)`);
      }
      if (result.importedNotes > 0) parts.push(`${result.importedNotes} anotação(ões)`);

      if (parts.length === 0) {
        parts.push('nenhum registro novo');
      }

      const dupMsg =
        result.skippedDuplicates > 0
          ? ` (${result.skippedDuplicates} duplicado(s) ignorado(s)).`
          : '.';

      setImportFeedback({
        type: 'success',
        text: `Importação concluída: ${parts.join(', ')}${dupMsg}`,
      });
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        err.message ||
        'Não foi possível importar o arquivo .xlsx.';
      setImportFeedback({ type: 'error', text: msg });
    } finally {
      setImporting(false);
    }
  };

  const handleExportClick = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportHistoryXlsx({});
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao exportar o histórico em .xlsx.');
    } finally {
      setExporting(false);
    }
  };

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
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleImportFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700">Matérias, Conteúdos e Anotações</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Organize disciplinas, conteúdos do edital, formas de estudo e anotações — ou importe seu histórico em .xlsx.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="bg-white hover:bg-indigo-50 border border-indigo-200 text-[#5252D4] disabled:opacity-60 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1.5"
            title="Importar histórico de estudos (somente arquivos .xlsx)"
          >
            <Upload size={13} />
            {importing ? 'Importando...' : 'Importar Histórico (.xlsx)'}
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportClick}
            className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 disabled:opacity-60 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1.5"
            title="Exportar histórico completo para planilha Excel (.xlsx)"
          >
            <Download size={13} />
            {exporting ? 'Exportando...' : 'Exportar (.xlsx)'}
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
          >
            <Plus
              size={14}
              className={`transition-transform duration-200 ${showNewForm ? 'rotate-45' : ''}`}
            />
            Nova Matéria
          </button>
        </div>
      </div>

      {importFeedback && (
        <div
          className={`slide-down-in flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            importFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {importFeedback.type === 'success' ? (
              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle size={15} className="shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{importFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="opacity-70 hover:opacity-100 p-0.5"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Formulário Nova Matéria com Paleta de Cores */}
      {showNewForm && (
        <form
          onSubmit={handleCreateSubject}
          className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3"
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

            <label
              className="flex items-center gap-2 bg-white border border-gray-300 hover:border-[#5252D4] rounded-lg px-3 py-1.5 cursor-pointer select-none transition-colors"
              title="Abrir paleta de cores"
            >
              <Palette size={14} className="text-gray-500" />
              <span className="text-xs font-medium text-gray-600">Cor:</span>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-7 h-6 p-0 border-0 bg-transparent cursor-pointer rounded"
              />
              <span className="font-mono text-[11px] uppercase text-gray-500">{newColor}</span>
            </label>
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
            Clique em <strong>Nova Matéria</strong> ou em <strong>Importar Histórico (.xlsx)</strong> acima para começar.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {subjects.map((sub) => {
            const isExpanded = expandedId === sub.id;
            const isEditing = editingId === sub.id;
            const contentsCount = sub.contents?.length || 0;
            const subStats = statsBySubject[sub.id] || {
              totalSeconds: 0,
              activities: [],
              notesCount: 0,
              typesMap: {},
            };
            const studyFormsEntries = Object.entries(subStats.typesMap);
            const activeInnerTab = innerTabBySubject[sub.id] || 'anotacoes';
            const visibleLimit = visibleLimitBySubject[sub.id] || INITIAL_SUBJECT_ACTIVITIES;
            const visibleActivities = subStats.activities.slice(0, visibleLimit);
            const remainingSubActs = Math.max(0, subStats.activities.length - visibleLimit);

            return (
              <div
                key={sub.id}
                className="border border-gray-200 rounded-lg bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border-l-4"
                  style={{ borderLeftColor: sub.color || '#5252D4' }}
                >
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-3 flex-1">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs flex-1 min-w-[180px]"
                      />
                      <label
                        className="flex items-center gap-2 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1 cursor-pointer select-none"
                        title="Escolher cor na paleta"
                      >
                        <Palette size={13} className="text-gray-500" />
                        <input
                          type="color"
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          className="w-6 h-5 p-0 border-0 bg-transparent cursor-pointer"
                        />
                        <span className="font-mono text-[11px] uppercase text-gray-500">
                          {editColor}
                        </span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(sub.id)}
                          className="bg-emerald-600 text-white p-1.5 rounded-full hover:bg-emerald-700"
                          title="Salvar"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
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
                        type="button"
                        onClick={() => handleToggleExpand(sub.id)}
                        aria-expanded={isExpanded}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-[200px] py-0.5 cursor-pointer group"
                      >
                        <span className="p-1 rounded hover:bg-gray-100 text-gray-500 group-hover:text-[#5252D4] transition-colors">
                          <ChevronRight
                            size={16}
                            className={`transition-transform duration-200 ${
                              isExpanded ? 'rotate-90 text-[#5252D4]' : ''
                            }`}
                          />
                        </span>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color || '#5252D4' }}
                        />
                        <span className="text-sm font-semibold text-gray-700 group-hover:text-gray-900">
                          {sub.name}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-3.5 text-xs text-gray-500">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId(sub.id);
                            setInnerTabBySubject((prev) => ({ ...prev, [sub.id]: 'conteudos' }));
                          }}
                          className="flex items-center gap-1 hover:text-[#5252D4]"
                          title="Ver conteúdos cadastrados"
                        >
                          <FileText size={13} className="text-gray-400" />
                          {contentsCount} {contentsCount === 1 ? 'conteúdo' : 'conteúdos'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId(sub.id);
                            setInnerTabBySubject((prev) => ({ ...prev, [sub.id]: 'anotacoes' }));
                          }}
                          className="flex items-center gap-1 hover:text-[#5252D4]"
                          title="Ver anotações e registros de estudo"
                        >
                          <StickyNote size={13} className="text-gray-400" />
                          {subStats.notesCount}{' '}
                          {subStats.notesCount === 1 ? 'anotação' : 'anotações'}
                        </button>

                        <span className="flex items-center gap-1" title="Tempo total estudado">
                          <Clock size={13} className="text-gray-400" />
                          {formatDuration(subStats.totalSeconds)}
                        </span>

                        <div className="flex items-center gap-1 pl-2 border-l border-gray-100">
                          <button
                            type="button"
                            onClick={() => startEditing(sub)}
                            className="p-1.5 text-gray-400 hover:text-[#5252D4] rounded hover:bg-gray-100"
                            title="Editar matéria"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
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
                  <div className="bg-gray-50/80 border-t border-gray-200 rounded-b-lg px-5 py-4 space-y-4">
                    {studyFormsEntries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-gray-500 mr-1 flex items-center gap-1">
                          <Layers size={12} />
                          Formas de estudo:
                        </span>
                        {studyFormsEntries.map(([typeKey, info]) => {
                          const meta = getStudyMethodMeta(typeKey);
                          const TypeIcon = meta.icon;
                          return (
                            <span
                              key={typeKey}
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.badge}`}
                            >
                              <TypeIcon size={11} />
                              {meta.label}: {info.count}x ({formatDuration(info.seconds)})
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setInnerTabBySubject((prev) => ({ ...prev, [sub.id]: 'anotacoes' }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                            activeInnerTab === 'anotacoes'
                              ? 'bg-[#5252D4] text-white'
                              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          <StickyNote size={12} />
                          Anotações e Formas de Estudo ({subStats.activities.length})
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setInnerTabBySubject((prev) => ({ ...prev, [sub.id]: 'conteudos' }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                            activeInnerTab === 'conteudos'
                              ? 'bg-[#5252D4] text-white'
                              : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          <FileText size={12} />
                          Conteúdos do Edital ({contentsCount})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openActivityModal(null, { subjectId: sub.id })}
                        className="text-xs font-semibold text-[#5252D4] hover:underline flex items-center gap-1"
                      >
                        <Plus size={13} />
                        Novo registro / anotação
                      </button>
                    </div>

                    {activeInnerTab === 'anotacoes' ? (
                      subStats.activities.length === 0 ? (
                        <p className="text-xs text-gray-400 italic py-2">
                          Nenhum registro, forma de estudo ou anotação para {sub.name} ainda.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                          {visibleActivities.map(({ raw: act, dateLabel, timeLabel, durationLabel }) => {
                            const meta = getStudyMethodMeta(act.studyType);
                            const TypeIcon = meta.icon;
                            return (
                              <div
                                key={act.id}
                                onClick={() => openActivityModal(act)}
                                className="group bg-white border border-gray-200 rounded-lg px-3.5 py-2.5 cursor-pointer hover:border-indigo-300"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${meta.badge}`}
                                    >
                                      <TypeIcon size={11} />
                                      {meta.label}
                                    </span>

                                    {act.content?.title && (
                                      <span className="text-xs font-semibold text-gray-700">
                                        {act.content.title}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2.5 text-[11px] text-gray-500">
                                    {act.exercisesTotal > 0 && (
                                      <span className="text-emerald-700 bg-emerald-50 font-semibold px-2 py-0.5 rounded-full">
                                        {act.exercisesCorrect}/{act.exercisesTotal} acertos
                                      </span>
                                    )}
                                    <span>
                                      {dateLabel} • {timeLabel}
                                    </span>
                                    <span className="font-semibold text-gray-700">
                                      {durationLabel}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (window.confirm('Deseja excluir este registro?')) {
                                          deleteActivity(act.id);
                                        }
                                      }}
                                      className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-[#CC2947] p-0.5"
                                      title="Excluir registro"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>

                                {act.notes ? (
                                  <p className="text-xs text-gray-600 italic mt-1.5 leading-relaxed whitespace-pre-line">
                                    {act.notes}
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-gray-400 italic mt-1">
                                    Sem anotações registradas.
                                  </p>
                                )}
                              </div>
                            );
                          })}

                          {remainingSubActs > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleLimitBySubject((prev) => ({
                                  ...prev,
                                  [sub.id]: visibleLimit + SUBJECT_ACTIVITIES_STEP,
                                }))
                              }
                              className="w-full bg-white hover:bg-indigo-50 border border-indigo-200 text-[#5252D4] text-xs font-semibold py-1.5 rounded-full flex items-center justify-center gap-1"
                            >
                              <ChevronDown size={13} />
                              Carregar mais registros ({remainingSubActs} restantes)
                            </button>
                          )}
                        </div>
                      )
                    ) : (
                      <div className="space-y-3">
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
                                className="flex items-center justify-between px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                              >
                                <span>{content.title}</span>
                                <button
                                  type="button"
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
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
