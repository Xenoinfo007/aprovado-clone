import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Gavel,
  RefreshCw,
  Search,
  CheckCircle2,
  Circle,
  Plus,
  BookOpen,
  Tag,
  Scale,
  Trash2,
  X,
  Bell,
  BellRing,
  DownloadCloud,
  Sparkles,
  FileText,
  CalendarClock,
  Check,
  ChevronDown,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import ArticleReaderModal from '../components/common/ArticleReaderModal';
import { ListSkeleton } from '../components/common/SkeletonLoaders';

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

const INITIAL_VISIBLE = 30;
const VISIBLE_STEP = 30;

function formatDateBR(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(
    2,
    '0'
  )}/${dt.getFullYear()}`;
}

function sendDesktopPautaAlert(title, body) {
  if (window.aprovadoNotify?.send) {
    window.aprovadoNotify.send(title, body).catch(() => {});
  } else if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  }
}

export default function Jurisprudence() {
  const { subjects = [], openActivityModal } = useStudy();

  const [items, setItems] = useState([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [upcomingAlerts, setUpcomingAlerts] = useState([]);
  const [facets, setFacets] = useState({
    areas: [],
    topics: [],
    totals: { all: 0, stf: 0, stj: 0, sumula: 0, decisao: 0, pauta: 0, dizerODireito: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingSumulas, setSyncingSumulas] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);

  const [activeView, setActiveView] = useState('todas');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  const [courtFilter, setCourtFilter] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [readFilter, setReadFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Leitor editorial (Portal)
  const [readerItem, setReaderItem] = useState(null);
  const [loadingReader, setLoadingReader] = useState(false);
  const [savingReaderNote, setSavingReaderNote] = useState(false);

  // Modal de cadastro manual (Portal)
  const [showAddModal, setShowAddModal] = useState(false);
  const [formCourt, setFormCourt] = useState('STJ');
  const [formKind, setFormKind] = useState('SUMULA');
  const [formRefCode, setFormRefCode] = useState('');
  const [formArea, setFormArea] = useState('Direito Penal');
  const [formTopicsText, setFormTopicsText] = useState('');
  const [formScheduledDate, setFormScheduledDate] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formFullContent, setFormFullContent] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const queryFilters = useMemo(() => {
    const params = {
      court: courtFilter || undefined,
      area: areaFilter || undefined,
      topic: topicFilter || undefined,
      readStatus: readFilter || undefined,
      q: searchQuery.trim() || undefined,
      limit: 500,
    };

    if (activeView === 'sumulas') params.kind = 'SUMULA';
    else if (activeView === 'decisoes') params.kind = 'DECISAO';
    else if (activeView === 'pauta') params.kind = 'PAUTA';
    else if (activeView === 'dizerodireito') params.source = 'Dizer o Direito';

    return params;
  }, [activeView, courtFilter, areaFilter, topicFilter, readFilter, searchQuery]);

  const fetchJurisprudence = useCallback(async () => {
    try {
      const { data } = await api.get('/jurisprudence', { params: queryFilters });
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotalMatched(Number(data.totalMatched ?? data.items?.length ?? 0));
      setUpcomingAlerts(Array.isArray(data.upcomingAlerts) ? data.upcomingAlerts : []);
      if (data.facets) setFacets(data.facets);
    } catch (err) {
      console.error('Erro ao carregar jurisprudência:', err);
    } finally {
      setLoading(false);
    }
  }, [queryFilters]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
    fetchJurisprudence();
  }, [fetchJurisprudence]);

  const handleSyncDecisions = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const { data } = await api.post('/jurisprudence/sync');
      await fetchJurisprudence();

      const msgParts = [];
      if (data.syncedDizerODireito > 0) {
        msgParts.push(`${data.syncedDizerODireito} decisões comentadas do Dizer o Direito (todas as áreas)`);
      }
      if (data.syncedDecisions > 0) {
        msgParts.push(`${data.syncedDecisions} decisões oficiais do STF/STJ`);
      }
      if (data.syncedPautas > 0) {
        msgParts.push(`${data.syncedPautas} julgamento(s) em pauta`);
      }

      setSyncMessage({
        type: 'success',
        text: `Base atualizada: ${msgParts.join(', ') || 'base já atualizada'}.`,
      });

      if (Array.isArray(data.newPautaTitles) && data.newPautaTitles.length > 0) {
        sendDesktopPautaAlert(
          'Novas decisões em pauta (STF/STJ)',
          `${data.newPautaTitles.length} novo(s) julgamento(s) na pauta: ${data.newPautaTitles[0]}`
        );
      }
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err.response?.data?.error || 'Não foi possível sincronizar agora.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncOfficialSumulas = async () => {
    if (syncingSumulas) return;
    setSyncingSumulas(true);
    setSyncMessage(null);
    try {
      const { data } = await api.post('/jurisprudence/sync-sumulas');
      await fetchJurisprudence();
      setSyncMessage({
        type: 'success',
        text:
          data.totalImported > 0
            ? `Súmulas sincronizadas! ${data.totalImported} súmulas atualizadas (total de ${data.totalSumulasInDb || facets.totals.sumula} súmulas disponíveis offline).`
            : `Base offline validada (${data.totalSumulasInDb || facets.totals.sumula} súmulas do STF e STJ disponíveis para leitura).`,
      });
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err.response?.data?.error || 'Erro ao sincronizar súmulas.',
      });
    } finally {
      setSyncingSumulas(false);
    }
  };

  const handleOpenReader = async (item) => {
    setReaderItem(item);

    if (item.kind === 'SUMULA' || (item.fullContent && item.fullContent.length >= 350)) {
      return;
    }

    setLoadingReader(true);
    try {
      const { data } = await api.get(`/jurisprudence/${item.id}/content`);
      setReaderItem(data);
      setItems((prev) => prev.map((it) => (it.id === data.id ? data : it)));
    } catch {
      // Mantém resumo já carregado
    } finally {
      setLoadingReader(false);
    }
  };

  const handleToggleRead = async (item) => {
    try {
      const { data } = await api.patch(`/jurisprudence/${item.id}`, { isRead: !item.isRead });
      setItems((prev) => prev.map((it) => (it.id === item.id ? data : it)));
      if (readerItem?.id === item.id) setReaderItem(data);
    } catch {
      alert('Erro ao atualizar status de leitura.');
    }
  };

  const handleToggleNotify = async (item) => {
    try {
      const nextVal = !item.notifyEnabled;
      const { data } = await api.patch(`/jurisprudence/${item.id}`, { notifyEnabled: nextVal });
      setItems((prev) => prev.map((it) => (it.id === item.id ? data : it)));
      if (readerItem?.id === item.id) setReaderItem(data);
      if (nextVal) {
        sendDesktopPautaAlert(
          `Alerta ativado (${item.court})`,
          `Você acompanha este julgamento: ${item.title}`
        );
      }
    } catch {
      alert('Erro ao alterar alerta.');
    }
  };

  const handleMarkPautaAsJudged = async (item) => {
    try {
      const { data } = await api.patch(`/jurisprudence/${item.id}`, {
        kind: 'DECISAO',
        notifyEnabled: false,
      });
      await fetchJurisprudence();
      if (readerItem?.id === item.id) setReaderItem(data);
    } catch {
      alert('Erro ao mover para decisões.');
    }
  };

  const handleSaveReaderNote = async (noteText) => {
    if (!readerItem || savingReaderNote) return;
    setSavingReaderNote(true);
    try {
      const { data } = await api.patch(`/jurisprudence/${readerItem.id}`, {
        notes: noteText,
      });
      setReaderItem(data);
      setItems((prev) => prev.map((it) => (it.id === data.id ? data : it)));
    } catch {
      alert('Erro ao salvar anotação.');
    } finally {
      setSavingReaderNote(false);
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Remover este registro da sua base local?')) return;
    try {
      await api.delete(`/jurisprudence/${itemId}`);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
      if (readerItem?.id === itemId) setReaderItem(null);
    } catch {
      alert('Erro ao excluir item.');
    }
  };

  const handleRegisterStudy = (item) => {
    const areaNorm = item.area.toLowerCase();
    const matchedSubject =
      subjects.find((s) => s.name.toLowerCase() === areaNorm) ||
      subjects.find(
        (s) =>
          areaNorm.includes(s.name.toLowerCase()) ||
          s.name.toLowerCase().includes(areaNorm.replace('direito ', ''))
      ) ||
      subjects[0];

    const header = [item.sourceName, item.court, item.referenceCode || item.kind, item.area]
      .filter(Boolean)
      .join(' • ');
    const topicsStr = item.topics?.length ? `Temas: ${item.topics.join(', ')}\n` : '';

    setReaderItem(null);
    openActivityModal(null, {
      subjectId: matchedSubject?.id || '',
      studyType: 'JURISPRUDENCIA',
      notes: `[${header}] ${item.title}\n${topicsStr}${item.summary ? item.summary.slice(0, 280) : ''}`,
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
        sourceName: 'Cadastro Manual',
        referenceCode: formRefCode.trim(),
        area: formArea,
        topics,
        scheduledDate: formKind === 'PAUTA' ? formScheduledDate.trim() : '',
        title: formTitle.trim(),
        summary: formFullContent.trim().slice(0, 420),
        fullContent: formFullContent.trim(),
      });

      setShowAddModal(false);
      setFormRefCode('');
      setFormTopicsText('');
      setFormScheduledDate('');
      setFormTitle('');
      setFormFullContent('');
      await fetchJurisprudence();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar registro.');
    } finally {
      setSavingNew(false);
    }
  };

  const visibleItems = items.slice(0, visibleCount);
  const remainingItems = Math.max(0, items.length - visibleCount);

  const readerBadges = useMemo(() => {
    if (!readerItem) return [];
    const list = [
      {
        label: readerItem.court,
        className:
          readerItem.court === 'STF'
            ? 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white'
            : 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white',
      },
      {
        label: readerItem.area,
        className:
          'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#5252D4] border border-indigo-200',
      },
    ];
    if (readerItem.referenceCode && readerItem.referenceCode !== 'Dizer o Direito') {
      list.push({ label: readerItem.referenceCode });
    }
    return list;
  }, [readerItem]);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-700 flex items-center gap-2">
            <Gavel size={22} className="text-[#5252D4]" />
            Jurisprudência, Súmulas e Pautas (STF / STJ)
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Decisões do STF e STJ em todas as áreas do Direito, súmulas oficiais e comentários do Dizer o Direito com leitura completa no app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncDecisions}
            className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Captando decisões...' : 'Atualizar Decisões (Todas as Áreas)'}
          </button>

          <button
            type="button"
            disabled={syncingSumulas}
            onClick={handleSyncOfficialSumulas}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
            title="Sincronizar súmulas oficiais e súmulas comentadas do STF e STJ"
          >
            <DownloadCloud size={14} className={syncingSumulas ? 'animate-bounce' : ''} />
            {syncingSumulas ? 'Baixando Súmulas...' : 'Sincronizar Súmulas (STF/STJ)'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1"
          >
            <Plus size={13} />
            Adicionar
          </button>
        </div>
      </div>

      {/* Banner de Decisões em Pauta (visual limpo em slate/branco, sem amarelo) */}
      {upcomingAlerts.length > 0 && activeView !== 'pauta' && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-800">
              <BellRing size={15} className="text-[#5252D4] shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wide">
                Decisões em Pauta para Julgamento ({facets.totals.pauta})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('pauta')}
              className="text-xs font-bold text-[#5252D4] hover:underline"
            >
              Ver todas as pautas →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {upcomingAlerts.slice(0, 2).map((pauta) => (
              <button
                key={pauta.id}
                type="button"
                onClick={() => handleOpenReader(pauta)}
                className="text-left bg-white hover:border-indigo-300 border border-slate-200 rounded-lg px-3.5 py-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-[#5252D4]">
                    {pauta.court} {pauta.referenceCode ? `• ${pauta.referenceCode}` : ''} • {pauta.area}
                  </span>
                  {pauta.scheduledDate && (
                    <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-full">
                      {pauta.scheduledDate}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-gray-800 line-clamp-1 mt-1">
                  {pauta.title}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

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

      {/* Abas Principais da Jurisprudência */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        {[
          { id: 'todas', label: 'Todas', count: facets.totals.all, icon: Scale, accent: 'bg-slate-900 text-white' },
          { id: 'sumulas', label: 'Súmulas Oficiais', count: facets.totals.sumula, icon: BookOpen, accent: 'bg-slate-800 text-white' },
          { id: 'decisoes', label: 'Decisões (Teor)', count: facets.totals.decisao, icon: FileText, accent: 'bg-sky-700 text-white' },
          { id: 'dizerodireito', label: 'Dizer o Direito', count: facets.totals.dizerODireito, icon: Sparkles, accent: 'bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white' },
          { id: 'pauta', label: 'Em Pauta (A Julgar)', count: facets.totals.pauta, icon: Bell, accent: 'bg-indigo-700 text-white' },
        ].map((tab) => {
          const TabIcon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
                active
                  ? `${tab.accent} shadow-sm`
                  : tab.id === 'dizerodireito'
                  ? 'bg-indigo-50 text-[#5252D4] border border-indigo-200 hover:bg-indigo-100'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <TabIcon size={13} />
              {tab.label}
              <span
                className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                  active ? 'bg-white/25 text-white' : 'bg-white text-gray-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}

        <div className="ml-auto flex items-center gap-1 bg-slate-100 p-1 rounded-full">
          {[
            { id: '', label: 'STF + STJ' },
            { id: 'STF', label: `STF (${facets.totals.stf})` },
            { id: 'STJ', label: `STJ (${facets.totals.stj})` },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCourtFilter(c.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                courtFilter === c.id
                  ? 'bg-white text-[#5252D4] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Barra de Busca e Filtros Combinados */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-5 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nº da súmula, informativo, tese ou palavra-chave..."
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
          <option value="">Lidas e Não lidas</option>
          <option value="unread">Pendentes</option>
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
            Todas as áreas ({totalMatched})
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

      {/* Lista de Súmulas, Decisões, Dizer o Direito e Pautas (sem fundo amarelo!) */}
      {loading ? (
        <ListSkeleton rows={5} />
      ) : visibleItems.length === 0 ? (
        <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
          <Scale size={30} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500">Nenhum registro encontrado com estes filtros.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleSyncDecisions}
              className="bg-[#5252D4] text-white text-xs font-semibold px-4 py-2 rounded-full"
            >
              Atualizar Decisões (Todas as Áreas)
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const isDizerODireito = item.sourceName === 'Dizer o Direito';
            const isPauta = item.kind === 'PAUTA';
            const isSumula = item.kind === 'SUMULA';

            return (
              <article
                key={item.id}
                className={`pro-card-hover border rounded-xl p-4 space-y-2.5 ${
                  item.isRead
                    ? 'bg-emerald-50/30 border-emerald-200'
                    : isDizerODireito
                    ? 'bg-white border-indigo-200/80 hover:border-[#5252D4]'
                    : 'bg-white border-gray-200 hover:border-slate-300'
                }`}
              >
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

                    {isDizerODireito && (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white inline-flex items-center gap-1">
                        <Sparkles size={10} />
                        Dizer o Direito
                      </span>
                    )}

                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        isSumula
                          ? 'bg-slate-100 text-slate-800 border-slate-300'
                          : isPauta
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : 'bg-sky-50 text-sky-800 border-sky-200'
                      }`}
                    >
                      {isSumula
                        ? 'Súmula Oficial'
                        : isPauta
                        ? 'Em Pauta (A Julgar)'
                        : 'Decisão / Julgado'}
                    </span>

                    {item.referenceCode && item.referenceCode !== 'Dizer o Direito' && (
                      <span className="text-[11px] font-bold text-gray-700 bg-gray-100 px-2.5 py-0.5 rounded-full">
                        {item.referenceCode}
                      </span>
                    )}

                    <span className="text-[11px] font-semibold text-[#5252D4] bg-indigo-50 px-2.5 py-0.5 rounded-full">
                      {item.area}
                    </span>

                    {isPauta && item.scheduledDate && (
                      <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <CalendarClock size={10} />
                        {item.scheduledDate}
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-gray-400">{formatDateBR(item.publishedAt)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenReader(item)}
                  className="text-left block w-full group"
                >
                  <h3 className="text-sm font-bold text-gray-800 group-hover:text-[#5252D4] leading-snug">
                    {item.title}
                  </h3>
                </button>

                {item.summary && (
                  <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line line-clamp-4">
                    {item.summary}
                  </p>
                )}

                {item.topics?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] font-semibold text-gray-400 flex items-center gap-1">
                      <Tag size={10} />
                      Conteúdos:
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

                {item.notes && (
                  <p className="text-xs italic text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <strong>Minha anotação:</strong> {item.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenReader(item)}
                      className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
                    >
                      <FileText size={12} />
                      {isSumula
                        ? 'Ler Súmula Completa'
                        : isDizerODireito
                        ? 'Ler Comentário Completo'
                        : isPauta
                        ? 'Ler Controvérsia da Pauta'
                        : 'Ler Teor Completo'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleRead(item)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1.5 ${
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
                      className="bg-indigo-50 hover:bg-indigo-100 text-[#5252D4] text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1"
                    >
                      <BookOpen size={12} />
                      Registrar no histórico
                    </button>

                    {isPauta && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleNotify(item)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1 ${
                            item.notifyEnabled
                              ? 'bg-[#5252D4] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          <Bell size={12} />
                          {item.notifyEnabled ? 'Notificação ativa' : 'Notificar-me'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkPautaAsJudged(item)}
                          className="text-xs font-medium text-gray-600 hover:text-emerald-700 px-2.5 py-1.5 rounded-full hover:bg-emerald-50 flex items-center gap-1"
                        >
                          <Check size={12} />
                          Já julgado
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    className="text-gray-400 hover:text-[#CC2947] p-1"
                    title="Remover da base local"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            );
          })}

          {remainingItems > 0 && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + VISIBLE_STEP)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-5 py-2 rounded-full flex items-center gap-1.5"
              >
                <ChevronDown size={14} />
                Carregar mais decisões ({remainingItems} restantes)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Leitor Editorial (Portal direto no document.body) */}
      <ArticleReaderModal
        isOpen={Boolean(readerItem)}
        onClose={() => setReaderItem(null)}
        title={readerItem?.title || ''}
        sourceName={readerItem?.sourceName || ''}
        subtitleBadges={readerBadges}
        publishedAt={readerItem?.publishedAt}
        topics={readerItem?.topics || []}
        content={readerItem?.fullContent || readerItem?.summary || ''}
        loading={loadingReader}
        loadingText="Extraindo o teor completo da decisão diretamente da fonte oficial..."
        url={readerItem?.url || ''}
        isRead={Boolean(readerItem?.isRead)}
        onToggleRead={readerItem ? () => handleToggleRead(readerItem) : undefined}
        onRegisterStudy={readerItem ? () => handleRegisterStudy(readerItem) : undefined}
        noteValue={readerItem?.notes || ''}
        onSaveNote={handleSaveReaderNote}
        savingNote={savingReaderNote}
      />

      {/* Modal Adicionar Súmula / Decisão / Pauta (via Portal) */}
      {showAddModal &&
        createPortal(
          <div
            className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowAddModal(false);
            }}
          >
            <div className="modal-panel reader-modal-shadow bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-slate-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
                <h3 className="text-base font-semibold text-gray-800">
                  Adicionar Súmula, Decisão ou Pauta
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
                      <option value="SUMULA">Súmula Oficial</option>
                      <option value="DECISAO">Decisão / Julgado</option>
                      <option value="PAUTA">Em Pauta (A Julgar)</option>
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

                {formKind === 'PAUTA' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Data prevista do julgamento
                    </label>
                    <input
                      type="text"
                      placeholder="Ex.: 04/12/2026 ou Próxima sessão plenária"
                      value={formScheduledDate}
                      onChange={(e) => setFormScheduledDate(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Título *</label>
                  <input
                    type="text"
                    required
                    placeholder="Título objetivo da súmula, decisão ou pauta"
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
                    Enunciado / Teor Completo da Decisão
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Cole aqui o enunciado da súmula ou o teor completo da decisão..."
                    value={formFullContent}
                    onChange={(e) => setFormFullContent(e.target.value)}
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
          </div>,
          document.body
        )}
    </div>
  );
}
