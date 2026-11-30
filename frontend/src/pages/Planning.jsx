import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Save,
  FileUp,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  Calendar,
  Maximize2,
  Target,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';
import { ListSkeleton } from '../components/common/SkeletonLoaders';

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

function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export default function Planning() {
  const { subjects = [] } = useStudy();
  const pdfInputRef = useRef(null);

  // Sub-abas: 'cronograma-pdf' (mostra o PDF visualmente) | 'metas' (metas semanais de horas)
  const [subTab, setSubTab] = useState('cronograma-pdf');

  // Estado dos PDFs / Imagens de Cronograma salvos
  const [pdfs, setPdfs] = useState([]);
  const [selectedPdfId, setSelectedPdfId] = useState(null);
  const [loadingPdfs, setLoadingPdfs] = useState(true);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [fullscreenPdf, setFullscreenPdf] = useState(false);

  // Estado das Metas Semanais
  const [weekRefDate, setWeekRefDate] = useState(() => new Date());
  const [plan, setPlan] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);
  const [draftItems, setDraftItems] = useState([]);
  const [feedback, setFeedback] = useState(null);

  const apiBaseUrl = api.defaults.baseURL || 'http://127.0.0.1:3333/api';

  const fetchPdfs = useCallback(async () => {
    try {
      const { data } = await api.get('/study-plan/pdfs');
      const list = Array.isArray(data) ? data : [];
      setPdfs(list);
      setSelectedPdfId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err) {
      console.error('Erro ao buscar cronogramas PDF:', err);
    } finally {
      setLoadingPdfs(false);
    }
  }, []);

  const fetchPlan = useCallback(async (refDate) => {
    setLoadingPlan(true);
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
      setLoadingPlan(false);
    }
  }, []);

  useEffect(() => {
    fetchPdfs();
  }, [fetchPdfs]);

  useEffect(() => {
    fetchPlan(weekRefDate);
  }, [fetchPlan, weekRefDate]);

  const selectedPdf = useMemo(
    () => pdfs.find((p) => p.id === selectedPdfId) || pdfs[0] || null,
    [pdfs, selectedPdfId]
  );

  const selectedPdfUrl = selectedPdf
    ? `${apiBaseUrl}/study-plan/pdfs/${selectedPdf.id}/file#view=FitH`
    : '';

  const handleUploadPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    const allowed =
      lower.endsWith('.pdf') ||
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp');

    if (!allowed) {
      setFeedback({
        type: 'error',
        text: 'Formato inválido. Selecione um arquivo .PDF (ou imagem .PNG/.JPG) do seu cronograma.',
      });
      return;
    }

    setUploadingPdf(true);
    setFeedback(null);
    try {
      const fileBase64 = await fileToBase64(file);
      const { data } = await api.post('/study-plan/pdfs', {
        filename: file.name,
        title: file.name.replace(/\.[^.]+$/, ''),
        fileBase64,
      });

      setPdfs((prev) => [data, ...prev]);
      setSelectedPdfId(data.id);
      setSubTab('cronograma-pdf');
      setFeedback({
        type: 'success',
        text: `Cronograma "${data.title}" adicionado com sucesso!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || err.message || 'Erro ao enviar arquivo do cronograma.',
      });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleDeletePdf = async (doc) => {
    if (!window.confirm(`Remover o cronograma "${doc.title}"?`)) return;
    try {
      await api.delete(`/study-plan/pdfs/${doc.id}`);
      setPdfs((prev) => {
        const next = prev.filter((p) => p.id !== doc.id);
        if (selectedPdfId === doc.id) {
          setSelectedPdfId(next[0]?.id || null);
        }
        return next;
      });
      setFullscreenPdf(false);
    } catch {
      alert('Erro ao excluir arquivo.');
    }
  };

  // Metas Semanais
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
      { subjectId: available?.id || '', hours: 2, minutes: 0, studiedSeconds: 0 },
    ]);
  };

  const handleSaveManualPlan = async () => {
    setSavingPlan(true);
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
      setFeedback({ type: 'success', text: 'Metas semanais salvas com sucesso!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Erro ao salvar planejamento.',
      });
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="space-y-0">
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
        onChange={handleUploadPdf}
        className="hidden"
      />

      {/* Abas superiores: CRONOGRAMA (PDF) | METAS SEMANAIS */}
      <div className="flex items-end gap-1">
        <button
          type="button"
          onClick={() => setSubTab('cronograma-pdf')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md flex items-center gap-1.5 transition-colors ${
            subTab === 'cronograma-pdf'
              ? 'bg-white text-gray-800 border-t border-x border-gray-200 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          <FileText size={13} />
          Cronograma (PDF)
          {pdfs.length > 0 && (
            <span className="bg-indigo-100 text-[#5252D4] text-[10px] font-bold px-1.5 rounded-full">
              {pdfs.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('metas')}
          className={`px-6 py-3 text-xs font-semibold tracking-wider uppercase rounded-t-md flex items-center gap-1.5 transition-colors ${
            subTab === 'metas'
              ? 'bg-white text-gray-800 border-t border-x border-gray-200 shadow-sm'
              : 'bg-[#D6D6D6] hover:bg-[#CBCBCB] text-gray-600'
          }`}
        >
          <Target size={13} />
          Metas Semanais
        </button>
      </div>

      {/* Container principal */}
      <div className="bg-white rounded-b-xl rounded-tr-xl border border-gray-200 shadow-sm p-6 space-y-5">
        {feedback && (
          <div
            className={`slide-down-in flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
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

        {subTab === 'cronograma-pdf' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-2xl font-light text-gray-700">Visualizador de Cronograma (PDF)</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Envie o arquivo PDF (ou imagem) do seu cronograma para visualizá-lo integralmente aqui dentro do app, sem alterações.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingPdf}
                  onClick={() => pdfInputRef.current?.click()}
                  className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
                >
                  <FileUp size={14} />
                  {uploadingPdf ? 'Enviando...' : pdfs.length > 0 ? 'Adicionar Novo PDF' : 'Enviar Cronograma (PDF)'}
                </button>

                {selectedPdf && (
                  <>
                    <button
                      type="button"
                      onClick={() => setFullscreenPdf(true)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1.5"
                      title="Expandir cronograma em tela cheia"
                    >
                      <Maximize2 size={13} />
                      Tela Cheia
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePdf(selectedPdf)}
                      className="bg-white hover:bg-rose-50 border border-gray-200 hover:border-rose-200 text-gray-500 hover:text-[#CC2947] text-xs font-medium px-3 py-2 rounded-full flex items-center gap-1"
                      title="Remover este cronograma"
                    >
                      <Trash2 size={13} />
                      Remover
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Seletor de arquivos salvos (caso tenha mais de um cronograma/edital) */}
            {pdfs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {pdfs.map((doc) => {
                  const active = selectedPdf?.id === doc.id;
                  const isImg = String(doc.mimeType || '').startsWith('image/');
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedPdfId(doc.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isImg ? <ImageIcon size={12} /> : <FileText size={12} />}
                      <span className="max-w-[200px] truncate">{doc.title}</span>
                      <span className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                        ({formatFileSize(doc.sizeBytes)})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Área Visual Direta do PDF / Imagem */}
            {loadingPdfs ? (
              <ListSkeleton rows={4} />
            ) : !selectedPdf ? (
              <div className="text-center py-16 space-y-3 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-[#5252D4] flex items-center justify-center">
                  <FileUp size={26} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-gray-700">
                    Nenhum cronograma em PDF adicionado ainda
                  </p>
                  <p className="text-xs text-gray-400 max-w-md mx-auto">
                    Envie o PDF original (ou imagem) do seu cronograma de estudos. Ele ficará salvo localmente e será exibido na íntegra aqui.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-5 py-2.5 rounded-full inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FileUp size={14} />
                  Escolher Cronograma (.PDF ou Imagem)
                </button>
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-inner">
                {String(selectedPdf.mimeType || '').startsWith('image/') ? (
                  <div className="p-4 flex justify-center overflow-auto max-h-[78vh] bg-slate-100">
                    <img
                      src={selectedPdfUrl}
                      alt={selectedPdf.title}
                      className="max-w-full h-auto rounded-lg shadow-md"
                    />
                  </div>
                ) : (
                  <iframe
                    key={selectedPdf.id}
                    src={selectedPdfUrl}
                    title={selectedPdf.title}
                    className="w-full h-[76vh] bg-slate-100"
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          /* Sub-aba: Metas Semanais */
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-2xl font-light text-gray-700">Metas Semanais</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Defina sua meta semanal de horas por matéria e acompanhe automaticamente com seus estudos registrados.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
                  disabled={savingPlan}
                  onClick={handleSaveManualPlan}
                  className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
                >
                  <Save size={13} />
                  {savingPlan ? 'Salvando...' : 'Salvar Metas'}
                </button>
              </div>
            </div>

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
                    {plan
                      ? `${formatDayMonth(plan.weekStart)} a ${formatDayMonth(plan.weekEnd)}`
                      : 'Semana Atual'}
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
                    Estudado:{' '}
                    <strong className="text-gray-900">{formatDuration(summary.studiedTotal)}</strong>
                  </span>
                  <span className="font-semibold text-gray-600">
                    Meta:{' '}
                    <strong className="text-[#5252D4]">{formatDuration(summary.targetTotal)}</strong> (
                    {summary.pct}%)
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

            {loadingPlan ? (
              <ListSkeleton rows={4} />
            ) : draftItems.length === 0 ? (
              <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
                <Calendar size={32} className="mx-auto text-gray-300" />
                <p className="text-sm text-gray-500">Nenhuma meta definida para esta semana.</p>
                <button
                  type="button"
                  onClick={handleAddManualRow}
                  className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-2 rounded-full"
                >
                  + Adicionar Primeira Meta
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {draftItems.map((item, idx) => {
                  const sub = subjectMap.get(item.subjectId);
                  const targetSec =
                    (Number(item.hours) || 0) * 3600 + (Number(item.minutes) || 0) * 60;
                  const pct =
                    targetSec > 0
                      ? Math.min(100, Math.round(((item.studiedSeconds || 0) / targetSec) * 100))
                      : 0;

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
                                prev.map((row, i) =>
                                  i === idx ? { ...row, subjectId: val } : row
                                )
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
                                prev.map((row, i) =>
                                  i === idx ? { ...row, hours: e.target.value } : row
                                )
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
                                prev.map((row, i) =>
                                  i === idx ? { ...row, minutes: e.target.value } : row
                                )
                              )
                            }
                            className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-xs text-center font-semibold"
                          />
                          <span className="text-gray-500">m</span>

                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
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
                          {formatDuration(item.studiedSeconds || 0)} / {formatDuration(targetSec)} (
                          {pct}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Tela Cheia para visualizar o PDF do Cronograma */}
      {fullscreenPdf &&
        selectedPdf &&
        createPortal(
          <div className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-[4px] flex flex-col p-3 sm:p-5">
            <div className="bg-white rounded-t-2xl px-5 py-3 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-[#5252D4]" />
                <span className="text-sm font-bold text-slate-800">{selectedPdf.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenPdf(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1"
              >
                <X size={14} />
                Fechar Tela Cheia
              </button>
            </div>
            <div className="flex-1 bg-slate-100 rounded-b-2xl overflow-hidden">
              {String(selectedPdf.mimeType || '').startsWith('image/') ? (
                <div className="h-full overflow-auto p-4 flex justify-center">
                  <img src={selectedPdfUrl} alt={selectedPdf.title} className="max-w-full h-auto" />
                </div>
              ) : (
                <iframe
                  src={selectedPdfUrl}
                  title={selectedPdf.title}
                  className="w-full h-full"
                />
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
