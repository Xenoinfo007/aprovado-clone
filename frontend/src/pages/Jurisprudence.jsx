import React, { useCallback, useEffect, useState } from 'react';
import {
  Gavel,
  RefreshCw,
  Search,
  ExternalLink,
  CheckCircle2,
  Circle,
  Plus,
  BookOpen,
  Tag,
  Scale,
  Trash2,
  X,
  StickyNote,
  Save,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';

const LEGAL_AREAS = [
  'Direito Constitucional',
  'Direito Administrativo',
  'Direito Penal',
  'Direito Processual Penal',
  'Direito Civil',
  'Direito Processual Civil',
  'Direito Tributário',
  'Direito do Consumidor',
  'Direito do Trabalho',
  'Direito Previdenciário',
  'Direito Empresarial',
  'Direito Ambiental',
  'Direito Eleitoral',
];

function formatDateBR(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(
    2,
    '0'
  )}/${dt.getFullYear()}`;
}

export default function Jurisprudence() {
  const { subjects = [], openActivityModal } = useStudy();

  const [items, setItems] = useState([]);
  const [facets, setFacets] = useState({
    areas: [],
    topics: [],
    totals: { all: 0, stf: 0, stj: 0, sumula: 0, decisao: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);

  // Filtros
  const [courtFilter, setCourtFilter] = useState(''); // '' | 'STF' | 'STJ'
  const [kindFilter, setKindFilter] = useState(''); // '' | 'DECISAO' | 'SUMULA'
  const [areaFilter, setAreaFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [readFilter, setReadFilter] = useState(''); // '' | 'unread' | 'read'
  const [searchQuery, setSearchQuery] = useState('');

  // Anotação inline
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Modal de cadastro manual
  const [showAddModal, setShowAddModal] = useState(false);
  const [formCourt, setFormCourt] = useState('STJ');
  const [formKind, setFormKind] = useState('SUMULA');
  const [formRefCode, setFormRefCode] = useState('');
  const [formArea, setFormArea] = useState('Direito Penal');
  const [formTopicsText, setFormTopicsText] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const fetchJurisprudence = useCallback(async () => {
    try {
      const { data } = await api.get('/jurisprudence', {
        params: {
          court: courtFilter || undefined,
          kind: kindFilter || undefined,
          area: areaFilter || undefined,
          topic: topicFilter || undefined,
          readStatus: readFilter || undefined,
          q: searchQuery.trim() || undefined,
        },
      });
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.facets) setFacets(data.facets);
    } catch (err) {
      console.error('Erro ao carregar jurisprudência:', err);
    } finally {
      setLoading(false);
    }
  }, [courtFilter, kindFilter, areaFilter, topicFilter, readFilter, searchQuery]);

  useEffect(() => {
    fetchJurisprudence();
  }, [fetchJurisprudence]);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const { data } = await api.post('/jurisprudence/sync');
      await fetchJurisprudence();
      setSyncMessage({
        type: 'success',
        text: `Sincronização concluída! ${data.synced || 0} decisão(ões) e julgado(s) do STF/STJ classificados por área e tema.`,
      });
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err.response?.data?.error || 'Não foi possível sincronizar STF e STJ agora.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleRead = async (item) => {
    try {
      const { data } = await api.patch(`/jurisprudence/${item.id}`, { isRead: !item.isRead });
      setItems((prev) => prev.map((it) => (it.id === item.id ? data : it)));
    } catch {
      alert('Erro ao atualizar status de leitura.');
    }
  };

  const handleSaveNote = async (itemId) => {
    try {
      const { data } = await api.patch(`/jurisprudence/${itemId}`, { notes: noteDraft });
      setItems((prev) => prev.map((it) => (it.id === itemId ? data : it)));
      setEditingNoteId(null);
    } catch {
      alert('Erro ao salvar anotação.');
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Remover este julgado/súmula da sua base local?')) return;
    try {
      await api.delete(`/jurisprudence/${itemId}`);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
    } catch {
      alert('Erro ao excluir item.');
    }
  };

  const handleRegisterStudy = (item) => {
    const areaNorm = item.area.toLowerCase();
    const matchedSubject =
      subjects.find((s) => s.name.toLowerCase() === areaNorm) ||
      subjects.find((s) => areaNorm.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(areaNorm.replace('direito ', ''))) ||
      subjects[0];

    const header = [item.court, item.referenceCode || item.kind, item.area].filter(Boolean).join(' • ');
    const topicsStr = item.topics?.length ? `Temas: ${item.topics.join(', ')}\n` : '';

    openActivityModal(null, {
      subjectId: matchedSubject?.id || '',
      studyType: 'JURISPRUDENCIA',
      notes: `[${header}] ${item.title}\n${topicsStr}${item.summary ? item.summary.slice(0, 260) : ''}`,
    });
  };

  const handleCreateCustom = async (e) => {
    e.preventDefault();
    if (!formTitle.trim() || savingNew) return;
    setSavingNew(true);
    try {
      const topics = formTopicsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      await api.post('/jurisprudence', {
        court: formCourt,
        kind: formKind,
        referenceCode: formRefCode.trim(),
        area: formArea,
        topics,
        title: formTitle.trim(),
        summary: formSummary.trim(),
        url: formUrl.trim(),
      });

      setShowAddModal(false);
      setFormRefCode('');
      setFormTopicsText('');
      setFormTitle('');
      setFormSummary('');
      setFormUrl('');
      await fetchJurisprudence();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar súmula/decisão.');
    } finally {
      setSavingNew(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700 flex items-center gap-2">
            <Gavel size={22} className="text-[#5252D4]" />
            Jurisprudência — STF e STJ
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Súmulas e decisões recentes separadas automaticamente por Área do Direito e conteúdos tratados, salvas em cache local para estudo offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Buscando STF e STJ...' : 'Sincronizar STF e STJ'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1"
          >
            <Plus size={13} />
            Adicionar Súmula/Decisão
          </button>
        </div>
      </div>

      {syncMessage && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
            syncMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="font-medium">{syncMessage.text}</span>
          <button type="button" onClick={() => setSyncMessage(null)} className="p-0.5">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Resumo Rápido (Tribunais e Tipos) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: 'Total na Base', value: facets.totals.all, onClick: () => { setCourtFilter(''); setKindFilter(''); }, active: !courtFilter && !kindFilter },
          { label: 'STF', value: facets.totals.stf, onClick: () => setCourtFilter((c) => (c === 'STF' ? '' : 'STF')), active: courtFilter === 'STF' },
          { label: 'STJ', value: facets.totals.stj, onClick: () => setCourtFilter((c) => (c === 'STJ' ? '' : 'STJ')), active: courtFilter === 'STJ' },
          { label: 'Súmulas', value: facets.totals.sumula, onClick: () => setKindFilter((k) => (k === 'SUMULA' ? '' : 'SUMULA')), active: kindFilter === 'SUMULA' },
          { label: 'Decisões', value: facets.totals.decisao, onClick: () => setKindFilter((k) => (k === 'DECISAO' ? '' : 'DECISAO')), active: kindFilter === 'DECISAO' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`p-3 rounded-xl border text-left transition-all ${
              card.active
                ? 'border-[#5252D4] bg-indigo-50/70 ring-1 ring-[#5252D4]'
                : 'border-gray-200 bg-slate-50/60 hover:bg-slate-50'
            }`}
          >
            <p className="text-[11px] font-semibold text-gray-500">{card.label}</p>
            <p className="text-xl font-bold text-gray-800 mt-0.5">{card.value}</p>
          </button>
        ))}
      </div>

      {/* Barra de Busca e Filtros Combinados */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-5 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nº da súmula, tema, artigo ou palavra-chave..."
            className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-xs bg-white"
          />
        </div>

        <select
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          className="md:col-span-3 border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white font-semibold text-gray-700"
        >
          <option value="">Todas as Áreas do Direito</option>
          {facets.areas.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name} ({a.count})
            </option>
          ))}
        </select>

        <select
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="md:col-span-2 border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-gray-700"
        >
          <option value="">Todos os Conteúdos</option>
          {facets.topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={readFilter}
          onChange={(e) => setReadFilter(e.target.value)}
          className="md:col-span-2 border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-gray-700"
        >
          <option value="">Todas (Lidas e Não lidas)</option>
          <option value="unread">Pendentes de leitura</option>
          <option value="read">Já estudadas</option>
        </select>
      </div>

      {/* Chips de Áreas do Direito */}
      {facets.areas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAreaFilter('')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              areaFilter === ''
                ? 'bg-slate-900 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Todas as áreas
          </button>
          {facets.areas.map((a) => (
            <button
              key={a.name}
              type="button"
              onClick={() => setAreaFilter((prev) => (prev === a.name ? '' : a.name))}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                areaFilter === a.name
                  ? 'bg-[#5252D4] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {a.name} <span className="opacity-75">({a.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Lista de Súmulas e Decisões */}
      {loading ? (
        <p className="text-center text-xs text-gray-400 py-12">Carregando jurisprudência...</p>
      ) : items.length === 0 ? (
        <div className="text-center py-12 space-y-2 border border-dashed border-gray-200 rounded-xl">
          <Scale size={30} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500">Nenhuma súmula ou decisão encontrada com estes filtros.</p>
          <button
            type="button"
            onClick={handleSync}
            className="text-xs font-semibold text-[#5252D4] hover:underline"
          >
            Clique em "Sincronizar STF e STJ" para buscar decisões atualizadas
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className={`border rounded-xl p-4 space-y-2.5 transition-colors ${
                item.isRead
                  ? 'bg-emerald-50/30 border-emerald-200'
                  : 'bg-white border-gray-200 hover:border-indigo-200'
              }`}
            >
              {/* Linha de Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                      item.court === 'STF'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {item.court}
                  </span>

                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                      item.kind === 'SUMULA'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-sky-50 text-sky-800 border-sky-200'
                    }`}
                  >
                    {item.kind === 'SUMULA' ? 'Súmula' : 'Decisão / Julgado'}
                  </span>

                  {item.referenceCode && (
                    <span className="text-[11px] font-bold text-gray-700 bg-gray-100 px-2.5 py-0.5 rounded-full">
                      {item.referenceCode}
                    </span>
                  )}

                  <span className="text-[11px] font-semibold text-[#5252D4] bg-indigo-50 px-2.5 py-0.5 rounded-full">
                    {item.area}
                  </span>
                </div>

                <span className="text-[11px] text-gray-400">{formatDateBR(item.publishedAt)}</span>
              </div>

              {/* Título e Resumo / Enunciado */}
              <h3 className="text-sm font-bold text-gray-800 leading-snug">{item.title}</h3>
              {item.summary && (
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
                  {item.summary}
                </p>
              )}

              {/* Conteúdos / Temas Tratados */}
              {item.topics?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-semibold text-gray-400 flex items-center gap-1">
                    <Tag size={10} />
                    Conteúdos tratados:
                  </span>
                  {item.topics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setTopicFilter((prev) => (prev === topic ? '' : topic))}
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full border transition-colors ${
                        topicFilter === topic
                          ? 'bg-[#5252D4] text-white border-[#5252D4]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              )}

              {/* Anotação pessoal */}
              {editingNoteId === item.id ? (
                <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3 space-y-2">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Escreva sua anotação ou pegadinha de prova sobre esta súmula/decisão..."
                    className="w-full border border-amber-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="text-xs text-gray-600 px-3 py-1"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveNote(item.id)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1"
                    >
                      <Save size={11} />
                      Salvar anotação
                    </button>
                  </div>
                </div>
              ) : (
                item.notes && (
                  <p className="text-xs italic text-amber-900 bg-amber-50/70 border border-amber-200/80 rounded-lg px-3 py-2">
                    <strong>Minha anotação:</strong> {item.notes}
                  </p>
                )
              )}

              {/* Ações */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleRead(item)}
                    className={`text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1.5 ${
                      item.isRead
                        ? 'bg-emerald-600 text-white'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                    }`}
                  >
                    {item.isRead ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                    {item.isRead ? 'Estudada' : 'Marcar como estudada'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRegisterStudy(item)}
                    className="bg-indigo-50 hover:bg-indigo-100 text-[#5252D4] text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1"
                  >
                    <BookOpen size={12} />
                    Registrar no histórico
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(item.id);
                      setNoteDraft(item.notes || '');
                    }}
                    className="text-xs text-gray-600 hover:text-gray-900 px-2.5 py-1 rounded-full hover:bg-gray-100 flex items-center gap-1"
                  >
                    <StickyNote size={12} />
                    {item.notes ? 'Editar anotação' : 'Anotar'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#5252D4] hover:underline inline-flex items-center gap-1"
                    >
                      Abrir fonte oficial
                      <ExternalLink size={12} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    className="text-gray-400 hover:text-[#CC2947] p-1"
                    title="Excluir da base local"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Adicionar Súmula / Decisão Manualmente */}
      {showAddModal && (
        <div className="modal-backdrop fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="modal-panel bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-800">
                Adicionar Súmula ou Decisão
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Tribunal</label>
                  <select
                    value={formCourt}
                    onChange={(e) => setFormCourt(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                  >
                    <option value="STF">STF</option>
                    <option value="STJ">STJ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Tipo</label>
                  <select
                    value={formKind}
                    onChange={(e) => setFormKind(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                  >
                    <option value="SUMULA">Súmula</option>
                    <option value="DECISAO">Decisão / Julgado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Referência (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex.: Súmula 650 STJ ou REsp 1990..."
                    value={formRefCode}
                    onChange={(e) => setFormRefCode(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Área do Direito
                  </label>
                  <select
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                  >
                    {LEGAL_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Título *</label>
                <input
                  type="text"
                  required
                  placeholder="Título objetivo da decisão ou súmula"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Conteúdos tratados (separados por vírgula)
                </label>
                <input
                  type="text"
                  placeholder="Ex.: Prisão Preventiva, Busca Domiciliar, Nulidades"
                  value={formTopicsText}
                  onChange={(e) => setFormTopicsText(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Enunciado / Resumo da Tese
                </label>
                <textarea
                  rows={4}
                  placeholder="Cole aqui o enunciado da súmula ou a tese fixada pelo tribunal..."
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Link oficial (opcional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="bg-white border border-gray-300 text-gray-700 text-xs font-medium px-4 py-1.5 rounded-full"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-5 py-1.5 rounded-full"
                >
                  {savingNew ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
