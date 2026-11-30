import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Clock,
  Timer,
  BookOpen,
  Flame,
  Target,
  CheckCircle2,
  CalendarDays,
  Scale,
  ArrowRight,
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
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default function Dashboard({ onNavigateTab }) {
  const { activities = [], openActivityModal } = useStudy();
  const [periodTab, setPeriodTab] = useState('semana'); // 'hoje' | 'semana' | 'mes'
  const [pendingReviews, setPendingReviews] = useState(0);

  useEffect(() => {
    api
      .get('/reviews')
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setPendingReviews(data.filter((r) => r.status === 'PENDENTE').length);
        }
      })
      .catch(() => {});
  }, []);

  // Métricas rápidas do topo (Hoje, Semana, Questões, Sequência)
  const kpis = useMemo(() => {
    const now = new Date();
    const todayKey = getLocalDateKey(now.toISOString());

    const startOfWeek = new Date(now);
    const wd = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - (wd === 0 ? 6 : wd - 1));
    startOfWeek.setHours(0, 0, 0, 0);

    let todaySec = 0;
    let weekSec = 0;
    let weekQuestions = 0;
    let weekCorrect = 0;
    const studiedDaysSet = new Set();

    activities.forEach((act) => {
      const dt = new Date(act.startedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = getLocalDateKey(act.startedAt);
      if ((act.durationSeconds || 0) > 0) studiedDaysSet.add(key);

      if (key === todayKey) todaySec += act.durationSeconds || 0;
      if (dt >= startOfWeek) {
        weekSec += act.durationSeconds || 0;
        weekQuestions += act.exercisesTotal || 0;
        weekCorrect += act.exercisesCorrect || 0;
      }
    });

    // Sequência atual (dias consecutivos estudados até hoje ou ontem)
    let streak = 0;
    const cursor = new Date(now);
    if (!studiedDaysSet.has(getLocalDateKey(cursor.toISOString()))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (studiedDaysSet.has(getLocalDateKey(cursor.toISOString()))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const accuracy = weekQuestions > 0 ? Math.round((weekCorrect / weekQuestions) * 100) : null;

    return { todaySec, weekSec, weekQuestions, weekCorrect, accuracy, streak };
  }, [activities]);

  // Últimos 7 dias (gráfico de barras)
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

  // Matérias mais estudadas (Hoje / Semana / Mês)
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

    const arr = Array.from(totals.values()).sort((a, b) => b.seconds - a.seconds);
    const maxSec = Math.max(1, arr[0]?.seconds || 1);
    return arr.slice(0, 12).map((item) => ({
      ...item,
      pct: Math.round((item.seconds / maxSec) * 100),
    }));
  }, [activities, periodTab]);

  // Atividades recentes
  const recentActivities = useMemo(() => {
    return [...activities]
      .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
      .slice(0, 16);
  }, [activities]);

  const todayDisplay = useMemo(() => formatLongDateBR(new Date()), []);

  return (
    <div className="space-y-5">
      {/* Faixa de Resumo Rápido (4 KPI Cards limpos) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="pro-card-hover bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#5252D4] flex items-center justify-center shrink-0">
            <Clock size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">Estudado Hoje</p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {formatDuration(kpis.todaySec)}
            </p>
          </div>
        </div>

        <div className="pro-card-hover bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CalendarDays size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">Esta Semana</p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {formatDuration(kpis.weekSec)}
            </p>
          </div>
        </div>

        <div className="pro-card-hover bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <Flame size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">Sequência Atual</p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {kpis.streak} {kpis.streak === 1 ? 'dia' : 'dias'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab?.(pendingReviews > 0 ? 'revisoes' : 'mundo-direito')}
          className="pro-card-hover text-left bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            {pendingReviews > 0 ? <Target size={18} /> : <Scale size={18} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-500">
              {pendingReviews > 0 ? 'Revisões Pendentes' : 'Acerto na Semana'}
            </p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {pendingReviews > 0
                ? `${pendingReviews} pendente(s)`
                : kpis.accuracy !== null
                ? `${kpis.accuracy}% (${kpis.weekCorrect}/${kpis.weekQuestions})`
                : 'Mundo Direito →'}
            </p>
          </div>
        </button>
      </div>

      {/* Grade Principal Equilibrada em 2 Colunas (4 + 8) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Coluna Esquerda: Últimos 7 dias + Matérias mais estudadas */}
        <div className="lg:col-span-4 space-y-5">
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">Últimos 7 dias</h3>
              <button
                type="button"
                onClick={() => onNavigateTab?.('acompanhamento')}
                className="text-[11px] font-semibold text-[#5252D4] hover:underline flex items-center gap-0.5"
              >
                Ver gráficos 3D <ArrowRight size={11} />
              </button>
            </div>

            <div className="h-40 flex items-end justify-between gap-2 pt-3 border-b border-gray-100 pb-2">
              {last7Days.map((day) => (
                <div
                  key={day.key}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                >
                  {day.seconds > 0 && (
                    <span className="text-[9px] font-bold text-[#5252D4] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      {formatDuration(day.seconds)}
                    </span>
                  )}
                  <div
                    className="w-full max-w-[30px] rounded-t-lg bg-gradient-to-t from-[#5252D4] to-indigo-400 transition-all shadow-sm"
                    style={{
                      height: `${Math.max(day.seconds > 0 ? 10 : 3, day.percent)}%`,
                      opacity: day.seconds > 0 ? 1 : 0.22,
                    }}
                    title={`${day.label} (${day.dayNum}): ${formatDuration(day.seconds)}`}
                  />
                  <span className="text-[10px] font-semibold text-gray-500">{day.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3.5">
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
              <ul className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {topSubjects.map((sub) => (
                  <li key={sub.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="text-gray-700 font-semibold truncate">{sub.name}</span>
                      </span>
                      <span className="text-gray-600 font-bold shrink-0">
                        {formatDuration(sub.seconds)}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full progress-bar-fill"
                        style={{ width: `${sub.pct}%`, backgroundColor: sub.color }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Coluna Direita (ampla): Atividades recentes */}
        <section className="lg:col-span-8 bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3.5">
            <div>
              <h3 className="text-base font-semibold text-gray-800">Atividades recentes</h3>
              <p className="text-xs text-gray-400 capitalize">{todayDisplay}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab?.('atividades')}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-1.5 rounded-full"
              >
                Abrir Calendário
              </button>
              <button
                type="button"
                onClick={() => openActivityModal()}
                className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-1.5 rounded-full flex items-center gap-1 shadow-sm"
              >
                <Plus size={13} />
                Nova Atividade
              </button>
            </div>
          </div>

          {recentActivities.length === 0 ? (
            <div className="text-center py-16 space-y-2.5">
              <BookOpen size={32} className="mx-auto text-gray-300" />
              <p className="text-sm text-gray-500">Nenhuma atividade registrada ainda.</p>
              <p className="text-xs text-gray-400">
                Use o cronômetro na barra inferior ou clique em <strong>+ Nova Atividade</strong>.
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
                    className="activity-card-anim py-3 px-2.5 -mx-2 rounded-xl cursor-pointer hover:bg-slate-50"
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

                      <div className="flex items-center gap-3 text-xs text-gray-500 shrink-0">
                        {act.exercisesTotal > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            <CheckCircle2 size={11} />
                            {act.exercisesCorrect}/{act.exercisesTotal}
                          </span>
                        )}
                        <span className="text-[11px] text-gray-400">
                          {formatShortDateBR(act.startedAt)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={12} className="text-gray-400" />
                          {formatTimeHHMM(act.startedAt)}
                        </span>
                        <span className="flex items-center gap-1 font-bold text-gray-700">
                          <Timer size={12} className="text-gray-400" />
                          {formatDuration(act.durationSeconds)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${typeMeta.badge}`}
                        >
                          <TypeIcon size={11} />
                          <span className="hidden sm:inline">{typeMeta.label}</span>
                        </span>
                      </div>
                    </div>

                    {act.notes && (
                      <p className="text-xs italic text-gray-500 mt-1.5 pl-5 line-clamp-2 leading-relaxed">
                        {act.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
