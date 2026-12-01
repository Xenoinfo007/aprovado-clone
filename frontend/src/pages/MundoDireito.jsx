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
  Award,
  Newspaper,
  Settings,
  Calendar,
  Flame,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import ArticleReaderModal from '../components/common/ArticleReaderModal';
import { ArticlesSkeleton, ListSkeleton } from '../components/common/SkeletonLoaders';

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
  'Estatuto da Criança e do Adolescente',
];

const INITIAL_VISIBLE = 36;
const VISIBLE_STEP = 36;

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

export default function MundoDireito() {
  const { subjects = [], openActivityModal } = useStudy();

  // Sub-abas principais do Mundo Direito:
  // 'sumulas-vinculantes' | 'precedentes' | 'decisoes' | 'dizerodireito' | 'pauta' | 'noticias'
  const [activeView, setActiveView] = useState('sumulas-vinculantes');

  // Estado da Base Jurídica (STF / STJ / Dizer o Direito)
  const [items, setItems] = useState([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [upcomingAlerts, setUpcomingAlerts] = useState([]);
  const [facets, setFacets] = useState({
    years: [],
    areas: [],
    topics: [],
    totals: {
      all: 0,
      stf: 0,
      stj: 0,
      tse: 0,
      sumulaVinculante: 0,
      sumula: 0,
      precedente: 0,
      decisao: 0,
      pauta: 0,
      dizerODireito: 0,
      altaRelevancia: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingSumulas, setSyncingSumulas] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  // Filtros
  const [courtFilter, setCourtFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [relevanceFilter, setRelevanceFilter] = useState(''); // '' | 'ALTA' | 'RELEVANTE'
  const [areaFilter, setAreaFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [readFilter, setReadFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Notícias Jurídicas (Migalhas, ConJur & RSS personalizados)
  const [articles, setArticles] = useState([]);
  const [articleSources, setArticleSources] = useState([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [refreshingArticles, setRefreshingArticles] = useState(false);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [addingSource, setAddingSource] = useState(false);

  // Leitor Editorial Unificado (funciona tanto para Precedentes/Súmulas quanto para Notícias)
  const [readerState, setReaderState] = useState(null); // { mode: 'juris'|'article', item }
  const [loadingReader, setLoadingReader] = useState(false);
  const [savingReaderNote, setSavingReaderNote] = useState(false);

  // Modal Cadastro Manual
  const [showAddModal, setShowAddModal] = useState(false);
  const [formCourt, setFormCourt] = useState('STF');
  const [formKind, setFormKind] = useState('SUMULA_VINCULANTE');
  const [formYear, setFormYear] = useState(String(new Date().getFullYear()));
  const [formRelevance, setFormRelevance] = useState('ALTA');
  const [formRefCode, setFormRefCode] = useState('');
  const [formArea, setFormArea] = useState('Direito Constitucional');
  const [formTopicsText, setFormTopicsText] = useState('');
  const [formScheduledDate, setFormScheduledDate] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formFullContent, setFormFullContent] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const queryFilters = useMemo(() => {
    const params = {
      court: courtFilter || undefined,
      year: yearFilter || undefined,
      relevance: relevanceFilter || undefined,
      area: areaFilter || undefined,
      topic: topicFilter || undefined,
      readStatus: readFilter || undefined,
      q: searchQuery.trim() || undefined,
      limit: 1200,
    };

    if (activeView === 'sumulas-vinculantes') params.kind = 'SUMULA_VINCULANTE';
    else if (activeView === 'sumulas') params.kind = 'SUMULA';
    else if (activeView === 'precedentes') params.kind = 'PRECEDENTE';
    else if (activeView === 'decisoes') params.kind = 'DECISAO';
    else if (activeView === 'pauta') params.kind = 'PAUTA';
    else if (activeView === 'dizerodireito') params.source = 'Dizer o Direito';

    return params;
  }, [activeView, courtFilter, yearFilter, relevanceFilter, areaFilter, topicFilter, readFilter, searchQuery]);

  const fetchJurisprudence = useCallback(async () => {
    if (activeView === 'noticias') return;
    setLoading(true);
    try {
      const { data } = await api.get('/jurisprudence', { params: queryFilters });
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotalMatched(Number(data.totalMatched ?? data.items?.length ?? 0));
      setUpcomingAlerts(Array.isArray(data.upcomingAlerts) ? data.upcomingAlerts : []);
      if (data.facets) setFacets(data.facets);
    } catch (err) {
      console.error('Erro ao carregar Mundo Direito:', err);
    } finally {
      setLoading(false);
    }
  }, [activeView, queryFilters]);

  const fetchArticles = useCallback(async (sourceId = '') => {
    setLoadingArticles(true);
    try {
      const { data } = await api.get('/articles', {
        params: { sourceId: sourceId || undefined, limit: 60 },
      });
      setArticles(Array.isArray(data.articles) ? data.articles : []);
      setArticleSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      console.error('Erro ao buscar notícias jurídicas:', err);
    } finally {
      setLoadingArticles(false);
    }
  }, []);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
    if (activeView === 'noticias') {
      fetchArticles(selectedSourceId);
    } else {
      fetchJurisprudence();
    }
  }, [activeView, fetchJurisprudence, fetchArticles, selectedSourceId]);

  const handleSyncAll = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const { data } = await api.post('/jurisprudence/sync');
      await fetchJurisprudence();

      const parts = [];
      if (data.syncedPrecedentes > 0) parts.push(`${data.syncedPrecedentes} precedentes/informativos`);
      if (data.syncedDecisions > 0) parts.push(`${data.syncedDecisions} decisões recentes`);
      if (data.syncedPautas > 0) parts.push(`${data.syncedPautas} em pauta`);
      if (data.removedJunk > 0) parts.push(`${data.removedJunk} itens irrelevantes removidos`);

      setSyncMessage({
        type: 'success',
        text: `Mundo Direito atualizado: ${parts.join(', ') || 'base já atualizada'}.`,
      });

      if (Array.isArray(data.newPautaTitles) && data.newPautaTitles.length > 0) {
        sendDesktopPautaAlert(
          'Novas decisões em pauta (STF/STJ)',
          `${data.newPautaTitles.length} julgamento(s) em pauta: ${data.newPautaTitles[0]}`
        );
      }
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err.response?.data?.error || 'Não foi possível atualizar agora.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSyncSumulas = async () => {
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
            ? `Súmulas oficiais sincronizadas! ${data.stfCount || 0} Súmulas Vinculantes (STF) e ${data.stjCount || 0} Súmulas (STJ) atualizadas.`
            : `Biblioteca offline verificada (${data.totalLibraryCount || 0} súmulas e precedentes disponíveis por ano).`,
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

  const handleRefreshArticles = async () => {
    if (refreshingArticles) return;
    setRefreshingArticles(true);
    try {
      await api.post('/articles/refresh');
      await fetchArticles(selectedSourceId);
    } catch (err) {
      alert(err.response?.data?.error || 'Não foi possível atualizar as notícias agora.');
    } finally {
      setRefreshingArticles(false);
    }
  };

  const handleOpenJurisReader = async (item) => {
    setReaderState({ mode: 'juris', item });
    if (item.kind === 'SUMULA_VINCULANTE' || (item.fullContent && item.fullContent.length >= 350)) {
      return;
    }

    setLoadingReader(true);
    try {
      const { data } = await api.get(`/jurisprudence/${item.id}/content`);
      setReaderState({ mode: 'juris', item: data });
      setItems((prev) => prev.map((it) => (it.id === data.id ? data : it)));
    } catch {
      // Mantém resumo salvo
    } finally {
      setLoadingReader(false);
    }
  };

  const handleOpenArticleReader = async (art) => {
    setReaderState({ mode: 'article', item: art });
    if (art.fullContent && art.fullContent.length >= 260) return;

    setLoadingReader(true);
    try {
      const { data } = await api.get(`/articles/${art.id}/content`);
      setReaderState({ mode: 'article', item: data });
      setArticles((prev) => prev.map((a) => (a.id === data.id ? data : a)));
    } catch {
      // Mantém resumo
    } finally {
      setLoadingReader(false);
    }
  };

  const handleToggleRead = async (item) => {
    try {
      const { data } = await api.patch(`/jurisprudence/${item.id}`, { isRead: !item.isRead });
      setItems((prev) => prev.map((it) => (it.id === item.id ? data : it)));
      if (readerState?.mode === 'juris' && readerState.item?.id === item.id) {
        setReaderState({ mode: 'juris', item: data });
      }
    } catch {
      alert('Erro ao atualizar status.');
    }
  };

  const handleToggleNotify = async (item) => {
    try {
      const nextVal = !item.notifyEnabled;
      const { data } = await api.patch(`/jurisprudence/${item.id}`, { notifyEnabled: nextVal });
      setItems((prev) => prev.map((it) => (it.id === item.id ? data : it)));
      if (nextVal) {
        sendDesktopPautaAlert(
          `Alerta ativado (${item.court})`,
          `Acompanhando pauta: ${item.title}`
        );
      }
    } catch {
      alert('Erro ao alterar alerta.');
    }
  };

  const handleMarkPautaAsJudged = async (item) => {
    try {
      await api.patch(`/jurisprudence/${item.id}`, {
        kind: 'DECISAO',
        notifyEnabled: false,
      });
      await fetchJurisprudence();
    } catch {
      alert('Erro ao mover para decisões.');
    }
  };

  const handleSaveReaderNote = async (noteText) => {
    if (readerState?.mode !== 'juris' || !readerState.item || savingReaderNote) return;
    setSavingReaderNote(true);
    try {
      const { data } = await api.patch(`/jurisprudence/${readerState.item.id}`, {
        notes: noteText,
      });
      setReaderState({ mode: 'juris', item: data });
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
      if (readerState?.item?.id === itemId) setReaderState(null);
    } catch {
      alert('Erro ao excluir item.');
    }
  };

  const handleRegisterStudy = (mode, item) => {
    const areaNorm = String(item.area || '').toLowerCase();
    const matchedSubject =
      subjects.find((s) => areaNorm && s.name.toLowerCase() === areaNorm) ||
      subjects.find(
        (s) =>
          areaNorm &&
          (areaNorm.includes(s.name.toLowerCase()) ||
            s.name.toLowerCase().includes(areaNorm.replace('direito ', '')))
      ) ||
      subjects[0];

    const header =
      mode === 'juris'
        ? [item.court, item.referenceCode || item.kind, item.publishedYear, item.area]
            .filter(Boolean)
            .join(' • ')
        : item.sourceName;

    setReaderState(null);
    openActivityModal(null, {
      subjectId: matchedSubject?.id || '',
      studyType: 'JURISPRUDENCIA',
      notes: `[${header}] ${item.title}\n${(item.summary || '').slice(0, 260)}`,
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
        court: formKind === 'SUMULA_VINCULANTE' ? 'STF' : formCourt,
        kind: formKind,
        relevance: formRelevance,
        publishedYear: Number(formYear) || new Date().getFullYear(),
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

  // Gerenciamento de fontes RSS (aba Notícias Jurídicas)
  const handleAddSource = async (e) => {
    e.preventDefault();
    if (!newSourceName.trim() || !newSourceUrl.trim() || addingSource) return;
    setAddingSource(true);
    try {
      await api.post('/articles/sources', {
        name: newSourceName.trim(),
        url: newSourceUrl.trim(),
      });
      setNewSourceName('');
      setNewSourceUrl('');
      await fetchArticles(selectedSourceId);
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao adicionar site RSS.');
    } finally {
      setAddingSource(false);
    }
  };

  const handleToggleSource = async (src) => {
    try {
      await api.patch(`/articles/sources/${src.id}`, { enabled: !src.enabled });
      await fetchArticles(selectedSourceId);
    } catch {
      alert('Erro ao alterar fonte.');
    }
  };

  const handleDeleteSource = async (src) => {
    if (!window.confirm(`Remover a fonte "${src.name}"?`)) return;
    try {
      await api.delete(`/articles/sources/${src.id}`);
      if (selectedSourceId === src.id) setSelectedSourceId('');
      await fetchArticles('');
    } catch {
      alert('Erro ao excluir fonte.');
    }
  };

  // Agrupamento visual por ANO de divulgação (2026, 2025, 2024, ...)
  const visibleItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const remainingItems = Math.max(0, items.length - visibleCount);

  const groupedByYear = useMemo(() => {
    const map = new Map();
    for (const item of visibleItems) {
      const yr = item.publishedYear || new Date(item.publishedAt).getFullYear() || 2026;
      if (!map.has(yr)) map.set(yr, []);
      map.get(yr).push(item);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [visibleItems]);

  const readerBadges = useMemo(() => {
    if (!readerState?.item) return [];
    const it = readerState.item;
    if (readerState.mode === 'article') return [];

    const badges = [
      {
        label: it.court,
        className:
          it.court === 'STF'
            ? 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white'
            : it.court === 'TSE'
            ? 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-purple-600 text-white'
            : 'text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white',
      },
      {
        label: String(it.publishedYear),
        className: 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-white',
      },
      {
        label: it.area,
        className:
          'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#5252D4] border border-indigo-200',
      },
    ];
    if (it.relevance === 'ALTA') {
      badges.push({
        label: 'Altamente Relevante',
        className:
          'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200',
      });
    }
    if (it.referenceCode && it.referenceCode !== 'Dizer o Direito') {
      badges.push({ label: it.referenceCode });
    }
    return badges;
  }, [readerState]);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
      {/* Cabeçalho Principal do Mundo Direito */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-light text-gray-800 flex items-center gap-2.5">
            <Scale size={22} className="text-[#5252D4]" />
            Mundo Direito
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Súmulas Vinculantes (STF), Precedentes Qualificados/Informativos e Decisões Recentes do STF e STJ organizados por ano e relevância para concursos jurídicos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeView === 'noticias' ? (
            <>
              <button
                type="button"
                disabled={refreshingArticles}
                onClick={handleRefreshArticles}
                className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
              >
                <RefreshCw size={13} className={refreshingArticles ? 'animate-spin' : ''} />
                {refreshingArticles ? 'Atualizando...' : 'Atualizar Portais'}
              </button>
              <button
                type="button"
                onClick={() => setShowSourcesModal(true)}
                className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1.5"
              >
                <Settings size={13} />
                Gerenciar Fontes RSS
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncAll}
                className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
              >
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                {syncing ? 'Sincronizando...' : 'Atualizar Precedentes e Decisões'}
              </button>

              <button
                type="button"
                disabled={syncingSumulas}
                onClick={handleSyncSumulas}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
              >
                <DownloadCloud size={14} className={syncingSumulas ? 'animate-bounce' : ''} />
                {syncingSumulas ? 'Sincronizando...' : 'Sincronizar Súmulas (STF/STJ)'}
              </button>

              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-1"
              >
                <Plus size={13} />
                Adicionar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-abas Estruturadas do Mundo Direito */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        {[
          {
            id: 'sumulas-vinculantes',
            label: 'Súmulas Vinculantes (STF)',
            count: facets.totals.sumulaVinculante,
            icon: Award,
            accent: 'bg-indigo-700 text-white',
          },
          {
            id: 'sumulas',
            label: 'Súmulas (STF / STJ / TSE)',
            count: facets.totals.sumula,
            icon: Scale,
            accent: 'bg-emerald-700 text-white',
          },
          {
            id: 'precedentes',
            label: 'Precedentes e Informativos',
            count: facets.totals.precedente,
            icon: BookOpen,
            accent: 'bg-slate-900 text-white',
          },
          {
            id: 'decisoes',
            label: 'Decisões Recentes',
            count: facets.totals.decisao,
            icon: Gavel,
            accent: 'bg-sky-700 text-white',
          },
          {
            id: 'dizerodireito',
            label: 'Dizer o Direito',
            count: facets.totals.dizerODireito,
            icon: Sparkles,
            accent: 'bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white',
          },
          {
            id: 'pauta',
            label: 'Em Pauta',
            count: facets.totals.pauta,
            icon: Bell,
            accent: 'bg-purple-700 text-white',
          },
          {
            id: 'noticias',
            label: 'Notícias (Migalhas / ConJur)',
            count: null,
            icon: Newspaper,
            accent: 'bg-rose-700 text-white',
          },
        ].map((tab) => {
          const TabIcon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveView(tab.id);
                setYearFilter('');
              }}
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
              {tab.count !== null && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                    active ? 'bg-white/25 text-white' : 'bg-white text-gray-700'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {syncMessage && (
        <div
          className={`slide-down-in flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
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

      {activeView === 'noticias' ? (
        /* ABA NOTÍCIAS JURÍDICAS (Migalhas, ConJur e RSS personalizados) */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSourceId('')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                selectedSourceId === ''
                  ? 'bg-slate-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Todos os Portais
            </button>
            {articleSources
              .filter((s) => s.enabled)
              .map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSelectedSourceId(src.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                    selectedSourceId === src.id
                      ? 'bg-[#5252D4] text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {src.name} {src.count > 0 && <span className="opacity-75">({src.count})</span>}
                </button>
              ))}
          </div>

          {loadingArticles ? (
            <ArticlesSkeleton />
          ) : articles.length === 0 ? (
            <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
              <Newspaper size={30} className="mx-auto text-gray-300" />
              <p className="text-sm text-gray-500">Nenhuma notícia jurídica carregada.</p>
              <button
                type="button"
                onClick={handleRefreshArticles}
                className="bg-[#5252D4] text-white text-xs font-semibold px-4 py-2 rounded-full"
              >
                Atualizar Portais Agora
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {articles.map((art) => (
                <article
                  key={art.id}
                  className="pro-card-hover bg-white border border-gray-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#5252D4] bg-indigo-50 px-2.5 py-0.5 rounded-full">
                        {art.sourceName}
                      </span>
                      <span className="text-gray-400">{formatDateBR(art.publishedAt)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenArticleReader(art)}
                      className="text-left block w-full group"
                    >
                      <h3 className="text-sm font-bold text-gray-800 group-hover:text-[#5252D4] leading-snug">
                        {art.title}
                      </h3>
                    </button>
                    {art.summary && (
                      <p className="text-xs text-gray-600 line-clamp-3 leading-relaxed">
                        {art.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => handleOpenArticleReader(art)}
                      className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5"
                    >
                      <FileText size={12} />
                      Ler completo no app
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegisterStudy('article', art)}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      + Registrar estudo
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ABAS JURÍDICAS PRINCIPAIS (ORGANIZADAS POR ANO + RELEVÂNCIA) */
        <div className="space-y-5">
          {/* Banner discreto de Pautas (sem amarelo) */}
          {upcomingAlerts.length > 0 && activeView !== 'pauta' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <BellRing size={15} className="text-[#5252D4] shrink-0" />
                <span>
                  <strong>{facets.totals.pauta} julgamento(s) em pauta</strong> no STF e STJ para acompanhar.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('pauta')}
                className="text-xs font-bold text-[#5252D4] hover:underline"
              >
                Abrir Pautas →
              </button>
            </div>
          )}

          {/* Barra de Busca Multi-Token + Filtros (Ano, Relevância, Tribunal, Área, Conteúdo) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-4 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar (ex.: súmula 59, tema 1068, busca domiciliar stj)..."
                className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-xs bg-white"
              />
            </div>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="md:col-span-2 border border-gray-300 rounded-lg px-2.5 py-2 text-xs bg-white font-bold text-gray-800"
            >
              <option value="">Todos os Anos</option>
              {facets.years.map((y) => (
                <option key={y.year} value={y.year}>
                  {y.year} ({y.count})
                </option>
              ))}
            </select>

            <select
              value={relevanceFilter}
              onChange={(e) => setRelevanceFilter(e.target.value)}
              className="md:col-span-2 border border-gray-300 rounded-lg px-2.5 py-2 text-xs bg-white font-semibold text-gray-700"
            >
              <option value="">Todas Relevâncias</option>
              <option value="ALTA">Altamente Relevante</option>
              <option value="RELEVANTE">Relevante</option>
            </select>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="md:col-span-2 border border-gray-300 rounded-lg px-2.5 py-2 text-xs bg-white font-semibold text-gray-700"
            >
              <option value="">Todas as Áreas</option>
              {facets.areas.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name} ({a.count})
                </option>
              ))}
            </select>

            <select
              value={courtFilter}
              onChange={(e) => setCourtFilter(e.target.value)}
              disabled={activeView === 'sumulas-vinculantes'}
              className="md:col-span-1 border border-gray-300 rounded-lg px-2 py-2 text-xs bg-white font-bold text-gray-700 disabled:opacity-50"
            >
              <option value="">Todos</option>
              <option value="STF">STF</option>
              <option value="STJ">STJ</option>
              <option value="TSE">TSE</option>
            </select>

            <select
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value)}
              className="md:col-span-1 border border-gray-300 rounded-lg px-2 py-2 text-xs bg-white text-gray-700"
            >
              <option value="">Status</option>
              <option value="unread">Pendentes</option>
              <option value="read">Lidas</option>
            </select>
          </div>

          {/* Filtro rápido por Ano em Pílulas + Filtro de Conteúdo */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-gray-500 flex items-center gap-1 mr-1">
                <Calendar size={12} />
                Ano:
              </span>
              <button
                type="button"
                onClick={() => setYearFilter('')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  yearFilter === ''
                    ? 'bg-slate-900 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                Todos ({totalMatched})
              </button>
              {facets.years.slice(0, 10).map((y) => (
                <button
                  key={y.year}
                  type="button"
                  onClick={() =>
                    setYearFilter((prev) => (String(prev) === String(y.year) ? '' : String(y.year)))
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    String(yearFilter) === String(y.year)
                      ? 'bg-[#5252D4] text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {y.year}
                </button>
              ))}
            </div>

            {facets.topics.length > 0 && (
              <select
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="border border-gray-200 rounded-full px-3 py-1 text-[11px] bg-slate-50 text-gray-700 max-w-[240px]"
              >
                <option value="">Filtrar por conteúdo tratado...</option>
                {facets.topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Lista Agrupada Visualmente por Ano de Divulgação */}
          {loading ? (
            <ListSkeleton rows={5} />
          ) : groupedByYear.length === 0 ? (
            <div className="text-center py-12 space-y-3 border border-dashed border-gray-200 rounded-xl">
              <Scale size={30} className="mx-auto text-gray-300" />
              <p className="text-sm text-gray-500">
                Nenhum precedente, súmula ou decisão encontrado para os filtros aplicados.
              </p>
              <button
                type="button"
                onClick={handleSyncAll}
                className="bg-[#5252D4] text-white text-xs font-semibold px-4 py-2 rounded-full"
              >
                Atualizar Precedentes e Decisões
              </button>
            </div>
          ) : (
            <div className="space-y-7">
              {groupedByYear.map(([year, yearItems]) => (
                <div key={year} className="space-y-3">
                  {/* Cabeçalho do Ano */}
                  <div className="flex items-center gap-3">
                    <span className="bg-slate-900 text-white text-sm font-extrabold px-4 py-1 rounded-full tracking-wide shadow-sm">
                      {year}
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-semibold text-slate-400">
                      {yearItems.length} {yearItems.length === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>

                  {/* Cards do Ano */}
                  <div className="space-y-3">
                    {yearItems.map((item) => {
                      const isDizerODireito = item.sourceName === 'Dizer o Direito';
                      const isPauta = item.kind === 'PAUTA';
                      const isSV = item.kind === 'SUMULA_VINCULANTE';
                      const isSumula = item.kind === 'SUMULA';
                      const isPrec = item.kind === 'PRECEDENTE';

                      return (
                        <article
                          key={item.id}
                          className={`pro-card-hover border rounded-xl p-4 space-y-2.5 ${
                            item.isRead
                              ? 'bg-emerald-50/30 border-emerald-200'
                              : isDizerODireito
                              ? 'bg-white border-indigo-200/80'
                              : 'bg-white border-gray-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                                  item.court === 'STF'
                                    ? 'bg-indigo-600 text-white'
                                    : item.court === 'TSE'
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-emerald-600 text-white'
                                }`}
                              >
                                {item.court}
                              </span>

                              {item.relevance === 'ALTA' ? (
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                  <Flame size={10} />
                                  Altamente Relevante
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                  Relevante
                                </span>
                              )}

                              {isDizerODireito && (
                                <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white inline-flex items-center gap-1">
                                  <Sparkles size={10} />
                                  Dizer o Direito
                                </span>
                              )}

                              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                {isSV
                                  ? 'Súmula Vinculante'
                                  : isSumula
                                  ? 'Súmula'
                                  : isPrec
                                  ? 'Precedente / Informativo'
                                  : isPauta
                                  ? 'Em Pauta'
                                  : 'Decisão Recente'}
                              </span>

                              {item.referenceCode && item.referenceCode !== 'Dizer o Direito' && (
                                <span className="text-[11px] font-bold text-gray-800 bg-gray-100 px-2.5 py-0.5 rounded-full">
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

                            <span className="text-[11px] text-gray-400">
                              {formatDateBR(item.publishedAt)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenJurisReader(item)}
                            className="text-left block w-full group"
                          >
                            <h3 className="text-sm font-bold text-gray-800 group-hover:text-[#5252D4] leading-snug">
                              {item.title}
                            </h3>
                          </button>

                          {item.summary && (
                            <p className="text-xs text-gray-600 leading-relaxed line-clamp-3">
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
                                  onClick={() =>
                                    setTopicFilter((prev) => (prev === topic ? '' : topic))
                                  }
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
                                onClick={() => handleOpenJurisReader(item)}
                                className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
                              >
                                <FileText size={12} />
                                {isSV || isSumula
                                  ? 'Ler Súmula Completa'
                                  : isDizerODireito
                                  ? 'Ler Comentário Completo'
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
                                onClick={() => handleRegisterStudy('juris', item)}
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
                  </div>
                </div>
              ))}

              {remainingItems > 0 && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + VISIBLE_STEP)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-5 py-2 rounded-full flex items-center gap-1.5"
                  >
                    <ChevronDown size={14} />
                    Carregar mais ({remainingItems} restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Leitor Editorial Unificado */}
      <ArticleReaderModal
        isOpen={Boolean(readerState?.item)}
        onClose={() => setReaderState(null)}
        title={readerState?.item?.title || ''}
        sourceName={readerState?.item?.sourceName || ''}
        subtitleBadges={readerBadges}
        publishedAt={readerState?.item?.publishedAt}
        topics={
          readerState?.mode === 'article'
            ? readerState?.item?.categories || []
            : readerState?.item?.topics || []
        }
        content={readerState?.item?.fullContent || readerState?.item?.summary || ''}
        loading={loadingReader}
        loadingText="Carregando teor completo formatado..."
        url={readerState?.item?.url || ''}
        isRead={readerState?.mode === 'juris' ? Boolean(readerState.item?.isRead) : undefined}
        onToggleRead={
          readerState?.mode === 'juris' && readerState.item
            ? () => handleToggleRead(readerState.item)
            : undefined
        }
        onRegisterStudy={
          readerState?.item
            ? () => handleRegisterStudy(readerState.mode, readerState.item)
            : undefined
        }
        noteValue={readerState?.mode === 'juris' ? readerState.item?.notes || '' : undefined}
        onSaveNote={readerState?.mode === 'juris' ? handleSaveReaderNote : undefined}
        savingNote={savingReaderNote}
      />

      {/* Modal Adicionar Súmula / Precedente / Decisão */}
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
                  Adicionar ao Mundo Direito
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateCustom} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Categoria</label>
                    <select
                      value={formKind}
                      onChange={(e) => setFormKind(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-2.5 py-2 text-xs bg-white"
                    >
                      <option value="SUMULA_VINCULANTE">Súmula Vinculante</option>
                      <option value="SUMULA">Súmula (STF/STJ/TSE)</option>
                      <option value="PRECEDENTE">Precedente / Info</option>
                      <option value="DECISAO">Decisão Recente</option>
                      <option value="PAUTA">Em Pauta</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Tribunal</label>
                    <select
                      value={formKind === 'SUMULA_VINCULANTE' ? 'STF' : formCourt}
                      disabled={formKind === 'SUMULA_VINCULANTE'}
                      onChange={(e) => setFormCourt(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-2.5 py-2 text-xs bg-white disabled:opacity-60"
                    >
                      <option value="STF">STF</option>
                      <option value="STJ">STJ</option>
                      <option value="TSE">TSE</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Ano</label>
                    <input
                      type="number"
                      min="1960"
                      max="2035"
                      value={formYear}
                      onChange={(e) => setFormYear(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Referência
                    </label>
                    <input
                      type="text"
                      placeholder="Ex.: Súmula Vinculante 62 ou Tema 1234"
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Relevância para Concursos
                    </label>
                    <select
                      value={formRelevance}
                      onChange={(e) => setFormRelevance(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                    >
                      <option value="ALTA">Altamente Relevante</option>
                      <option value="RELEVANTE">Relevante</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Conteúdos (vírgula)
                    </label>
                    <input
                      type="text"
                      placeholder="Ex.: Prisão Preventiva, Nulidades"
                      value={formTopicsText}
                      onChange={(e) => setFormTopicsText(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {formKind === 'PAUTA' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Data prevista do julgamento
                    </label>
                    <input
                      type="text"
                      placeholder="Ex.: 04/12/2026"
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
                    placeholder="Título objetivo da súmula, precedente ou decisão"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Enunciado / Teor Completo
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Cole aqui o enunciado oficial ou o teor completo da tese..."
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

      {/* Modal Gerenciar Fontes RSS (Migalhas / ConJur / Personalizados) */}
      {showSourcesModal &&
        createPortal(
          <div
            className="modal-backdrop fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowSourcesModal(false);
            }}
          >
            <div className="modal-panel reader-modal-shadow bg-white rounded-2xl w-full max-w-lg overflow-hidden border border-slate-200">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
                <div>
                  <h3 className="text-base font-semibold text-gray-800">Fontes de Notícias Jurídicas</h3>
                  <p className="text-xs text-gray-400">
                    Ative, desative ou adicione portais via link RSS.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSourcesModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="space-y-2">
                  {articleSources.map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center justify-between gap-2 p-2.5 bg-gray-50 border border-gray-200 rounded-lg"
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={src.enabled}
                          onChange={() => handleToggleSource(src)}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-800 truncate">
                            {src.name}{' '}
                            <span className="text-[10px] font-normal text-gray-400">
                              ({src.count || 0})
                            </span>
                          </p>
                          <p className="text-[10px] text-gray-400 truncate">{src.url}</p>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteSource(src)}
                        className="text-gray-400 hover:text-[#CC2947] p-1"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddSource}
                  className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-bold text-[#5252D4]">Adicionar outro site (RSS)</p>
                  <input
                    type="text"
                    required
                    placeholder="Nome do portal (ex.: JOTA, Migalhas...)"
                    value={newSourceName}
                    onChange={(e) => setNewSourceName(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                  />
                  <input
                    type="url"
                    required
                    placeholder="URL do feed RSS (https://...)"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                  />
                  <button
                    type="submit"
                    disabled={addingSource}
                    className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-60 text-white text-xs font-semibold px-4 py-1.5 rounded-full"
                  >
                    {addingSource ? 'Adicionando...' : '+ Adicionar Fonte'}
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
