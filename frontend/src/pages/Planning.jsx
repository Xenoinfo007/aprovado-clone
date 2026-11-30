import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Save,
  FileUp,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
  Clock,
  Sparkles,
  Play,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';
import { ListSkeleton } from '../components/common/SkeletonLoaders';

const WEEKDAYS_ORDERED = [
  { dayOfWeek: 1, short: 'Seg', label: 'Segunda-feira' },
  { dayOfWeek: 2, short: 'Ter', label: 'Terça-feira' },
  { dayOfWeek: 3, short: 'Qua', label: 'Quarta-feira' },
  { dayOfWeek: 4, short: 'Qui', label: 'Quinta-feira' },
  { dayOfWeek: 5, short: 'Sex', label: 'Sexta-feira' },
  { dayOfWeek: 6, short: 'Sáb', label: 'Sábado' },
  { dayOfWeek: 0, short: 'Dom', label: 'Domingo' },
];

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

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo PDF.'));
    reader.readAsDataURL(file);
  });
}

export default function Planning() {
  const { subjects = [], openActivityModal, refreshData } = useStudy();
  const pdfInputRef = useRef(null);

  const [weekRefDate, setWeekRefDate] = useState(() => new Date());
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Estado editável das metas da semana
  const [draftItems, setDraftItems] = useState([]);
  const [feedback, setFeedback] = useState(null);

  // Modal de Importação de Cronograma em PDF
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [analyzingPdf, setAnalyzingPdf] = useState(false);
  const [applyingImport, setApplyingImport] = useState(false);
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfWarning, setPdfWarning] = useState(null);
  const [pdfError, setPdfError] = useState(null);
  const [pdfRawText, setPdfRawText] = useState('');
  const [previewWeekly, setPreviewWeekly] = useState([]);
  const [previewDaily, setPreviewDaily] = useState([]);

  const fetchPlan = useCallback(async (refDate) => {
    setLoading(true);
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
      setLoading(false);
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

  const dailySlotsByDay = useMemo(() => {
    const map = {};
    WEEKDAYS_ORDERED.forEach((d) => {
      map[d.dayOfWeek] = [];
    });
    (plan?.dailySlots || []).forEach((slot) => {
      if (!map[slot.dayOfWeek]) map[slot.dayOfWeek] = [];
      map[slot.dayOfWeek].push(slot);
    });
    return map;
  }, [plan]);

  const hasDailySlots = (plan?.dailySlots || []).length > 0;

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
      {
        subjectId: available?.id || '',
        hours: 2,
        minutes: 0,
        studiedSeconds: 0,
      },
    ]);
  };

  const handleSaveManualPlan = async () => {
    setSaving(true);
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
      setFeedback({ type: 'success', text: 'Planejamento semanal salvo com sucesso!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Erro ao salvar planejamento.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Upload e análise de PDF
  const handlePdfFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.xlsx') && !lower.endsWith('.txt') && !lower.endsWith('.csv')) {
      setPdfError('Selecione um arquivo .pdf, .xlsx ou .txt.');
      return;
    }

    setPdfFileName(file.name);
    setAnalyzingPdf(true);
    setPdfError(null);
    setPdfWarning(null);
    try {
      const fileBase64 = await fileToBase64(file);
      const { data } = await api.post('/study-plan/import-pdf', {
        filename: file.name,
        fileBase64,
      });
      setPdfRawText(data.rawTextPreview || '');
      setPdfWarning(data.warning || null);
      setPreviewWeekly(
        (data.weeklyItems || []).map((it) => ({
          ...it,
          hours: Math.floor((it.targetSeconds || 3600) / 3600),
          minutes: Math.floor(((it.targetSeconds || 3600) % 3600) / 60),
        }))
      );
      setPreviewDaily(data.dailySchedule || []);
    } catch (err) {
      setPdfError(err.response?.data?.error || err.message || 'Erro ao ler o PDF.');
    } finally {
      setAnalyzingPdf(false);
    }
  };

  // Reanalisa texto colado ou editado
  const handleAnalyzeRawText = async () => {
    if (!pdfRawText.trim()) return;
    setAnalyzingPdf(true);
    setPdfError(null);
    setPdfWarning(null);
    try {
      const { data } = await api.post('/study-plan/import-pdf', {
        rawText: pdfRawText,
      });
      setPdfWarning(data.warning || null);
      setPreviewWeekly(
        (data.weeklyItems || []).map((it) => ({
          ...it,
          hours: Math.floor((it.targetSeconds || 3600) / 3600),
          minutes: Math.floor(((it.targetSeconds || 3600) % 3600) / 60),
        }))
      );
      setPreviewDaily(data.dailySchedule || []);
    } catch (err) {
      setPdfError(err.response?.data?.error || 'Erro ao analisar o texto do cronograma.');
    } finally {
      setAnalyzingPdf(false);
    }
  };

  const handleApplyPdfImport = async () => {
    if (previewWeekly.length === 0 || applyingImport) return;
    setApplyingImport(true);
    setPdfError(null);
    try {
      const weeklyPayload = previewWeekly
        .filter((it) => String(it.subjectName || '').trim())
        .map((it) => ({
          subjectName: String(it.subjectName).trim(),
          matchedSubjectId: it.matchedSubjectId || null,
          targetSeconds: Math.max(
            900,
            (Number(it.hours) || 0) * 3600 + (Number(it.minutes) || 0) * 60
          ),
        }));

      const { data } = await api.post('/study-plan/apply-import', {
        weekDate: toDateParam(weekRefDate),
        weeklyItems: weeklyPayload,
        dailySchedule: previewDaily,
      });

      await refreshData();
      if (data.plan) {
        setPlan(data.plan);
        setDraftItems(
          (data.plan.items || []).map((it) => ({
            subjectId: it.subjectId,
            hours: Math.floor((it.targetSeconds || 0) / 3600),
            minutes: Math.floor(((it.targetSeconds || 0) % 3600) / 60),
            studiedSeconds: it.studiedSeconds || 0,
          }))
        );
      }

      setShowPdfModal(false);
      setFeedback({
        type: 'success',
        text: `Cronograma aplicado com sucesso! ${weeklyPayload.length} matéria(s) planejada(s)${
          data.createdSubjects > 0 ? ` (${data.createdSubjects} matéria(s) criada(s) automaticamente)` : ''
        }.`,
      });
    } catch (err) {
      setPdfError(err.response?.data?.error || 'Erro ao aplicar o cronograma.');
    } finally {
      setApplyingImport(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Metas Semanais */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-2xl font-light text-gray-700">Planejamento Semanal</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Defina suas metas de horas por matéria ou importe seu cronograma em PDF para preencher a semana automaticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowPdfModal(true);
                setPdfError(null);
              }}
              className="bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[#5252D4] text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5"
            >
              <FileUp size={14} />
              Importar Cronograma (PDF)
            </button>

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
              disabled={saving}
              onClick={handleSaveManualPlan}
              className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
            >
              <Save size={13} />
              {saving ? 'Salvando...' : 'Salvar Metas'}
            </button>
          </div>
        </div>

        {/* Navegação de Semana + Resumo Geral */}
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
                {plan ? `${formatDayMonth(plan.weekStart)} a ${formatDayMonth(plan.weekEnd)}` : 'Semana Atual'}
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
                Estudado: <strong className="text-gray-900">{formatDuration(summary.studiedTotal)}</strong>
              </span>
              <span className="font-semibold text-gray-600">
                Meta: <strong className="text-[#5252D4]">{formatDuration(summary.targetTotal)}</strong> ({summary.pct}%)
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

        {feedback && (
          <div
            className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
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

        {/* Lista de Metas Semanais por Matéria */}
        {loading ? (
          <ListSkeleton rows={4} />
        ) : draftItems.length === 0 ? (
          <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
            <Calendar size={32} className="mx-auto text-gray-300" />
            <p className="text-sm text-gray-500">Nenhuma meta semanal definida para esta semana.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setShowPdfModal(true)}
                className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-2 rounded-full inline-flex items-center gap-1.5"
              >
                <FileUp size={13} />
                Importar Cronograma em PDF
              </button>
              <button
                type="button"
                onClick={handleAddManualRow}
                className="bg-white border border-gray-300 text-gray-700 text-xs font-semibold px-4 py-2 rounded-full"
              >
                + Adicionar Manualmente
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {draftItems.map((item, idx) => {
              const sub = subjectMap.get(item.subjectId);
              const targetSec = (Number(item.hours) || 0) * 3600 + (Number(item.minutes) || 0) * 60;
              const pct =
                targetSec > 0 ? Math.min(100, Math.round(((item.studiedSeconds || 0) / targetSec) * 100)) : 0;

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
                            prev.map((row, i) => (i === idx ? { ...row, minutes: e.target.value } : row))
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

      {/* Grade Semanal Importada (Segunda a Domingo) */}
      {hasDailySlots && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-700 flex items-center gap-2">
                <Sparkles size={16} className="text-[#5252D4]" />
                Grade Semanal do Cronograma (Seg – Dom)
              </h3>
              <p className="text-xs text-gray-400">
                Clique em qualquer bloco para registrar rapidamente o estudo daquela matéria.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
            {WEEKDAYS_ORDERED.map((wd) => {
              const slots = dailySlotsByDay[wd.dayOfWeek] || [];
              const dayTotal = slots.reduce((acc, s) => acc + (s.durationSeconds || 0), 0);
              return (
                <div
                  key={wd.dayOfWeek}
                  className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                    <span className="text-xs font-bold text-gray-800">{wd.short}</span>
                    {dayTotal > 0 && (
                      <span className="text-[10px] font-bold text-[#5252D4] bg-indigo-100 px-1.5 py-0.5 rounded-full">
                        {formatDuration(dayTotal)}
                      </span>
                    )}
                  </div>

                  {slots.length === 0 ? (
                    <p className="text-[11px] text-gray-400 italic py-3 text-center">Livre</p>
                  ) : (
                    <div className="space-y-2">
                      {slots.map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() =>
                            openActivityModal(null, {
                              subjectId: slot.subjectId,
                              notes: slot.topic ? `Cronograma (${wd.label}): ${slot.topic}` : `Cronograma (${wd.label})`,
                            })
                          }
                          className="w-full text-left bg-white hover:bg-indigo-50/70 border border-gray-200 rounded-lg p-2 space-y-1 transition-colors border-l-4"
                          style={{ borderLeftColor: slot.subject?.color || '#5252D4' }}
                        >
                          <p className="text-[11px] font-bold text-gray-800 leading-tight">
                            {slot.subject?.name || 'Matéria'}
                          </p>
                          <div className="flex items-center justify-between text-[10px] text-gray-500">
                            <span className="flex items-center gap-0.5">
                              <Clock size={10} />
                              {formatDuration(slot.durationSeconds)}
                            </span>
                            <Play size={9} className="text-[#5252D4]" />
                          </div>
                          {slot.topic && (
                            <p className="text-[10px] text-gray-500 italic line-clamp-2">
                              {slot.topic}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Importação de Cronograma (PDF, Excel .xlsx ou Texto — via Portal) */}
      {showPdfModal &&
        createPortal(
          <div
            className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowPdfModal(false);
            }}
          >
            <div className="modal-panel reader-modal-shadow bg-white rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200">
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,.xlsx,.txt,.csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
                onChange={handlePdfFileSelected}
                className="hidden"
              />

              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-slate-50">
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">
                    Importar Cronograma (PDF, Excel ou Texto)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Lê seu cronograma, extrai matérias, dias da semana e carga horária e aplica direto ao planejamento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-200"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/70 border border-dashed border-indigo-300 rounded-xl p-4">
                  <div>
                    <p className="text-xs font-bold text-indigo-900">
                      {pdfFileName
                        ? `Arquivo selecionado: ${pdfFileName}`
                        : 'Selecione o arquivo .PDF, .XLSX ou .TXT do seu cronograma'}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 mt-0.5">
                      Compatível com PDFs digitais (Word, Google Docs, Canva, Estratégia, Gran) e planilhas Excel.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={analyzingPdf}
                    onClick={() => pdfInputRef.current?.click()}
                    className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5"
                  >
                    <FileUp size={14} />
                    {analyzingPdf ? 'Lendo arquivo...' : 'Escolher arquivo'}
                  </button>
                </div>

                {pdfError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{pdfError}</span>
                  </div>
                )}

                {pdfWarning && (
                  <div className="bg-slate-100 border border-slate-300 text-slate-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0 text-[#5252D4]" />
                    <span>{pdfWarning}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-gray-600">
                      Texto lido do cronograma (você pode colar ou editar livremente):
                    </label>
                    <button
                      type="button"
                      disabled={analyzingPdf || !pdfRawText.trim()}
                      onClick={handleAnalyzeRawText}
                      className="bg-indigo-50 hover:bg-indigo-100 text-[#5252D4] text-xs font-semibold px-3 py-1 rounded-full disabled:opacity-40"
                    >
                      Analisar texto
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={pdfRawText}
                    onChange={(e) => setPdfRawText(e.target.value)}
                    placeholder={'Exemplo:\nSegunda: Direito Penal - 2h\nSegunda: Raciocínio Lógico - 1h30\nTerça: Direito Administrativo - 2h'}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs font-mono bg-gray-50"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                      Metas Detectadas ({previewWeekly.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewWeekly((prev) => [
                          ...prev,
                          {
                            subjectName: subjects[0]?.name || '',
                            matchedSubjectId: subjects[0]?.id || null,
                            hours: 2,
                            minutes: 0,
                            days: [],
                          },
                        ])
                      }
                      className="bg-indigo-50 hover:bg-indigo-100 text-[#5252D4] text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1"
                    >
                      <Plus size={12} />
                      Adicionar matéria
                    </button>
                  </div>

                  {previewWeekly.length === 0 ? (
                    <p className="text-xs text-gray-400 italic py-5 text-center border border-dashed border-gray-200 rounded-lg">
                      Envie um arquivo, cole o texto acima e clique em "Analisar texto" ou clique em "+ Adicionar matéria".
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {previewWeekly.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg p-2.5"
                        >
                          <input
                            type="text"
                            list="aprovado-subjects-datalist"
                            value={item.subjectName}
                            onChange={(e) => {
                              const val = e.target.value;
                              const found = subjects.find(
                                (s) => s.name.toLowerCase() === val.trim().toLowerCase()
                              );
                              setPreviewWeekly((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        subjectName: val,
                                        matchedSubjectId: found ? found.id : null,
                                      }
                                    : row
                                )
                              );
                            }}
                            placeholder="Digite ou escolha a matéria"
                            className="flex-1 min-w-[180px] border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white font-semibold"
                          />

                          {item.matchedSubjectId ? (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                              Já cadastrada
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold bg-indigo-100 text-[#5252D4] px-2 py-0.5 rounded-full">
                              Criar nova
                            </span>
                          )}

                          <div className="flex items-center gap-1 text-xs">
                            <input
                              type="number"
                              min="0"
                              max="60"
                              value={item.hours}
                              onChange={(e) =>
                                setPreviewWeekly((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, hours: e.target.value } : row
                                  )
                                )
                              }
                              className="w-14 border border-gray-300 rounded px-1.5 py-1 text-xs text-center bg-white"
                            />
                            <span>h</span>
                            <input
                              type="number"
                              min="0"
                              max="59"
                              value={item.minutes}
                              onChange={(e) =>
                                setPreviewWeekly((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, minutes: e.target.value } : row
                                  )
                                )
                              }
                              className="w-14 border border-gray-300 rounded px-1.5 py-1 text-xs text-center bg-white"
                            />
                            <span>m</span>
                          </div>

                          {item.days?.length > 0 && (
                            <span className="text-[10px] text-gray-500">
                              ({item.days.join(', ')})
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setPreviewWeekly((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-gray-400 hover:text-[#CC2947] p-1"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}

                      <datalist id="aprovado-subjects-datalist">
                        {subjects.map((s) => (
                          <option key={s.id} value={s.name} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-2">
                <span className="text-xs text-gray-500">
                  {previewDaily.length > 0
                    ? `${previewDaily.length} bloco(s) distribuído(s) na grade Seg–Dom`
                    : 'Matérias novas serão cadastradas automaticamente'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPdfModal(false)}
                    className="bg-white border border-gray-300 text-gray-700 text-xs font-medium px-4 py-2 rounded-full"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={previewWeekly.length === 0 || applyingImport}
                    onClick={handleApplyPdfImport}
                    className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-50 text-white text-xs font-semibold px-5 py-2 rounded-full flex items-center gap-1.5"
                  >
                    <CheckCircle2 size={14} />
                    {applyingImport ? 'Aplicando...' : 'Aplicar ao Planejamento'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
