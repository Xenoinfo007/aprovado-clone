import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Clock,
  Timer,
  RefreshCw,
  ExternalLink,
  Settings,
  Newspaper,
  Trash2,
  X,
  BookOpen,
  Calendar,
  Sparkles,
  FileText,
} from 'lucide-react';
import { api } from '../services/api';
import { useStudy } from '../context/StudyContext';
import { formatDuration, formatTimeHHMM } from '../utils/formatters';
import { getStudyMethodMeta } from '../utils/studyConstants';

const SHORT_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function getLocalDateKey(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDateBR(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

function formatLongDateBR(dateObj) {
  return dateObj.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default function Dashboard() {
  const { subjects = [], activities = [], openActivityModal } = useStudy();

  const [periodTab, setPeriodTab] = useState('hoje');

  // Artigos Jurídicos (Dizer o Direito em destaque, Migalhas, STF, STJ, ConJur)
  const [articles, setArticles] = useState([]);
  const [dizerODireitoList, setDizerODireitoList] = useState([]);
  const [sources, setSources] = useState([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [loadingArticles, setLoadingArticles] = useState(true);
  const [refreshingArticles, setRefreshingArticles] = useState(false);
  const [showSourcesModal, setShowSourcesModal] = useState(false);

  // Modal de leitura integral no próprio app
  const [previewArticle, setPreviewArticle] = useState(null);
  const [loadingFullArticle, setLoadingFullArticle] = useState(false);

  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [addingSource, setAddingSource] = useState(false);

  const fetchArticles = useCallback(async (sourceId = '') => {
    try {
      const { data } = await api.get('/articles', {
        params: { sourceId: sourceId || undefined, limit: 40 },
      });
      setArticles(Array.isArray(data.articles) ? data.articles : []);
      setDizerODireitoList(Array.isArray(data.dizerODireito) ? data.dizerODireito : []);
      setSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      console.error('Erro ao buscar artigos:', err);
    } finally {
      setLoadingArticles(false);
    }
  }, []);

  useEffect(() => {
    fetchArticles(selectedSourceId);
  }, [fetchArticles, selectedSourceId]);

  const handleRefreshArticles = async () => {
    if (refreshingArticles) return;
    setRefreshingArticles(true);
    try {
      await api.post('/articles/refresh');
      await fetchArticles(selectedSourceId);
    } catch (err) {
      alert(err.response?.data?.error || 'Não foi possível atualizar os feeds agora.');
    } finally {
      setRefreshingArticles(false);
    }
  };

  const handleOpenArticleReader = async (art) => {
    setPreviewArticle(art);
    if (art.fullContent && art.fullContent.length >= 260) {
      return;
    }

    setLoadingFullArticle(true);
    try {
      const { data } = await api.get(`/articles/${art.id}/content`);
      setPreviewArticle(data);
      setArticles((prev) => prev.map((a) => (a.id === data.id ? data : a)));
      setDizerODireitoList((prev) => prev.map((a) => (a.id === data.id ? data : a)));
    } catch {
      // Mantém resumo
    } finally {
      setLoadingFullArticle(false);
    }
  };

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

  const handleLogArticleStudy = (art) => {
    const matchedSub =
      subjects.find((s) =>
        /jurisprud|direito|constitucional|penal|administrativo|atualidad/i.test(s.name)
      ) || subjects[0];
    setPreviewArticle(null);
    openActivityModal(null, {
      subjectId: matchedSub?.id || '',
      studyType: 'JURISPRUDENCIA',
      notes: `[${art.sourceName}] ${art.title}\n${(art.summary || '').slice(0, 260)}`,
    });
  };

  // Últimos 7 dias
  const last7Days = useMemo(() => {
    const now = new Date();
    const days = [];
    const totalsByKey = {};

    for (let i = 6; i >= 0; i -= 1) {
      const dt = new Date(now);
      dt.setDate(now.getDate() - i);
      const key = getLocalDateKey(dt.toISOString());
      totalsByKey[key] = 0;
      days.push({
        key,
        label: SHORT_DAYS[dt.getDay()],
        dayNum: String(dt.getDate()).padStart(2, '0'),
      });
    }

    activities.forEach((act) => {
      const key = getLocalDateKey(act.startedAt);
      if (totalsByKey[key] !== undefined) {
        totalsByKey[key] += act.durationSeconds || 0;
      }
    });

    const maxSec = Math.max(3600, ...Object.values(totalsByKey));
    return days.map((d) => {
      const seconds = totalsByKey[d.key] || 0;
      return {
        ...d,
        seconds,
        percent: Math.round((seconds / maxSec) * 100),
      };
    });
  }, [activities]);

  // Matérias mais estudadas
  const topSubjects = useMemo(() => {
    const now = new Date();
    const todayKey = getLocalDateKey(now.toISOString());

    const startOfWeek = new Date(now);
    const wd = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - (wd === 0 ? 6 : wd - 1));
    startOfWeek.setHours(0, 0, 0, 0);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const totals = new Map();
    activities.forEach((act) => {
      const dt = new Date(act.startedAt);
      if (Number.isNaN(dt.getTime())) return;

      if (periodTab === 'hoje' && getLocalDateKey(act.startedAt) !== todayKey) return;
      if (periodTab === 'semana' && dt < startOfWeek) return;
      if (periodTab === 'mes' && dt < startOfMonth) return;

      const cur = totals.get(act.subjectId) || {
        id: act.subjectId,
        name: act.subject?.name || 'Matéria',
        color: act.subject?.color || '#5252D4',
        seconds: 0,
      };
      cur.seconds += act.durationSeconds || 0;
      totals.set(act.subjectId, cur);
    });

    return Array.from(totals.values())
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 15);
  }, [activities, periodTab]);

  const recentActivities = useMemo(() => {
    return [...activities]
      .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
      .slice(0, 15);
  }, [activities]);

  const todayDisplay = useMemo(() => formatLongDateBR(new Date()), []);

  // Destaque prioritário para o Dizer o Direito quando está em "Todos" ou na própria aba Dizer o Direito
  const dizerFeatured = dizerODireitoList[0] || null;
  const displayedArticles = useMemo(() => {
    if (selectedSourceId) return articles.slice(0, 15);
    if (!dizerFeatured) return articles.slice(0, 12);
    return articles.filter((a) => a.id !== dizerFeatured.id).slice(0, 10);
  }, [articles, selectedSourceId, dizerFeatured]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Coluna Esquerda: Últimos 7 dias + Matérias mais estudadas */}
      <div className="lg:col-span-3 space-y-5">
        <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-semibold text-gray-700">Últimos 7 dias</h3>

          <div className="h-36 flex items-end justify-between gap-1.5 pt-3 border-b border-gray-100 pb-2">
            {last7Days.map((day) => (
              <div key={day.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className="w-full max-w-[26px] rounded-t-md bg-gradient-to-t from-[#5252D4] to-indigo-400 transition-all"
                  style={{
                    height: `${Math.max(day.seconds > 0 ? 8 : 2, day.percent)}%`,
                    opacity: day.seconds > 0 ? 1 : 0.25,
                  }}
                  title={`${day.label} (${day.dayNum}): ${formatDuration(day.seconds)}`}
                />
                <span className="text-[10px] font-medium text-gray-500">{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-semibold text-gray-700">Matérias mais estudadas</h3>

          <div className="grid grid-cols-3 gap-1 bg-gray-100 p-1 rounded-full">
            {[
              { id: 'hoje', label: 'Hoje' },
              { id: 'semana', label: 'Semana' },
              { id: 'mes', label: 'Mês' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPeriodTab(t.id)}
                className={`py-1 text-[11px] font-semibold rounded-full transition-colors ${
                  periodTab === t.id
                    ? 'bg-[#5252D4] text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {topSubjects.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-6">
              Nenhum estudo registrado neste período.
            </p>
          ) : (
            <ul className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {topSubjects.map((sub) => (
                <li key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="text-gray-700 font-medium truncate">{sub.name}</span>
                  </span>
                  <span className="text-gray-500 font-semibold shrink-0">
                    {formatDuration(sub.seconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Coluna Central: Atividades recentes */}
      <section className="lg:col-span-5 bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-base font-semibold text-gray-700">Atividades recentes</h3>
            <p className="text-[11px] text-gray-400">Hoje, {todayDisplay}</p>
          </div>
          <button
            type="button"
            onClick={() => openActivityModal()}
            className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1 shadow-sm"
          >
            <Plus size={13} />
            Nova
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <div className="text-center py-12 space-y-2">
            <BookOpen size={28} className="mx-auto text-gray-300" />
            <p className="text-xs text-gray-500">Nenhuma atividade registrada ainda.</p>
            <p className="text-[11px] text-gray-400">
              Use o cronômetro na barra inferior ou clique em <strong>+ Nova</strong>.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {recentActivities.map((act) => {
              const typeMeta = getStudyMethodMeta(act.studyType);
              const TypeIcon = typeMeta.icon;
              return (
                <div
                  key={act.id}
                  onClick={() => openActivityModal(act)}
                  className="py-3 px-2 -mx-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: act.subject?.color || '#5252D4' }}
                      />
                      <span className="text-xs font-bold text-gray-800 truncate">
                        {act.subject?.name || 'Matéria'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 text-[11px] text-gray-500 shrink-0">
                      <span className="text-[10px] text-gray-400">
                        {formatShortDateBR(act.startedAt)}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <Clock size={11} className="text-gray-400" />
                        {formatTimeHHMM(act.startedAt)}
                      </span>
                      <span className="flex items-center gap-0.5 font-semibold text-gray-700">
                        <Timer size={11} className="text-gray-400" />
                        {formatDuration(act.durationSeconds)}
                      </span>
                      <span title={typeMeta.label}>
                        <TypeIcon size={12} className="text-gray-500" />
                      </span>
                    </div>
                  </div>

                  {act.content?.title && (
                    <p className="text-[11px] text-gray-600 mt-0.5 truncate">{act.content.title}</p>
                  )}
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
      </section>

      {/* Coluna Direita: Artigos e Decisões Jurídicas (Atenção especial ao Dizer o Direito + Migalhas) */}
      <section className="lg:col-span-4 bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <Newspaper size={16} className="text-[#5252D4]" />
            <h3 className="text-base font-semibold text-gray-700">Artigos e Decisões</h3>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={refreshingArticles}
              onClick={handleRefreshArticles}
              className="p-1.5 rounded-full text-gray-500 hover:text-[#5252D4] hover:bg-indigo-50 disabled:opacity-50"
              title="Atualizar Dizer o Direito, Migalhas e portais agora"
            >
              <RefreshCw size={14} className={refreshingArticles ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              className="p-1.5 rounded-full text-gray-500 hover:text-[#5252D4] hover:bg-indigo-50"
              title="Gerenciar fontes RSS"
            >
              <Settings size={14} />
            </button>
          </div>
        </div>

        {/* Filtros por fonte (Dizer o Direito e Migalhas no topo) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedSourceId('')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
              selectedSourceId === ''
                ? 'bg-slate-900 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Todos
          </button>
          {sources
            .filter((s) => s.enabled)
            .map((src) => {
              const isDod = src.id === 'src-dizerodireito';
              const active = selectedSourceId === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSelectedSourceId(src.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors inline-flex items-center gap-1 ${
                    active
                      ? 'bg-[#5252D4] text-white'
                      : isDod
                      ? 'bg-indigo-50 text-[#5252D4] border border-indigo-200 hover:bg-indigo-100'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {isDod && <Sparkles size={10} />}
                  {src.name}
                  {src.count > 0 && <span className="opacity-70 text-[10px]">({src.count})</span>}
                </button>
              );
            })}
        </div>

        {loadingArticles ? (
          <p className="text-xs text-gray-400 text-center py-8">
            Carregando Dizer o Direito, Migalhas e decisões...
          </p>
        ) : !dizerFeatured && displayedArticles.length === 0 ? (
          <div className="text-center py-8 space-y-2 border border-dashed border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">
              Nenhum artigo em cache ainda. Clique abaixo para sincronizar.
            </p>
            <button
              type="button"
              onClick={handleRefreshArticles}
              className="bg-[#5252D4] text-white text-xs font-semibold px-4 py-1.5 rounded-full"
            >
              Atualizar agora
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Bloco Especial de Destaque: Dizer o Direito */}
            {dizerFeatured && (!selectedSourceId || selectedSourceId === 'src-dizerodireito') && (
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                  <span className="bg-gradient-to-r from-[#5252D4] to-[#7C3AED] text-white px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                    <Sparkles size={10} />
                    Dizer o Direito • Destaque
                  </span>
                  <span className="text-indigo-700/70 flex items-center gap-1">
                    <Calendar size={10} />
                    {formatShortDateBR(dizerFeatured.publishedAt)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenArticleReader(dizerFeatured)}
                  className="text-left text-sm font-bold text-indigo-950 hover:text-[#5252D4] leading-snug"
                >
                  {dizerFeatured.title}
                </button>

                {dizerFeatured.summary && (
                  <p className="text-xs text-slate-700 line-clamp-3 leading-relaxed">
                    {dizerFeatured.summary}
                  </p>
                )}

                {dizerFeatured.categories?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {dizerFeatured.categories.slice(0, 3).map((cat) => (
                      <span
                        key={cat}
                        className="text-[10px] font-semibold bg-white/80 text-indigo-700 border border-indigo-200/70 px-2 py-0.5 rounded-full"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenArticleReader(dizerFeatured)}
                    className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-[11px] font-semibold px-3.5 py-1 rounded-full inline-flex items-center gap-1 shadow-sm"
                  >
                    <FileText size={11} />
                    Ler completo no app
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSourceId('src-dizerodireito')}
                    className="text-[11px] font-semibold text-[#5252D4] hover:underline"
                  >
                    Ver todos ({dizerODireitoList.length})
                  </button>
                </div>
              </div>
            )}

            {/* Demais artigos (Migalhas, Dizer o Direito, STJ, STF, ConJur) */}
            <div className="divide-y divide-gray-100 max-h-[410px] overflow-y-auto pr-1">
              {displayedArticles.map((art) => (
                <div key={art.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span
                      className={`font-bold ${
                        art.sourceId === 'src-dizerodireito'
                          ? 'text-purple-700'
                          : art.sourceId === 'src-migalhas'
                          ? 'text-rose-700'
                          : 'text-[#5252D4]'
                      }`}
                    >
                      {art.sourceName}
                    </span>
                    <span className="text-gray-400">{formatShortDateBR(art.publishedAt)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenArticleReader(art)}
                    className="text-left block w-full text-xs font-semibold text-gray-700 hover:text-[#5252D4] leading-snug"
                  >
                    {art.title}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Modal de Leitura Integral do Artigo no próprio App */}
      {previewArticle && (
        <div className="modal-backdrop fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
          <div className="modal-panel bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="bg-indigo-100 text-[#5252D4] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  {previewArticle.sourceName}
                </span>
                <span className="text-xs text-gray-400">
                  {formatShortDateBR(previewArticle.publishedAt)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <h3 className="text-base font-bold text-gray-900 leading-snug">
                {previewArticle.title}
              </h3>

              {loadingFullArticle ? (
                <div className="py-10 text-center space-y-2">
                  <RefreshCw size={20} className="mx-auto animate-spin text-[#5252D4]" />
                  <p className="text-xs text-gray-500">Carregando texto completo...</p>
                </div>
              ) : (
                <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-line bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
                  {previewArticle.fullContent ||
                    previewArticle.summary ||
                    'Conteúdo resumido indisponível.'}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleLogArticleStudy(previewArticle)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-1.5 rounded-full"
              >
                + Registrar leitura no histórico
              </button>

              {previewArticle.url && (
                <a
                  href={previewArticle.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-gray-500 hover:text-[#5252D4] inline-flex items-center gap-1"
                >
                  Fonte original
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Gerenciamento de Fontes RSS */}
      {showSourcesModal && (
        <div className="modal-backdrop fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="modal-panel bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <div>
                <h3 className="text-base font-semibold text-gray-800">
                  Fontes de Artigos e Decisões
                </h3>
                <p className="text-xs text-gray-400">
                  Ative, desative ou adicione qualquer portal jurídico via link RSS.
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
                {sources.map((src) => (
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
                            ({src.count || 0} salvos)
                          </span>
                        </p>
                        <p className="text-[10px] text-gray-400 truncate">{src.url}</p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(src)}
                      className="text-gray-400 hover:text-[#CC2947] p-1"
                      title="Remover fonte"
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
                  placeholder="Nome do portal (ex.: JOTA, Informativo...)"
                  value={newSourceName}
                  onChange={(e) => setNewSourceName(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                />
                <input
                  type="url"
                  required
                  placeholder="URL do feed RSS (ex.: https://...)"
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
        </div>
      )}
    </div>
  );
}
