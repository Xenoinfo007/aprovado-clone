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
  StickyNote,
  Save,
  Type,
  Sparkles,
} from 'lucide-react';
import { ReaderSkeleton } from './SkeletonLoaders';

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

const NOISE_BLOCK_REGEX =
  /^(?:baixar vers[aã]o completa:?|baixar vers[aã]o resumida:?|confira abaixo o [ií]ndice\.?\s*bons estudos\.?|bons estudos\.?|comentado|þ|b|p|\*)$/i;

function decodeStrayEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\u00A0/g, ' ');
}

function normalizeReaderBlocks(rawText) {
  const cleaned = decodeStrayEntities(decodeStrayEntities(rawText))
    .replace(/[\u00FE\uF000-\uF8FF\u200B\uFEFF]/g, '')
    .replace(/\r/g, '\n')
    .trim();

  if (!cleaned) return [];

  const lines = cleaned
    .split(/\n+/)
    .map((l) => l.replace(/[ \t\u00A0]+/g, ' ').trim())
    .filter((l) => l.length > 0 && !NOISE_BLOCK_REGEX.test(l));

  // Une eventuais fragmentos quebrados no meio da frase
  const paragraphs = [];
  for (const line of lines) {
    if (paragraphs.length > 0) {
      const prev = paragraphs[paragraphs.length - 1];
      const prevUpper = /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{2,22}$/.test(prev);
      const currUpper = /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ\s/-]{2,36}$/.test(line);
      if (prevUpper && currUpper && prev.length + line.length <= 48) {
        paragraphs[paragraphs.length - 1] = `${prev} ${line}`;
        continue;
      }

      const prevEndsSentence = /[.!?;:»”")]\s*$/.test(prev);
      const currStartsBullet = line.startsWith('• ') || line.startsWith('§ ');
      const currStartsLower = /^[a-záàâãéêíóôõúç0-9(,;]/.test(line);
      if (!prevEndsSentence && !currStartsBullet && currStartsLower) {
        paragraphs[paragraphs.length - 1] = `${prev} ${line}`;
        continue;
      }
    }
    paragraphs.push(line);
  }

  return paragraphs.map((p) => {
    if (p.startsWith('• ') || p.startsWith('- ')) {
      return { type: 'bullet', text: p.slice(2).trim() };
    }
    if (p.startsWith('§ ')) {
      return { type: 'callout', text: p.slice(2).trim() };
    }
    if (
      /^(?:DIREITO\s+[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ\s]+|ENUNCIADO OFICIAL|TESE FIXADA|RESUMO|EM RESUMO|CONCLUS[ÃA]O|S[ÚU]MULA(?:\s+VINCULANTE)?\s+N[º°.]?\s*\d+|TEMA(?:\s+REPETITIVO)?\s+\d+|PROCESSO EM PAUTA|ENTENDIMENTO DO (?:STF|STJ)|IMAGINE A SEGUINTE SITUA[ÇC][ÃA]O)/i.test(
        p
      ) ||
      (p.length <= 85 && (p.endsWith(':') || p.endsWith('?')) && !/^https?:\/\//i.test(p))
    ) {
      return { type: 'subheading', text: p };
    }
    if (
      /^(?:Tese:|Enunciado:|Ementa:|Súmula\s+\d+|Informativo\s+\d+)/i.test(p) ||
      (p.startsWith('"') && p.endsWith('"') && p.length >= 50)
    ) {
      return { type: 'callout', text: p };
    }
    return { type: 'paragraph', text: p };
  });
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

  const blocks = useMemo(() => normalizeReaderBlocks(content), [content]);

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
      className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel reader-modal-shadow bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200/80">
        {/* Barra Superior */}
        <div className="px-5 sm:px-8 py-3.5 border-b border-slate-200/80 bg-slate-50/95 flex items-center justify-between gap-3 shrink-0">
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
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border ${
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

        {/* Folha Editorial de Leitura */}
        <div className="flex-1 overflow-y-auto bg-[#F4F6FB] px-4 sm:px-8 py-6 sm:py-8">
          <article className="mx-auto max-w-[70ch] bg-white rounded-2xl border border-slate-200/90 shadow-[0_6px_24px_-12px_rgba(15,23,42,0.12)] px-6 sm:px-12 py-8 sm:py-10 space-y-6">
            <header className="space-y-2.5 border-b border-slate-100 pb-5">
              <h1
                className="text-xl sm:text-[24px] font-bold text-slate-900 leading-[1.34] tracking-[-0.015em]"
                style={{
                  fontFamily: serifMode ? 'Georgia, "Times New Roman", serif' : 'inherit',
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

            {loading ? (
              <ReaderSkeleton label={loadingText} />
            ) : blocks.length === 0 ? (
              <p className="text-sm text-slate-500 italic py-6">
                Conteúdo textual detalhado indisponível para este item.
              </p>
            ) : (
              <div
                className="space-y-4 text-slate-800"
                style={{
                  fontSize: `${fontSize}px`,
                  lineHeight: 1.76,
                  fontFamily: serifMode ? 'Georgia, Cambria, "Times New Roman", serif' : 'inherit',
                }}
              >
                {blocks.map((block, idx) => {
                  if (block.type === 'subheading') {
                    return (
                      <h2
                        key={idx}
                        className="font-bold text-slate-900 pt-3 pb-0.5 border-b border-slate-100 leading-snug"
                        style={{ fontSize: `${Math.min(fontSize + 1, 21)}px` }}
                      >
                        {block.text}
                      </h2>
                    );
                  }
                  if (block.type === 'callout') {
                    return (
                      <blockquote
                        key={idx}
                        className="border-l-[3px] border-[#5252D4] bg-indigo-50/40 rounded-r-xl px-4 py-3 text-slate-800 font-medium"
                      >
                        {block.text}
                      </blockquote>
                    );
                  }
                  if (block.type === 'bullet') {
                    return (
                      <div key={idx} className="flex items-start gap-2.5 pl-2">
                        <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#5252D4] shrink-0" />
                        <p className="flex-1 text-slate-700">{block.text}</p>
                      </div>
                    );
                  }
                  return (
                    <p key={idx} className="text-slate-700 text-justify">
                      {block.text}
                    </p>
                  );
                })}
              </div>
            )}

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
                  placeholder="Registre observações, exceções ou pegadinhas de prova sobre este precedente..."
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

        {/* Barra Inferior */}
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
