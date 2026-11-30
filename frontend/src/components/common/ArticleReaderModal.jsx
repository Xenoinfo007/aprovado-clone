import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  BookOpen,
  CheckCircle2,
  Circle,
  RefreshCw,
  StickyNote,
  Save,
  Type,
  Sparkles,
} from 'lucide-react';

function formatEditorialDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function classifyParagraph(line) {
  const trimmed = line.trim();
  if (!trimmed) return { type: 'empty', text: '' };

  if (trimmed.startsWith('• ') || trimmed.startsWith('- ')) {
    return { type: 'bullet', text: trimmed.slice(2).trim() };
  }

  // Cabeçalhos / subtítulos editoriais típicos do Dizer o Direito e decisões oficiais
  if (
    /^(?:ENUNCIADO OFICIAL|TESE FIXADA|RESUMO|EM RESUMO|CONCLUS[ÃA]O|S[ÚU]MULA(?:\s+VINCULANTE)?\s+N[º°.]?\s*\d+|PROCESSO EM PAUTA|DECIS[ÃA]O|ENTENDIMENTO DO (?:STF|STJ)|COMO O ASSUNTO|O QUE DECIDIU)/i.test(
      trimmed
    ) ||
    (trimmed.length <= 95 &&
      (trimmed.endsWith(':') || trimmed.endsWith('?')) &&
      !/^https?:\/\//i.test(trimmed))
  ) {
    return { type: 'subheading', text: trimmed };
  }

  if (
    /^(?:Tese:|Enunciado:|Ementa:|Súmula\s+\d+|Informativo\s+\d+)/i.test(trimmed) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 60)
  ) {
    return { type: 'callout', text: trimmed };
  }

  return { type: 'paragraph', text: trimmed };
}

export default function ArticleReaderModal({
  isOpen,
  onClose,
  title,
  subtitleBadges = [],
  publishedAt,
  sourceName,
  topics = [],
  content = '',
  loading = false,
  loadingText = 'Carregando teor completo...',
  url = '',
  // Recursos opcionais (usados na aba Jurisprudência e Artigos)
  isRead,
  onToggleRead,
  onRegisterStudy,
  noteValue,
  onSaveNote,
  savingNote = false,
}) {
  const [fontSize, setFontSize] = useState(15);
  const [serifMode, setSerifMode] = useState(false);
  const [noteDraft, setNoteDraft] = useState(noteValue || '');
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  useEffect(() => {
    setNoteDraft(noteValue || '');
    setNoteSavedToast(false);
  }, [noteValue, title, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const blocks = useMemo(() => {
    const raw = String(content || '').trim();
    if (!raw) return [];
    return raw
      .split(/\n{2,}|\n(?=[•\-]\s)/)
      .map((chunk) => chunk.replace(/\n+/g, ' ').trim())
      .filter(Boolean)
      .map(classifyParagraph);
  }, [content]);

  if (!isOpen) return null;

  const formattedDate = formatEditorialDate(publishedAt);

  const handleSaveNoteClick = async () => {
    if (!onSaveNote) return;
    await onSaveNote(noteDraft);
    setNoteSavedToast(true);
    setTimeout(() => setNoteSavedToast(false), 2500);
  };

  return createPortal(
    <div
      className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel reader-modal-shadow bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200/80">
        {/* Barra Superior Discreta de Leitura */}
        <div className="px-5 sm:px-8 py-3.5 border-b border-slate-200/80 bg-slate-50/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {sourceName && (
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                  sourceName === 'Dizer o Direito'
                    ? 'bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white'
                    : 'bg-slate-800 text-white'
                }`}
              >
                {sourceName === 'Dizer o Direito' && <Sparkles size={10} />}
                {sourceName}
              </span>
            )}
            {subtitleBadges.map((b, idx) => (
              <span
                key={idx}
                className={
                  b.className ||
                  'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700'
                }
              >
                {b.label}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSerifMode((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border ${
                serifMode
                  ? 'bg-indigo-50 border-indigo-200 text-[#5252D4]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Alternar fonte editorial (Serifa / Padrão)"
            >
              <Type size={13} />
              <span className="hidden sm:inline">{serifMode ? 'Serifa' : 'Padrão'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(13, s - 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
              title="Diminuir fonte"
            >
              <ZoomOut size={15} />
            </button>

            <span className="text-[11px] font-mono text-slate-500 w-7 text-center select-none">
              {fontSize}
            </span>

            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(21, s + 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
              title="Aumentar fonte"
            >
              <ZoomIn size={15} />
            </button>

            <div className="w-px h-5 bg-slate-200 mx-1" />

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
              title="Fechar leitura (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Folha Editorial de Leitura (estilo Dizer o Direito) */}
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] px-4 sm:px-8 py-6 sm:py-8">
          <article className="mx-auto max-w-[68ch] bg-white rounded-xl border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] px-6 sm:px-11 py-7 sm:py-9 space-y-6">
            {/* Cabeçalho do Artigo / Julgado */}
            <header className="space-y-2.5 border-b border-slate-100 pb-5">
              <h1
                className="text-xl sm:text-[24px] font-bold text-slate-900 leading-[1.32] tracking-[-0.015em]"
                style={{
                  fontFamily: serifMode
                    ? 'Georgia, "Times New Roman", serif'
                    : 'inherit',
                }}
              >
                {title}
              </h1>

              {formattedDate && (
                <p className="text-xs italic text-slate-500 capitalize">{formattedDate}</p>
              )}

              {topics.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {topics.map((t) => (
                    <span
                      key={t}
                      className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </header>

            {/* Corpo de Leitura */}
            {loading ? (
              <div className="py-16 text-center space-y-3">
                <RefreshCw size={24} className="mx-auto animate-spin text-[#5252D4]" />
                <p className="text-xs font-medium text-slate-500">{loadingText}</p>
              </div>
            ) : blocks.length === 0 ? (
              <p className="text-sm text-slate-500 italic py-6">
                Conteúdo textual detalhado indisponível para este item.
              </p>
            ) : (
              <div
                className="space-y-4 text-slate-800"
                style={{
                  fontSize: `${fontSize}px`,
                  lineHeight: 1.78,
                  fontFamily: serifMode
                    ? 'Georgia, Cambria, "Times New Roman", serif'
                    : 'inherit',
                }}
              >
                {blocks.map((block, idx) => {
                  if (block.type === 'subheading') {
                    return (
                      <h2
                        key={idx}
                        className="font-bold italic text-slate-900 pt-2 leading-snug"
                        style={{ fontSize: `${Math.min(fontSize + 1, 22)}px` }}
                      >
                        {block.text}
                      </h2>
                    );
                  }
                  if (block.type === 'callout') {
                    return (
                      <blockquote
                        key={idx}
                        className="border-l-[3px] border-[#5252D4] bg-slate-50 rounded-r-lg px-4 py-3 text-slate-800 font-medium"
                      >
                        {block.text}
                      </blockquote>
                    );
                  }
                  if (block.type === 'bullet') {
                    return (
                      <div key={idx} className="flex items-start gap-2.5 pl-2">
                        <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#5252D4] shrink-0" />
                        <p className="flex-1">{block.text}</p>
                      </div>
                    );
                  }
                  return (
                    <p key={idx} className="text-slate-700">
                      {block.text}
                    </p>
                  );
                })}
              </div>
            )}

            {/* Bloco de Anotações Pessoais (fundo neutro elegante, sem amarelo) */}
            {typeof onSaveNote === 'function' && (
              <div className="mt-8 pt-6 border-t border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <StickyNote size={14} className="text-[#5252D4]" />
                    Minhas anotações de estudo
                  </label>
                  {noteSavedToast && (
                    <span className="text-[11px] font-semibold text-emerald-600">
                      Anotação salva!
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Registre observações, exceções ou pegadinhas de prova sobre este julgado..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs bg-slate-50 focus:bg-white text-slate-800"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={handleSaveNoteClick}
                    className="bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold px-4 py-1.5 rounded-full flex items-center gap-1.5"
                  >
                    <Save size={12} />
                    {savingNote ? 'Salvando...' : 'Salvar anotação'}
                  </button>
                </div>
              </div>
            )}
          </article>
        </div>

        {/* Barra Inferior de Ações */}
        <div className="px-5 sm:px-8 py-3.5 border-t border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {typeof onToggleRead === 'function' && (
              <button
                type="button"
                onClick={onToggleRead}
                className={`text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1.5 ${
                  isRead
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {isRead ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                {isRead ? 'Marcada como estudada' : 'Marcar como estudada'}
              </button>
            )}

            {typeof onRegisterStudy === 'function' && (
              <button
                type="button"
                onClick={onRegisterStudy}
                className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
              >
                <BookOpen size={13} />
                Registrar leitura no histórico
              </button>
            )}
          </div>

          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-slate-500 hover:text-[#5252D4] inline-flex items-center gap-1"
            >
              Abrir referência original
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
