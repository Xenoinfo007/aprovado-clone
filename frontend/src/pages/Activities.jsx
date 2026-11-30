import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  Plus,
  Download,
  Upload,
  Search,
  Clock,
  Timer,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Calendar as CalendarIcon,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronDown,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatDuration, formatTimeHHMM } from '../utils/formatters';
import { getStudyMethodMeta } from '../utils/studyConstants';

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

const INITIAL_HISTORY_BATCH = 40;
const HISTORY_BATCH_STEP = 40;
const INITIAL_CALENDAR_DAY_BATCH = 30;
const CALENDAR_DAY_BATCH_STEP = 30;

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

const HistoryActivityRow = memo(function HistoryActivityRow({ item, onEdit, onDelete }) {
  const { raw: act, timeLabel, durationLabel } = item;
  const typeMeta = getStudyMethodMeta(act.studyType);
  const TypeIcon = typeMeta.icon;

  return (
    <div
      onClick={() => onEdit(act)}
      className="group py-3 px-2 -mx-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors"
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
            <span className="text-xs text-gray-500 truncate">• {act.content.title}</span>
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

          <span className="flex items-center gap-1" title="Horário de início">
            <Clock size={13} className="text-gray-400" />
            {timeLabel}
          </span>

          <span className="flex items-center gap-1" title="Duração">
            <Timer size={13} className="text-gray-400" />
            {durationLabel}
          </span>

          <span
            className="inline-flex items-center gap-1 text-[11px] text-gray-600"
            title={`Forma de estudo: ${typeMeta.label}`}
          >
            <TypeIcon size={14} className="text-gray-500" />
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(act.id);
            }}
            className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-[#CC2947] p-1"
            title="Excluir atividade"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {act.notes && (
        <p className="text-xs italic text-gray-500 mt-1.5 leading-relaxed">{act.notes}</p>
      )}
    </div>
  );
});

const HistoryDayGroup = memo(function HistoryDayGroup({ group, onEdit, onDelete }) {
  return (
    <div
      className="space-y-3"
      style={{ contentVisibility: 'auto', containIntrinsicSize: '1px 180px' }}
    >
      <div>
        <div className="flex items-center gap-3">
          <h3 className="text-2xl font-light text-gray-700 tracking-tight">
            {group.formattedDate}
          </h3>
          <span className="bg-[#E5E5FA] text-[#5252D4] text-xs font-bold px-3 py-0.5 rounded-full">
            {group.totalDurationLabel}
          </span>
        </div>
        <p className="text-xs font-medium text-gray-500 mt-0.5">
          Total de atividades realizadas: {group.totalCount}
          {group.items.length < group.totalCount && (
            <span className="text-gray-400 font-normal">
              {' '}
              (exibindo {group.items.length} de {group.totalCount})
            </span>
          )}
        </p>
      </div>

      <div className="divide-y divide-gray-200 border-b border-gray-200">
        {group.items.map((item) => (
          <HistoryActivityRow
            key={item.id}
            item={item}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
});

const CalendarSideRow = memo(function CalendarSideRow({ item, onEdit }) {
  const { raw: act, timeLabel, durationLabel } = item;
  const typeMeta = getStudyMethodMeta(act.studyType);
  const TypeIcon = typeMeta.icon;

  return (
    <div
      onClick={() => onEdit(act)}
      className="py-2.5 cursor-pointer hover:bg-emerald-50/70 rounded px-2 -mx-2 transition-colors"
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
          <span>{timeLabel}</span>
          <span>•</span>
          <span>{durationLabel}</span>
          <span title={typeMeta.label}>
            <TypeIcon size={12} />
          </span>
        </div>
      </div>
      {act.notes && (
        <p className="text-[11px] italic text-gray-500 mt-1 line-clamp-2">{act.notes}</p>
      )}
    </div>
  );
});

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
  const loadMoreRef = useRef(null);
  const [, startTransition] = useTransition();

  // Calendário como aba padrão ao entrar em Atividades
  const [subTab, setSubTab] = useState('calendario');
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState(null);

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

  const [visibleHistoryCount, setVisibleHistoryCount] = useState(INITIAL_HISTORY_BATCH);
  const [visibleCalendarDayCount, setVisibleCalendarDayCount] = useState(
    INITIAL_CALENDAR_DAY_BATCH
  );

  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(() =>
    getLocalDateKey(new Date().toISOString())
  );

  const indexedActivities = useMemo(() => {
    const list = activities.map((act) => {
      const dt = new Date(act.startedAt);
      const valid = !Number.isNaN(dt.getTime());
      const ts = valid ? dt.getTime() : 0;
      const dateKey = valid
        ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
            dt.getDate()
          ).padStart(2, '0')}`
        : '0000-00-00';

      return {
        id: act.id,
        raw: act,
        ts,
        dateKey,
        durationSeconds: act.durationSeconds || 0,
        timeLabel: formatTimeHHMM(act.startedAt),
        durationLabel: formatDuration(act.durationSeconds || 0),
      };
    });

    list.sort((a, b) => b.ts - a.ts);
    return list;
  }, [activities]);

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
    startTransition(() => {
      setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
      setAppliedFilters((prev) => ({
        ...prev,
        subjectId: newSubId,
        contentId: '',
      }));
    });
  };

  const handleContentFilterChange = (newCntId) => {
    setContentInput(newCntId);
    startTransition(() => {
      setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
      setAppliedFilters((prev) => ({
        ...prev,
        contentId: newCntId,
      }));
    });
  };

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    startTransition(() => {
      setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
      setAppliedFilters({
        subjectId: subjectInput,
        contentId: contentInput,
        startDate: startDateInput,
        endDate: endDateInput,
      });
    });
  };

  const handleClearFilters = () => {
    setSubjectInput('');
    setContentInput('');
    setStartDateInput('');
    setEndDateInput('');
    startTransition(() => {
      setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
      setAppliedFilters({
        subjectId: '',
        contentId: '',
        startDate: '',
        endDate: '',
      });
    });
  };

  const handleSwitchSubTab = (nextTab) => {
    startTransition(() => {
      setSubTab(nextTab);
      if (nextTab === 'historico') {
        setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
      } else {
        setVisibleCalendarDayCount(INITIAL_CALENDAR_DAY_BATCH);
      }
    });
  };

  const handlePrevMonth = () => {
    setCalendarDate((d) => {
      const next = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      return next;
    });
  };

  const handleNextMonth = () => {
    setCalendarDate((d) => {
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      return next;
    });
  };

  const handleGoToday = () => {
    const now = new Date();
    setCalendarDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedCalendarDay(getLocalDateKey(now.toISOString()));
    setVisibleCalendarDayCount(INITIAL_CALENDAR_DAY_BATCH);
  };

  const handleEditActivity = useCallback(
    (act) => {
      openActivityModal(act);
    },
    [openActivityModal]
  );

  const handleDeleteActivity = useCallback(
    (id) => {
      if (window.confirm('Deseja excluir esta atividade?')) {
        deleteActivity(id);
      }
    },
    [deleteActivity]
  );

  const hasActiveFilters = Boolean(
    appliedFilters.subjectId ||
      appliedFilters.contentId ||
      appliedFilters.startDate ||
      appliedFilters.endDate
  );

  const filteredActivities = useMemo(() => {
    if (!hasActiveFilters) return indexedActivities;

    return indexedActivities.filter((item) => {
      const act = item.raw;
      if (appliedFilters.subjectId && act.subjectId !== appliedFilters.subjectId) {
        return false;
      }
      if (appliedFilters.contentId && act.contentId !== appliedFilters.contentId) {
        return false;
      }
      if (appliedFilters.startDate && item.dateKey < appliedFilters.startDate) {
        return false;
      }
      if (appliedFilters.endDate && item.dateKey > appliedFilters.endDate) {
        return false;
      }
      return true;
    });
  }, [indexedActivities, appliedFilters, hasActiveFilters]);

  const dayTotalsMap = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < filteredActivities.length; i += 1) {
      const item = filteredActivities[i];
      let entry = map.get(item.dateKey);
      if (!entry) {
        entry = { totalSeconds: 0, totalCount: 0 };
        map.set(item.dateKey, entry);
      }
      entry.totalSeconds += item.durationSeconds;
      entry.totalCount += 1;
    }
    return map;
  }, [filteredActivities]);

  const visibleGroupedDays = useMemo(() => {
    if (subTab !== 'historico') return [];

    const sliceEnd = Math.min(visibleHistoryCount, filteredActivities.length);
    const groupsMap = new Map();

    for (let i = 0; i < sliceEnd; i += 1) {
      const item = filteredActivities[i];
      let group = groupsMap.get(item.dateKey);
      if (!group) {
        const totals = dayTotalsMap.get(item.dateKey) || { totalSeconds: 0, totalCount: 0 };
        group = {
          dateKey: item.dateKey,
          formattedDate: formatDateBR(item.dateKey),
          totalSeconds: totals.totalSeconds,
          totalDurationLabel: formatDuration(totals.totalSeconds),
          totalCount: totals.totalCount,
          items: [],
        };
        groupsMap.set(item.dateKey, group);
      }
      group.items.push(item);
    }

    return Array.from(groupsMap.values());
  }, [subTab, filteredActivities, visibleHistoryCount, dayTotalsMap]);

  const remainingHistoryCount = Math.max(0, filteredActivities.length - visibleHistoryCount);

  useEffect(() => {
    if (subTab !== 'historico' || remainingHistoryCount <= 0) return undefined;
    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleHistoryCount((prev) =>
            Math.min(filteredActivities.length, prev + HISTORY_BATCH_STEP)
          );
        }
      },
      { rootMargin: '400px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [subTab, remainingHistoryCount, filteredActivities.length]);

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
      if (result.createdSubjects > 0) {
        parts.push(`${result.createdSubjects} matéria(s) adicionada(s)`);
      }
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
        text: `Histórico sincronizado: ${parts.join(', ')}${dupMsg}`,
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

  const calendarSummaryByDay = useMemo(() => {
    if (subTab !== 'calendario') return {};
    const map = {};
    for (let i = 0; i < indexedActivities.length; i += 1) {
      const item = indexedActivities[i];
      let bucket = map[item.dateKey];
      if (!bucket) {
        bucket = { totalSeconds: 0, count: 0, dots: [], items: [] };
        map[item.dateKey] = bucket;
      }
      bucket.totalSeconds += item.durationSeconds;
      bucket.count += 1;
      bucket.items.push(item);
      if (bucket.dots.length < 5) {
        bucket.dots.push({
          id: item.id,
          color: item.raw.subject?.color || '#5252D4',
          name: item.raw.subject?.name || '',
        });
      }
    }
    return map;
  }, [subTab, indexedActivities]);

  const calendarCells = useMemo(() => {
    if (subTab !== 'calendario') return [];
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
  }, [subTab, calendarDate]);

  const monthTotalSeconds = useMemo(() => {
    if (subTab !== 'calendario') return 0;
    const prefix = `${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    let sum = 0;
    for (const [dateKey, bucket] of Object.entries(calendarSummaryByDay)) {
      if (dateKey.startsWith(prefix)) sum += bucket.totalSeconds;
    }
    return sum;
  }, [subTab, calendarDate, calendarSummaryByDay]);

  const todayDate = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getLocalDateKey(todayDate.toISOString()), [todayDate]);
  const isViewingCurrentMonth =
    calendarDate.getFullYear() === todayDate.getFullYear() &&
    calendarDate.getMonth() === todayDate.getMonth();

  const selectedDayBucket = calendarSummaryByDay[selectedCalendarDay] || {
    totalSeconds: 0,
    count: 0,
    items: [],
  };
  const visibleSelectedDayItems = selectedDayBucket.items.slice(0, visibleCalendarDayCount);
  const remainingSelectedDayCount = Math.max(
    0,
    selectedDayBucket.items.length - visibleCalendarDayCount
  );

  return (
    <div className="space-y-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleImportFileChange}
        className="hidden"
      />

      {/* Abas superiores: CALENDÁRIO (padrão) | HISTÓRICO */}
      <div className="flex items-end gap-1">
        <button
          type="button"
          onClick={() => handleSwitchSubTab('calendario')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md transition-colors ${
            subTab === 'calendario'
              ? 'bg-[#E9F7EF] text-emerald-900 border-t border-x border-emerald-200 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          Calendário
        </button>
        <button
          type="button"
          onClick={() => handleSwitchSubTab('historico')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md transition-colors ${
            subTab === 'historico'
              ? 'bg-white text-gray-800 border-t border-x border-gray-200 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          Histórico
        </button>
      </div>

      {/* Container principal: verde suave no Calendário, branco no Histórico */}
      <div
        className={`rounded-b-xl rounded-tr-xl border shadow-sm p-6 ${
          subTab === 'calendario'
            ? 'bg-[#E9F7EF] border-emerald-200'
            : 'bg-white border-gray-200'
        }`}
      >
        {subTab === 'historico' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <h2 className="text-2xl font-light text-gray-700 tracking-tight">Histórico</h2>
                {filteredActivities.length > 0 && (
                  <span className="text-xs text-gray-400">
                    {filteredActivities.length}{' '}
                    {filteredActivities.length === 1 ? 'registro' : 'registros'}
                  </span>
                )}
              </div>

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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                          const val = e.target.value;
                          setStartDateInput(val);
                          startTransition(() => {
                            setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
                            setAppliedFilters((prev) => ({ ...prev, startDate: val }));
                          });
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
                          const val = e.target.value;
                          setEndDateInput(val);
                          startTransition(() => {
                            setVisibleHistoryCount(INITIAL_HISTORY_BATCH);
                            setAppliedFilters((prev) => ({ ...prev, endDate: val }));
                          });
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

              <div className="lg:col-span-8 xl:col-span-9 space-y-8">
                {loading && activities.length === 0 ? (
                  <p className="text-center text-xs text-gray-400 py-12">
                    Carregando histórico de estudos...
                  </p>
                ) : visibleGroupedDays.length === 0 ? (
                  <div className="text-center py-14 space-y-2 border border-dashed border-gray-200 rounded-xl">
                    <p className="text-sm text-gray-500">
                      Nenhuma atividade encontrada para os filtros selecionados.
                    </p>
                    <p className="text-xs text-gray-400">
                      Clique em <strong>+ Nova Atividade</strong>, importe uma planilha{' '}
                      <strong>.xlsx</strong> ou limpe os filtros.
                    </p>
                  </div>
                ) : (
                  <>
                    {visibleGroupedDays.map((group) => (
                      <HistoryDayGroup
                        key={group.dateKey}
                        group={group}
                        onEdit={handleEditActivity}
                        onDelete={handleDeleteActivity}
                      />
                    ))}

                    {remainingHistoryCount > 0 && (
                      <div ref={loadMoreRef} className="pt-2 flex flex-col items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleHistoryCount((prev) =>
                              Math.min(filteredActivities.length, prev + HISTORY_BATCH_STEP)
                            )
                          }
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-5 py-2 rounded-full flex items-center gap-1.5"
                        >
                          <ChevronDown size={14} />
                          Carregar mais atividades ({remainingHistoryCount} restantes)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Aba CALENDÁRIO com fundo verde suave e navegação centralizada no mês */
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-3">
              {/* Total estudado no mês à esquerda */}
              <div className="flex items-center gap-2">
                <span className="bg-emerald-600 text-white text-xs font-bold px-3.5 py-1.5 rounded-full shadow-sm">
                  Total no mês: {formatDuration(monthTotalSeconds)}
                </span>
                {!isViewingCurrentMonth && (
                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-semibold px-3 py-1 rounded-full transition-colors"
                  >
                    Hoje
                  </button>
                )}
              </div>

              {/* Setas de avanço e volta envolvendo o nome do mês/ano no centro */}
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 p-2 rounded-full shadow-sm transition-colors"
                  title="Mês anterior"
                >
                  <ChevronLeft size={18} />
                </button>

                <h2 className="min-w-[200px] text-center text-xl font-semibold text-emerald-950 tracking-tight select-none">
                  {MONTHS_PT[calendarDate.getMonth()]} {calendarDate.getFullYear()}
                </h2>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 p-2 rounded-full shadow-sm transition-colors"
                  title="Próximo mês"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              {/* Botão Nova Atividade à direita */}
              <div className="flex items-center md:justify-end gap-2">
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
              {/* Grade Mensal com paleta verde suave */}
              <div className="lg:col-span-8 bg-[#F4FBF7] border border-emerald-200 rounded-xl overflow-hidden shadow-sm">
                <div className="grid grid-cols-7 bg-emerald-100/90 border-b border-emerald-200">
                  {WEEKDAYS.map((w) => (
                    <div
                      key={w}
                      className="py-2.5 text-center text-[11px] font-bold uppercase text-emerald-900"
                    >
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-emerald-100">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="h-24 bg-emerald-50/40" />;
                    }

                    const bucket = calendarSummaryByDay[cell.dateKey];
                    const daySeconds = bucket?.totalSeconds || 0;
                    const dayCount = bucket?.count || 0;
                    const isSelected = selectedCalendarDay === cell.dateKey;
                    const isToday = todayKey === cell.dateKey;

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onClick={() => {
                          setSelectedCalendarDay(cell.dateKey);
                          setVisibleCalendarDayCount(INITIAL_CALENDAR_DAY_BATCH);
                        }}
                        className={`h-24 p-2 text-left flex flex-col justify-between transition-colors ${
                          isSelected
                            ? 'bg-emerald-200/70 ring-2 ring-inset ring-emerald-600'
                            : dayCount > 0
                            ? 'bg-emerald-50/90 hover:bg-emerald-100/80'
                            : 'bg-white/75 hover:bg-emerald-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center ${
                              isToday ? 'bg-emerald-600 text-white' : 'text-emerald-950'
                            }`}
                          >
                            {cell.day}
                          </span>

                          {daySeconds > 0 && (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                              {formatDuration(daySeconds)}
                            </span>
                          )}
                        </div>

                        {dayCount > 0 && (
                          <div className="space-y-1 w-full overflow-hidden">
                            <div className="flex items-center gap-1 flex-wrap">
                              {bucket.dots.map((dot) => (
                                <span
                                  key={dot.id}
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: dot.color }}
                                  title={dot.name}
                                />
                              ))}
                            </div>
                            <p className="text-[10px] text-emerald-800/80 font-medium truncate">
                              {dayCount} {dayCount === 1 ? 'atividade' : 'atividades'}
                            </p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detalhes do Dia Selecionado */}
              <div className="lg:col-span-4 bg-white/90 border border-emerald-200 rounded-xl p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                  <div className="flex items-center gap-2">
                    <CalendarIcon size={16} className="text-emerald-600" />
                    <h3 className="text-sm font-bold text-emerald-950">
                      {formatDateBR(selectedCalendarDay)}
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    {formatDuration(selectedDayBucket.totalSeconds)}
                  </span>
                </div>

                {selectedDayBucket.count === 0 ? (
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
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      + Registrar atividade nesta data
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-emerald-100 max-h-[520px] overflow-y-auto pr-1">
                      {visibleSelectedDayItems.map((item) => (
                        <CalendarSideRow
                          key={item.id}
                          item={item}
                          onEdit={handleEditActivity}
                        />
                      ))}
                    </div>

                    {remainingSelectedDayCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleCalendarDayCount((prev) => prev + CALENDAR_DAY_BATCH_STEP)
                        }
                        className="w-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold py-1.5 rounded-full"
                      >
                        Carregar mais ({remainingSelectedDayCount} restantes)
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
