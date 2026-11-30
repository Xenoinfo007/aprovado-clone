import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Download,
  Upload,
  Search,
  Clock,
  Timer,
  Video,
  BookOpen,
  RefreshCw,
  FileCheck2,
  FileText,
  GraduationCap,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Calendar as CalendarIcon,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatDuration, formatTimeHHMM } from '../utils/formatters';

const STUDY_TYPE_META = {
  VIDEO: { icon: Video, label: 'Videoaula' },
  LEITURA: { icon: BookOpen, label: 'Leitura / PDF' },
  REVISAO: { icon: RefreshCw, label: 'Revisão' },
  QUESTOES: { icon: FileCheck2, label: 'Questões' },
  RESUMO: { icon: FileText, label: 'Resumo' },
  AULA: { icon: GraduationCap, label: 'Aula' },
};

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getLocalDateKey(isoString) {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '0000-00-00';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateBR(dateKey) {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

export default function Activities() {
  const {
    subjects = [],
    activities = [],
    loading,
    openActivityModal,
    deleteActivity,
    importHistoryXlsx,
    exportHistoryXlsx,
  } = useStudy();

  const fileInputRef = useRef(null);

  const [subTab, setSubTab] = useState('historico'); // 'calendario' | 'historico'
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState(null);

  // Filtros do Histórico
  const [subjectInput, setSubjectInput] = useState('');
  const [contentInput, setContentInput] = useState('');
  const [startDateInput, setStartDateInput] = useState('');
  const [endDateInput, setEndDateInput] = useState('');

  const [appliedFilters, setAppliedFilters] = useState({
    subjectId: '',
    contentId: '',
    startDate: '',
    endDate: '',
  });

  // Estado do Calendário
  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(() =>
    getLocalDateKey(new Date().toISOString())
  );

  const availableContents = useMemo(() => {
    if (subjectInput) {
      const found = subjects.find((s) => s.id === subjectInput);
      return (found?.contents || []).map((c) => ({
        id: c.id,
        title: c.title,
      }));
    }
    const all = [];
    subjects.forEach((s) => {
      (s.contents || []).forEach((c) => {
        all.push({
          id: c.id,
          title: `${c.title} (${s.name})`,
        });
      });
    });
    return all;
  }, [subjects, subjectInput]);

  const handleSubjectFilterChange = (newSubId) => {
    setSubjectInput(newSubId);
    setContentInput('');
    setAppliedFilters((prev) => ({
      ...prev,
      subjectId: newSubId,
      contentId: '',
    }));
  };

  const handleContentFilterChange = (newCntId) => {
    setContentInput(newCntId);
    setAppliedFilters((prev) => ({
      ...prev,
      contentId: newCntId,
    }));
  };

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters({
      subjectId: subjectInput,
      contentId: contentInput,
      startDate: startDateInput,
      endDate: endDateInput,
    });
  };

  const handleClearFilters = () => {
    setSubjectInput('');
    setContentInput('');
    setStartDateInput('');
    setEndDateInput('');
    setAppliedFilters({
      subjectId: '',
      contentId: '',
      startDate: '',
      endDate: '',
    });
  };

  const hasActiveFilters = Boolean(
    appliedFilters.subjectId ||
      appliedFilters.contentId ||
      appliedFilters.startDate ||
      appliedFilters.endDate
  );

  const filteredActivities = useMemo(() => {
    return activities
      .filter((act) => {
        if (appliedFilters.subjectId && act.subjectId !== appliedFilters.subjectId) {
          return false;
        }
        if (appliedFilters.contentId && act.contentId !== appliedFilters.contentId) {
          return false;
        }
        const dayKey = getLocalDateKey(act.startedAt);
        if (appliedFilters.startDate && dayKey < appliedFilters.startDate) {
          return false;
        }
        if (appliedFilters.endDate && dayKey > appliedFilters.endDate) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  }, [activities, appliedFilters]);

  const groupedDays = useMemo(() => {
    const groupsMap = new Map();

    filteredActivities.forEach((act) => {
      const dateKey = getLocalDateKey(act.startedAt);
      if (!groupsMap.has(dateKey)) {
        groupsMap.set(dateKey, {
          dateKey,
          formattedDate: formatDateBR(dateKey),
          totalSeconds: 0,
          items: [],
        });
      }
      const group = groupsMap.get(dateKey);
      group.totalSeconds += act.durationSeconds || 0;
      group.items.push(act);
    });

    return Array.from(groupsMap.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [filteredActivities]);

  // Exportação real em .xlsx via backend
  const handleExportExcel = async () => {
    if (filteredActivities.length === 0) {
      alert('Não há atividades no período/filtro selecionado para exportar.');
      return;
    }
    if (exporting) return;

    setExporting(true);
    try {
      await exportHistoryXlsx(appliedFilters);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao exportar o histórico em .xlsx.');
    } finally {
      setExporting(false);
    }
  };

  // Importação exclusiva de arquivos .xlsx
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
      if (result.createdSubjects > 0) parts.push(`${result.createdSubjects} matéria(s) adicionada(s)`);
      if (result.createdContents > 0) parts.push(`${result.createdContents} conteúdo(s)`);
      parts.push(`${result.importedActivities} registro(s) importado(s)`);
      if (result.importedNotes > 0) parts.push(`${result.importedNotes} anotação(ões)`);

      const dupMsg =
        result.skippedDuplicates > 0
          ? ` (${result.skippedDuplicates} duplicado(s) ignorado(s)).`
          : '.';

      setImportFeedback({
        type: 'success',
        text: `Histórico importado para Matérias e Atividades: ${parts.join(', ')}${dupMsg}`,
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

  // Dados auxiliares da aba Calendário
  const activitiesByDayMap = useMemo(() => {
    const map = {};
    activities.forEach((act) => {
      const key = getLocalDateKey(act.startedAt);
      if (!map[key]) map[key] = [];
      map[key].push(act);
    });
    return map;
  }, [activities]);

  const calendarCells = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const m = String(month + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      cells.push({
        day,
        dateKey: `${year}-${m}-${d}`,
      });
    }
    return cells;
  }, [calendarDate]);

  const monthTotalSeconds = useMemo(() => {
    const prefix = `${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    return activities
      .filter((a) => getLocalDateKey(a.startedAt).startsWith(prefix))
      .reduce((acc, a) => acc + (a.durationSeconds || 0), 0);
  }, [activities, calendarDate]);

  const selectedDayActivities = useMemo(() => {
    return (activitiesByDayMap[selectedCalendarDay] || []).sort(
      (a, b) => new Date(b.startedAt) - new Date(a.startedAt)
    );
  }, [activitiesByDayMap, selectedCalendarDay]);

  return (
    <div className="space-y-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleImportFileChange}
        className="hidden"
      />

      {/* Abas superiores estilo pasta: CALENDÁRIO | HISTÓRICO */}
      <div className="flex items-end gap-1">
        <button
          type="button"
          onClick={() => setSubTab('calendario')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md transition-colors ${
            subTab === 'calendario'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          Calendário
        </button>
        <button
          type="button"
          onClick={() => setSubTab('historico')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md transition-colors ${
            subTab === 'historico'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          Histórico
        </button>
      </div>

      {/* Container principal branco */}
      <div className="bg-white rounded-b-xl rounded-tr-xl border border-gray-200 shadow-sm p-6">
        {subTab === 'historico' ? (
          <div className="space-y-6">
            {/* Cabeçalho */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-light text-gray-700 tracking-tight">Histórico</h2>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-white hover:bg-indigo-50 border border-indigo-200 text-[#5252D4] disabled:opacity-60 text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5"
                  title="Importar histórico de estudos (somente .xlsx)"
                >
                  <Upload size={13} />
                  {importing ? 'Importando...' : 'Importar Histórico (.xlsx)'}
                </button>

                <button
                  type="button"
                  onClick={() => openActivityModal()}
                  className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
                >
                  <Plus size={14} />
                  Nova Atividade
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

            {/* Corpo em 2 colunas: Filtros à esquerda | Linha do tempo à direita */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Painel Lateral de Filtros */}
              <form
                onSubmit={handleApplyFilters}
                className="lg:col-span-4 xl:col-span-3 lg:border-r lg:border-gray-200 lg:pr-6 space-y-5"
              >
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-gray-500">
                    Filtrar por Matéria/Conteúdo
                  </label>

                  <select
                    value={subjectInput}
                    onChange={(e) => handleSubjectFilterChange(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-xs font-semibold text-gray-700 bg-white"
                  >
                    <option value="">Todas Matérias</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={contentInput}
                    onChange={(e) => handleContentFilterChange(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-xs font-semibold text-gray-700 bg-white"
                  >
                    <option value="">Todos Conteúdos</option>
                    {availableContents.map((cnt) => (
                      <option key={cnt.id} value={cnt.id}>
                        {cnt.title}
                      </option>
                    ))}
                  </select>
                </div>

                <hr className="border-gray-200" />

                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-gray-500">
                    Filtrar por período
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="block text-[11px] font-bold text-gray-700 mb-1">
                        Início
                      </span>
                      <input
                        type="date"
                        value={startDateInput}
                        onChange={(e) => {
                          setStartDateInput(e.target.value);
                          setAppliedFilters((prev) => ({ ...prev, startDate: e.target.value }));
                        }}
                        className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs text-gray-700 bg-white"
                      />
                    </div>

                    <div>
                      <span className="block text-[11px] font-bold text-gray-700 mb-1">
                        Final
                      </span>
                      <input
                        type="date"
                        value={endDateInput}
                        onChange={(e) => {
                          setEndDateInput(e.target.value);
                          setAppliedFilters((prev) => ({ ...prev, endDate: e.target.value }));
                        }}
                        className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs text-gray-700 bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExportExcel}
                      className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 disabled:opacity-60 text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5"
                    >
                      <Download size={13} />
                      {exporting ? 'Exportando...' : 'Exportar Excel (.xlsx)'}
                    </button>

                    <button
                      type="submit"
                      className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
                    >
                      <Search size={13} />
                      Filtrar histórico
                    </button>
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="text-[11px] text-[#5252D4] hover:underline flex items-center gap-1 pt-1"
                    >
                      <RotateCcw size={11} />
                      Limpar filtros aplicados
                    </button>
                  )}
                </div>
              </form>

              {/* Linha do Tempo Agrupada por Data */}
              <div className="lg:col-span-8 xl:col-span-9 space-y-8">
                {loading && activities.length === 0 ? (
                  <p className="text-center text-xs text-gray-400 py-12">
                    Carregando histórico de estudos...
                  </p>
                ) : groupedDays.length === 0 ? (
                  <div className="text-center py-14 space-y-2 border border-dashed border-gray-200 rounded-xl">
                    <p className="text-sm text-gray-500">
                      Nenhuma atividade encontrada para os filtros selecionados.
                    </p>
                    <p className="text-xs text-gray-400">
                      Clique em <strong>+ Nova Atividade</strong>, importe uma planilha <strong>.xlsx</strong> ou limpe os filtros.
                    </p>
                  </div>
                ) : (
                  groupedDays.map((group) => (
                    <div key={group.dateKey} className="space-y-3">
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="text-2xl font-light text-gray-700 tracking-tight">
                            {group.formattedDate}
                          </h3>
                          <span className="bg-[#E5E5FA] text-[#5252D4] text-xs font-bold px-3 py-0.5 rounded-full">
                            {formatDuration(group.totalSeconds)}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-gray-500 mt-0.5">
                          Total de atividades realizadas: {group.items.length}
                        </p>
                      </div>

                      <div className="divide-y divide-gray-200 border-b border-gray-200">
                        {group.items.map((act) => {
                          const typeMeta =
                            STUDY_TYPE_META[act.studyType] || STUDY_TYPE_META.VIDEO;
                          const TypeIcon = typeMeta.icon;

                          return (
                            <div
                              key={act.id}
                              onClick={() => openActivityModal(act)}
                              className="activity-card-anim group py-3 px-2 -mx-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className="w-3 h-3 rounded-full shrink-0"
                                    style={{ backgroundColor: act.subject?.color || '#5252D4' }}
                                  />
                                  <span className="text-sm font-bold text-gray-800 truncate">
                                    {act.subject?.name || 'Matéria'}
                                  </span>
                                  {act.content?.title && (
                                    <span className="text-xs text-gray-500 truncate">
                                      • {act.content.title}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-3.5 text-xs text-gray-500 shrink-0">
                                  {act.exercisesTotal > 0 && (
                                    <span
                                      className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full"
                                      title="Desempenho em exercícios"
                                    >
                                      {act.exercisesCorrect}/{act.exercisesTotal} acertos
                                    </span>
                                  )}

                                  <span
                                    className="flex items-center gap-1"
                                    title="Horário de início"
                                  >
                                    <Clock size={13} className="text-gray-400" />
                                    {formatTimeHHMM(act.startedAt)}
                                  </span>

                                  <span className="flex items-center gap-1" title="Duração">
                                    <Timer size={13} className="text-gray-400" />
                                    {formatDuration(act.durationSeconds)}
                                  </span>

                                  <span title={`Forma de estudo: ${typeMeta.label}`}>
                                    <TypeIcon size={14} className="text-gray-500" />
                                  </span>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (window.confirm('Deseja excluir esta atividade?')) {
                                        deleteActivity(act.id);
                                      }
                                    }}
                                    className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-[#CC2947] p-1"
                                    title="Excluir atividade"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              {act.notes && (
                                <p className="text-xs italic text-gray-500 mt-1.5 leading-relaxed">
                                  {act.notes}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Aba CALENDÁRIO */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-light text-gray-700">
                  {MONTHS_PT[calendarDate.getMonth()]} {calendarDate.getFullYear()}
                </h2>
                <span className="bg-[#E5E5FA] text-[#5252D4] text-xs font-bold px-3 py-0.5 rounded-full">
                  Total no mês: {formatDuration(monthTotalSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center border border-gray-300 rounded-full overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarDate(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                      )
                    }
                    className="p-1.5 hover:bg-gray-100 text-gray-600"
                    title="Mês anterior"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setCalendarDate(new Date(now.getFullYear(), now.getMonth(), 1));
                      setSelectedCalendarDay(getLocalDateKey(now.toISOString()));
                    }}
                    className="px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Hoje
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarDate(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                      )
                    }
                    className="p-1.5 hover:bg-gray-100 text-gray-600"
                    title="Próximo mês"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openActivityModal(null, {
                      startedAt: new Date(`${selectedCalendarDay}T09:00:00`).toISOString(),
                    })
                  }
                  className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
                >
                  <Plus size={14} />
                  Nova Atividade
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 border border-gray-200 rounded-xl overflow-hidden">
                <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-200">
                  {WEEKDAYS.map((w) => (
                    <div
                      key={w}
                      className="py-2 text-center text-[11px] font-bold uppercase text-gray-500"
                    >
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="h-24 bg-gray-50/40" />;
                    }

                    const dayActs = activitiesByDayMap[cell.dateKey] || [];
                    const daySeconds = dayActs.reduce(
                      (acc, a) => acc + (a.durationSeconds || 0),
                      0
                    );
                    const isSelected = selectedCalendarDay === cell.dateKey;
                    const isToday = getLocalDateKey(new Date().toISOString()) === cell.dateKey;

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onClick={() => setSelectedCalendarDay(cell.dateKey)}
                        className={`h-24 p-2 text-left flex flex-col justify-between transition-colors ${
                          isSelected
                            ? 'bg-indigo-50/80 ring-2 ring-inset ring-[#5252D4]'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center ${
                              isToday ? 'bg-[#5252D4] text-white' : 'text-gray-700'
                            }`}
                          >
                            {cell.day}
                          </span>

                          {daySeconds > 0 && (
                            <span className="text-[10px] font-bold text-[#5252D4] bg-[#E5E5FA] px-1.5 py-0.5 rounded-full">
                              {formatDuration(daySeconds)}
                            </span>
                          )}
                        </div>

                        {dayActs.length > 0 && (
                          <div className="space-y-1 w-full overflow-hidden">
                            <div className="flex items-center gap-1 flex-wrap">
                              {dayActs.slice(0, 5).map((a) => (
                                <span
                                  key={a.id}
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: a.subject?.color || '#5252D4' }}
                                  title={a.subject?.name}
                                />
                              ))}
                            </div>
                            <p className="text-[10px] text-gray-500 truncate">
                              {dayActs.length}{' '}
                              {dayActs.length === 1 ? 'atividade' : 'atividades'}
                            </p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 bg-gray-50/70 border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-200 pb-3">
                  <div className="flex items-center gap-2">
                    <CalendarIcon size={16} className="text-[#5252D4]" />
                    <h3 className="text-sm font-bold text-gray-800">
                      {formatDateBR(selectedCalendarDay)}
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-[#5252D4] bg-[#E5E5FA] px-2.5 py-0.5 rounded-full">
                    {formatDuration(
                      selectedDayActivities.reduce((acc, a) => acc + (a.durationSeconds || 0), 0)
                    )}
                  </span>
                </div>

                {selectedDayActivities.length === 0 ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-xs text-gray-500">
                      Nenhuma atividade registrada neste dia.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        openActivityModal(null, {
                          startedAt: new Date(`${selectedCalendarDay}T09:00:00`).toISOString(),
                        })
                      }
                      className="text-xs font-semibold text-[#5252D4] hover:underline"
                    >
                      + Registrar atividade nesta data
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {selectedDayActivities.map((act) => {
                      const typeMeta = STUDY_TYPE_META[act.studyType] || STUDY_TYPE_META.VIDEO;
                      const TypeIcon = typeMeta.icon;
                      return (
                        <div
                          key={act.id}
                          onClick={() => openActivityModal(act)}
                          className="py-2.5 cursor-pointer hover:bg-white rounded px-2 -mx-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: act.subject?.color || '#5252D4' }}
                              />
                              <span className="text-xs font-bold text-gray-800 truncate">
                                {act.subject?.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-gray-500 shrink-0">
                              <span>{formatTimeHHMM(act.startedAt)}</span>
                              <span>•</span>
                              <span>{formatDuration(act.durationSeconds)}</span>
                              <TypeIcon size={12} />
                            </div>
                          </div>
                          {act.notes && (
                            <p className="text-[11px] italic text-gray-500 mt-1 line-clamp-2">
                              {act.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
