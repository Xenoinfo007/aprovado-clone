import React, { useMemo, useState } from 'react';
import {
  Clock,
  Target,
  Flame,
  Award,
  BarChart3,
  PieChart,
  Layers,
  CheckCircle2,
  Calendar,
  TrendingUp,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatDuration } from '../utils/formatters';
import { getStudyMethodMeta } from '../utils/studyConstants';

const PERIOD_OPTIONS = [
  { id: '7d', label: '7 dias', days: 7 },
  { id: '30d', label: '30 dias', days: 30 },
  { id: '90d', label: '90 dias', days: 90 },
  { id: 'year', label: 'Este ano', days: 365 },
  { id: 'all', label: 'Todo período', days: null },
];

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Helpers de cor para faces 3D (topo mais claro, lateral direita mais escura)
function hexToRgb(hex) {
  const clean = String(hex || '#5252D4').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 82, g: 82, b: 212 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function shadeColor(hex, factor) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  if (factor >= 0) {
    return `rgb(${clamp(r + (255 - r) * factor)}, ${clamp(g + (255 - g) * factor)}, ${clamp(
      b + (255 - b) * factor
    )})`;
  }
  const f = 1 + factor;
  return `rgb(${clamp(r * f)}, ${clamp(g * f)}, ${clamp(b * f)})`;
}

function getLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// =====================================================================
// GRÁFICO 1: COLUNAS 3D ISOMÉTRICAS (Evolução de Horas Estudadas)
// =====================================================================
function IsometricBarChart3D({ data }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 640;
  const height = 270;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 30;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxSec = Math.max(3600, ...data.map((d) => d.seconds));
  const maxHours = Math.max(1, Math.ceil(maxSec / 3600));
  const stepCount = 4;

  const barCount = Math.max(1, data.length);
  const slotW = plotW / barCount;
  const barW = Math.min(34, Math.max(12, slotW * 0.54));
  const dx = Math.min(10, barW * 0.32); // profundidade 3D X
  const dy = Math.min(7, dx * 0.68); // profundidade 3D Y

  const activeItem = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative">
      {activeItem && (
        <div className="absolute top-0 right-2 z-10 bg-slate-900 text-white text-[11px] px-3 py-1.5 rounded-xl shadow-lg flex items-center gap-2 pointer-events-none">
          <span className="font-bold text-indigo-300">{activeItem.fullLabel}</span>
          <span>•</span>
          <span className="font-extrabold">{formatDuration(activeItem.seconds)}</span>
          <span className="text-slate-400">({activeItem.sessions}x)</span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none overflow-visible"
      >
        <defs>
          <linearGradient id="bar3dFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#4338ca" />
          </linearGradient>
          <linearGradient id="bar3dFrontHover" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
          <linearGradient id="floor3d" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#eef2ff" />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>

        {/* Piso 3D inclinado sutil */}
        <polygon
          points={`${padLeft},${padTop + plotH} ${padLeft + dx},${padTop + plotH - dy} ${
            width - padRight + dx
          },${padTop + plotH - dy} ${width - padRight},${padTop + plotH}`}
          fill="url(#floor3d)"
          stroke="#e2e8f0"
          strokeWidth="1"
        />

        {/* Linhas de grade horizontais com eixo Y */}
        {Array.from({ length: stepCount + 1 }).map((_, idx) => {
          const frac = idx / stepCount;
          const y = padTop + plotH * (1 - frac);
          const labelHrs = (maxHours * frac).toFixed(maxHours <= 3 ? 1 : 0);
          return (
            <g key={idx}>
              <line
                x1={padLeft + dx}
                y1={y - dy}
                x2={width - padRight + dx}
                y2={y - dy}
                stroke="#e2e8f0"
                strokeDasharray={idx === 0 ? undefined : '4 4'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-semibold"
              >
                {labelHrs}h
              </text>
            </g>
          );
        })}

        {/* Colunas 3D Extrudadas */}
        {data.map((d, idx) => {
          const ratio = Math.min(1, d.seconds / (maxHours * 3600));
          const h = d.seconds > 0 ? Math.max(8, ratio * plotH) : 3;
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const y = padTop + plotH - h;
          const isHover = hoveredIdx === idx;
          const topColor = isHover ? '#6ee7b7' : '#a5b4fc';
          const sideColor = isHover ? '#065f46' : '#312e81';

          return (
            <g
              key={d.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
              style={{
                transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                transform: isHover ? 'translateY(-3px)' : 'none',
              }}
            >
              {/* Sombra projetada no piso */}
              {d.seconds > 0 && (
                <ellipse
                  cx={x + barW / 2 + dx * 0.6}
                  cy={padTop + plotH + 2}
                  rx={barW * 0.55}
                  ry={3}
                  fill="rgba(15, 23, 42, 0.1)"
                />
              )}

              {/* Face Frontal */}
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={1.5}
                fill={
                  d.seconds === 0
                    ? '#e2e8f0'
                    : isHover
                    ? 'url(#bar3dFrontHover)'
                    : 'url(#bar3dFront)'
                }
              />

              {/* Face Superior 3D (Paralelogramo) */}
              <polygon
                points={`${x},${y} ${x + dx},${y - dy} ${x + barW + dx},${y - dy} ${x + barW},${y}`}
                fill={d.seconds === 0 ? '#f1f5f9' : topColor}
              />

              {/* Face Lateral Direita 3D */}
              <polygon
                points={`${x + barW},${y} ${x + barW + dx},${y - dy} ${x + barW + dx},${
                  y + h - dy
                } ${x + barW},${y + h}`}
                fill={d.seconds === 0 ? '#cbd5e1' : sideColor}
              />

              {/* Valor acima da coluna quando relevante */}
              {d.seconds > 0 && (barCount <= 12 || isHover) && (
                <text
                  x={x + barW / 2 + dx / 2}
                  y={y - dy - 6}
                  textAnchor="middle"
                  className={`text-[9px] font-bold ${
                    isHover ? 'fill-emerald-700' : 'fill-slate-500'
                  }`}
                >
                  {(d.seconds / 3600).toFixed(1)}h
                </text>
              )}

              {/* Rótulo do eixo X */}
              <text
                x={x + barW / 2}
                y={padTop + plotH + 18}
                textAnchor="middle"
                className={`text-[10px] font-semibold ${
                  isHover ? 'fill-[#5252D4]' : 'fill-slate-500'
                }`}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// =====================================================================
// GRÁFICO 2: ROSCA 3D EXTRUDADA (Distribuição de Tempo por Matéria)
// =====================================================================
function DonutChart3D({ items, totalSeconds, hoveredId, onHover }) {
  const cx = 145;
  const cy = 104;
  const rx = 104;
  const ry = 64; // elipse inclinada para perspectiva 3D
  const irx = 56;
  const iry = 34;
  const depth = 22; // espessura 3D extrudada

  const slices = useMemo(() => {
    if (!items.length || totalSeconds <= 0) return [];
    let angle = -Math.PI / 2;
    return items.map((item) => {
      const share = item.seconds / totalSeconds;
      const sweep = Math.max(0.015, share * Math.PI * 2);
      const start = angle;
      const end = angle + sweep;
      angle = end;
      return { ...item, start, end, share };
    });
  }, [items, totalSeconds]);

  const makeTopRingPath = (s, e) => {
    const large = e - s > Math.PI ? 1 : 0;
    const x1 = cx + rx * Math.cos(s);
    const y1 = cy + ry * Math.sin(s);
    const x2 = cx + rx * Math.cos(e);
    const y2 = cy + ry * Math.sin(e);
    const ix1 = cx + irx * Math.cos(e);
    const iy1 = cy + iry * Math.sin(e);
    const ix2 = cx + irx * Math.cos(s);
    const iy2 = cy + iry * Math.sin(s);

    return `M ${x1} ${y1} A ${rx} ${ry} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${irx} ${iry} 0 ${large} 0 ${ix2} ${iy2} Z`;
  };

  // Parede externa 3D para a porção frontal visível (ângulos entre 0 e PI)
  const makeOuterWallPaths = (s, e) => {
    const paths = [];
    // Normaliza intervalos que cruzam [0, PI]
    const intervals = [
      [Math.max(s, 0), Math.min(e, Math.PI)],
      [Math.max(s, Math.PI * 2), Math.min(e, Math.PI * 3)],
    ];
    for (const [a, b] of intervals) {
      if (b - a <= 0.005) continue;
      const large = b - a > Math.PI ? 1 : 0;
      const x1 = cx + rx * Math.cos(a);
      const y1 = cy + ry * Math.sin(a);
      const x2 = cx + rx * Math.cos(b);
      const y2 = cy + ry * Math.sin(b);
      paths.push(
        `M ${x1} ${y1} A ${rx} ${ry} 0 ${large} 1 ${x2} ${y2} L ${x2} ${
          y2 + depth
        } A ${rx} ${ry} 0 ${large} 0 ${x1} ${y1 + depth} Z`
      );
    }
    return paths;
  };

  // Parede interna 3D visível no buraco superior (ângulos entre PI e 2*PI / -PI e 0)
  const makeInnerWallPaths = (s, e) => {
    const paths = [];
    const intervals = [
      [Math.max(s, -Math.PI), Math.min(e, 0)],
      [Math.max(s, Math.PI), Math.min(e, Math.PI * 2)],
    ];
    for (const [a, b] of intervals) {
      if (b - a <= 0.005) continue;
      const large = b - a > Math.PI ? 1 : 0;
      const x1 = cx + irx * Math.cos(a);
      const y1 = cy + iry * Math.sin(a);
      const x2 = cx + irx * Math.cos(b);
      const y2 = cy + iry * Math.sin(b);
      paths.push(
        `M ${x1} ${y1} A ${irx} ${iry} 0 ${large} 1 ${x2} ${y2} L ${x2} ${
          y2 + depth
        } A ${irx} ${iry} 0 ${large} 0 ${x1} ${y1 + depth} Z`
      );
    }
    return paths;
  };

  const activeSlice = slices.find((s) => s.id === hoveredId) || null;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 290 218" className="w-full max-w-[290px] h-auto select-none overflow-visible">
        {/* Sombra difusa abaixo da rosca 3D */}
        <ellipse cx={cx} cy={cy + depth + 16} rx={rx * 0.94} ry={ry * 0.72} fill="rgba(15, 23, 42, 0.1)" />

        {/* Paredes internas 3D (fundo do furo central) */}
        {slices.map((sl) =>
          makeInnerWallPaths(sl.start, sl.end).map((dPath, i) => (
            <path
              key={`in-${sl.id}-${i}`}
              d={dPath}
              fill={shadeColor(sl.color, -0.35)}
              opacity={hoveredId && hoveredId !== sl.id ? 0.45 : 1}
            />
          ))
        )}

        {/* Paredes externas 3D (borda frontal extrudada) */}
        {slices.map((sl) => {
          const isHover = hoveredId === sl.id;
          return makeOuterWallPaths(sl.start, sl.end).map((dPath, i) => (
            <path
              key={`out-${sl.id}-${i}`}
              d={dPath}
              fill={shadeColor(sl.color, -0.28)}
              opacity={hoveredId && !isHover ? 0.45 : 1}
              style={{
                transition: 'transform 180ms ease, opacity 160ms ease',
                transform: isHover ? 'translateY(-4px)' : 'none',
              }}
            />
          ));
        })}

        {/* Faces Superiores (brilhantes) */}
        {slices.map((sl) => {
          const isHover = hoveredId === sl.id;
          return (
            <path
              key={`top-${sl.id}`}
              d={makeTopRingPath(sl.start, sl.end)}
              fill={isHover ? shadeColor(sl.color, 0.12) : sl.color}
              stroke="#ffffff"
              strokeWidth="1.2"
              opacity={hoveredId && !isHover ? 0.5 : 1}
              className="cursor-pointer"
              onMouseEnter={() => onHover(sl.id)}
              onMouseLeave={() => onHover(null)}
              style={{
                transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease',
                transform: isHover ? 'translateY(-4px)' : 'none',
              }}
            />
          );
        })}

        {/* Rótulo central */}
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          className="fill-slate-800 text-[13px] font-extrabold"
        >
          {activeSlice ? `${Math.round(activeSlice.share * 100)}%` : formatDuration(totalSeconds)}
        </text>
        <text
          x={cx}
          y={cy + 13}
          textAnchor="middle"
          className="fill-slate-400 text-[9px] font-semibold"
        >
          {activeSlice
            ? activeSlice.name.slice(0, 16)
            : `${items.length} ${items.length === 1 ? 'matéria' : 'matérias'}`}
        </text>
      </svg>
    </div>
  );
}

// =====================================================================
// BARRA 3D PRISMÁTICA HORIZONTAL (Reutilizável para Métodos e Questões)
// =====================================================================
function PrismBar3D({ percent, color = '#5252D4' }) {
  const safePct = Math.max(2, Math.min(100, Math.round(percent)));
  const topShade = shadeColor(color, 0.35);
  const bottomShade = shadeColor(color, -0.2);

  return (
    <div className="relative h-3.5 w-full rounded-full bg-slate-100 shadow-inner overflow-hidden p-[1px]">
      <div
        className="h-full rounded-full progress-bar-fill relative"
        style={{
          width: `${safePct}%`,
          background: `linear-gradient(180deg, ${topShade} 0%, ${color} 45%, ${bottomShade} 100%)`,
          boxShadow: `0 2px 6px -1px ${shadeColor(color, -0.1)}`,
        }}
      >
        <div className="absolute inset-x-1 top-[1px] h-[3px] rounded-full bg-white/35" />
      </div>
    </div>
  );
}

export default function Analytics() {
  const { subjects = [], activities = [] } = useStudy();

  const [periodId, setPeriodId] = useState('30d');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [hoveredDonutId, setHoveredDonutId] = useState(null);

  // Filtra atividades pelo período e matéria selecionados
  const filteredActivities = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.id === periodId);
    const now = new Date();
    let cutoff = null;

    if (opt?.id === 'year') {
      cutoff = new Date(now.getFullYear(), 0, 1);
    } else if (opt?.days) {
      cutoff = new Date(now);
      cutoff.setDate(now.getDate() - (opt.days - 1));
      cutoff.setHours(0, 0, 0, 0);
    }

    return activities.filter((act) => {
      if (subjectFilter && act.subjectId !== subjectFilter) return false;
      if (cutoff) {
        const dt = new Date(act.startedAt);
        if (Number.isNaN(dt.getTime()) || dt < cutoff) return false;
      }
      return true;
    });
  }, [activities, periodId, subjectFilter]);

  // KPIs principais
  const metrics = useMemo(() => {
    let totalSeconds = 0;
    let totalQuestions = 0;
    let totalCorrect = 0;
    const activeDayKeys = new Set();

    filteredActivities.forEach((act) => {
      totalSeconds += act.durationSeconds || 0;
      totalQuestions += act.exercisesTotal || 0;
      totalCorrect += act.exercisesCorrect || 0;
      const dt = new Date(act.startedAt);
      if (!Number.isNaN(dt.getTime())) activeDayKeys.add(getLocalDateKey(dt));
    });

    const activeDays = activeDayKeys.size;
    const avgPerActiveDay = activeDays > 0 ? Math.round(totalSeconds / activeDays) : 0;
    const accuracy = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : null;

    return {
      totalSeconds,
      sessions: filteredActivities.length,
      activeDays,
      avgPerActiveDay,
      totalQuestions,
      totalCorrect,
      accuracy,
    };
  }, [filteredActivities]);

  // Série Temporal para o Gráfico de Colunas 3D Isométricas
  const evolutionSeries = useMemo(() => {
    const now = new Date();

    // Para 7d ou 30d (últimos 14 dias visíveis ou 7 dias): agrupamento diário
    if (periodId === '7d' || periodId === '30d') {
      const span = periodId === '7d' ? 7 : 14;
      const buckets = [];
      const map = {};

      for (let i = span - 1; i >= 0; i -= 1) {
        const dt = new Date(now);
        dt.setDate(now.getDate() - i);
        const key = getLocalDateKey(dt);
        const entry = {
          key,
          label:
            span <= 7
              ? WEEKDAYS_PT[dt.getDay()]
              : `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
          fullLabel: `${String(dt.getDate()).padStart(2, '0')}/${String(
            dt.getMonth() + 1
          ).padStart(2, '0')}/${dt.getFullYear()}`,
          seconds: 0,
          sessions: 0,
        };
        buckets.push(entry);
        map[key] = entry;
      }

      filteredActivities.forEach((act) => {
        const dt = new Date(act.startedAt);
        if (Number.isNaN(dt.getTime())) return;
        const key = getLocalDateKey(dt);
        if (map[key]) {
          map[key].seconds += act.durationSeconds || 0;
          map[key].sessions += 1;
        }
      });

      return buckets;
    }

    // Para 90d, Este Ano e Todo Período: agrupamento mensal (últimos 12 meses com dados)
    const monthsMap = new Map();
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    filteredActivities.forEach((act) => {
      const dt = new Date(act.startedAt);
      if (Number.isNaN(dt.getTime())) return;
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      if (!monthsMap.has(key)) {
        monthsMap.set(key, {
          key,
          label: `${monthNames[m]}/${String(y).slice(2)}`,
          fullLabel: `${monthNames[m]} de ${y}`,
          seconds: 0,
          sessions: 0,
        });
      }
      const entry = monthsMap.get(key);
      entry.seconds += act.durationSeconds || 0;
      entry.sessions += 1;
    });

    const sorted = Array.from(monthsMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    return sorted.slice(-12);
  }, [filteredActivities, periodId]);

  // Distribuição por Matéria (para Rosca 3D + Legenda)
  const subjectBreakdown = useMemo(() => {
    const map = new Map();
    filteredActivities.forEach((act) => {
      const id = act.subjectId || 'other';
      const cur = map.get(id) || {
        id,
        name: act.subject?.name || 'Matéria',
        color: act.subject?.color || '#5252D4',
        seconds: 0,
        sessions: 0,
        questions: 0,
        correct: 0,
      };
      cur.seconds += act.durationSeconds || 0;
      cur.sessions += 1;
      cur.questions += act.exercisesTotal || 0;
      cur.correct += act.exercisesCorrect || 0;
      map.set(id, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.seconds - a.seconds);
  }, [filteredActivities]);

  // Distribuição por Métodos de Estudo (Barras 3D Prismáticas)
  const methodBreakdown = useMemo(() => {
    const map = new Map();
    filteredActivities.forEach((act) => {
      const code = act.studyType || 'VIDEO';
      const meta = getStudyMethodMeta(code);
      const cur = map.get(code) || {
        code,
        label: meta.label,
        icon: meta.icon,
        seconds: 0,
        sessions: 0,
      };
      cur.seconds += act.durationSeconds || 0;
      cur.sessions += 1;
      map.set(code, cur);
    });
    const list = Array.from(map.values()).sort((a, b) => b.seconds - a.seconds);
    const maxSec = Math.max(1, list[0]?.seconds || 1);
    const methodPalette = [
      '#5252D4',
      '#0EA5E9',
      '#10B981',
      '#8B5CF6',
      '#EC4899',
      '#F97316',
      '#14B8A6',
      '#6366F1',
    ];
    return list.map((item, idx) => ({
      ...item,
      pct: Math.round((item.seconds / maxSec) * 100),
      color: methodPalette[idx % methodPalette.length],
    }));
  }, [filteredActivities]);

  // Desempenho em Questões por Matéria
  const questionsBySubject = useMemo(() => {
    return subjectBreakdown
      .filter((s) => s.questions > 0)
      .map((s) => ({
        ...s,
        accuracy: Math.round((s.correct / s.questions) * 100),
      }))
      .sort((a, b) => b.questions - a.questions);
  }, [subjectBreakdown]);

  // Perfil de Produtividade por Dia da Semana (Seg a Dom)
  const weekdayProfile = useMemo(() => {
    const order = [1, 2, 3, 4, 5, 6, 0];
    const totals = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    filteredActivities.forEach((act) => {
      const dt = new Date(act.startedAt);
      if (Number.isNaN(dt.getTime())) return;
      const wd = dt.getDay();
      totals[wd] += act.durationSeconds || 0;
      counts[wd] += 1;
    });

    const maxSec = Math.max(1, ...Object.values(totals));
    return order.map((wd) => ({
      wd,
      label: WEEKDAYS_PT[wd],
      seconds: totals[wd],
      sessions: counts[wd],
      pct: Math.round((totals[wd] / maxSec) * 100),
    }));
  }, [filteredActivities]);

  const topSubject = subjectBreakdown[0] || null;
  const donutItems = useMemo(() => {
    if (subjectBreakdown.length <= 7) return subjectBreakdown;
    const head = subjectBreakdown.slice(0, 6);
    const restSec = subjectBreakdown.slice(6).reduce((acc, s) => acc + s.seconds, 0);
    return [
      ...head,
      { id: '__others__', name: 'Outras matérias', color: '#94a3b8', seconds: restSec },
    ];
  }, [subjectBreakdown]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Filtros Globais de Período e Matéria */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-light text-slate-800 flex items-center gap-2.5">
            <BarChart3 size={22} className="text-[#5252D4]" />
            Acompanhamento de Desempenho
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Painel analítico 3D com evolução de carga horária, distribuição por disciplina, métodos de estudo e taxa de acertos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-full border border-slate-200/80">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodId(p.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  periodId === p.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="border border-slate-300 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white"
          >
            <option value="">Todas as Matérias</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Linha 1: 4 Cards KPI com Profundidade 3D */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Tempo Total Estudado',
            value: formatDuration(metrics.totalSeconds),
            sub: `Média de ${formatDuration(metrics.avgPerActiveDay)} / dia ativo`,
            icon: Clock,
            grad: 'from-indigo-500 to-indigo-700',
            borderBottom: 'border-b-indigo-600',
          },
          {
            title: 'Sessões e Consistência',
            value: `${metrics.sessions} sessões`,
            sub: `${metrics.activeDays} ${metrics.activeDays === 1 ? 'dia ativo' : 'dias ativos'} no período`,
            icon: Flame,
            grad: 'from-emerald-500 to-teal-700',
            borderBottom: 'border-b-emerald-600',
          },
          {
            title: 'Desempenho em Questões',
            value: metrics.accuracy !== null ? `${metrics.accuracy}%` : '—',
            sub:
              metrics.totalQuestions > 0
                ? `${metrics.totalCorrect} acertos em ${metrics.totalQuestions} questões`
                : 'Nenhuma questão no período',
            icon: Target,
            grad: 'from-sky-500 to-blue-700',
            borderBottom: 'border-b-sky-600',
          },
          {
            title: 'Matéria mais Estudada',
            value: topSubject ? topSubject.name : '—',
            sub: topSubject
              ? `${formatDuration(topSubject.seconds)} (${Math.round(
                  (topSubject.seconds / Math.max(1, metrics.totalSeconds)) * 100
                )}% do total)`
              : 'Sem registros no período',
            icon: Award,
            grad: 'from-violet-500 to-purple-700',
            borderBottom: 'border-b-purple-600',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className={`pro-card-hover bg-white rounded-2xl border border-slate-200/90 border-b-[4px] ${card.borderBottom} p-4 shadow-sm flex items-start gap-3.5`}
            >
              <div
                className={`w-11 h-11 rounded-xl bg-gradient-to-br ${card.grad} text-white flex items-center justify-center shrink-0 shadow-md`}
              >
                <Icon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-500">{card.title}</p>
                <p className="text-lg font-extrabold text-slate-900 truncate mt-0.5">
                  {card.value}
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Linha 2: Gráfico de Colunas 3D Isométricas + Gráfico Rosca 3D Extrudada */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp size={16} className="text-[#5252D4]" />
                Evolução de Horas Estudadas (3D)
              </h3>
              <p className="text-[11px] text-slate-400">
                Passe o mouse sobre qualquer coluna 3D para ver o detalhe exato.
              </p>
            </div>
          </div>

          {evolutionSeries.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-14">
              Nenhum dado de estudo encontrado para o período selecionado.
            </p>
          ) : (
            <IsometricBarChart3D data={evolutionSeries} />
          )}
        </section>

        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <PieChart size={16} className="text-[#5252D4]" />
                Distribuição por Matéria (3D)
              </h3>
              <p className="text-[11px] text-slate-400">
                Proporção do tempo dedicado a cada disciplina.
              </p>
            </div>
          </div>

          {donutItems.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-14">
              Sem matérias estudadas neste período.
            </p>
          ) : (
            <div className="space-y-4">
              <DonutChart3D
                items={donutItems}
                totalSeconds={metrics.totalSeconds}
                hoveredId={hoveredDonutId}
                onHover={setHoveredDonutId}
              />

              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {donutItems.map((item) => {
                  const pct = Math.round((item.seconds / Math.max(1, metrics.totalSeconds)) * 100);
                  const active = hoveredDonutId === item.id;
                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setHoveredDonutId(item.id)}
                      onMouseLeave={() => setHoveredDonutId(null)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                        active ? 'bg-indigo-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-slate-700 truncate">{item.name}</span>
                      </span>
                      <span className="font-bold text-slate-800 shrink-0">
                        {formatDuration(item.seconds)}{' '}
                        <span className="text-slate-400 font-medium">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Linha 3: Métodos de Estudo (Barras 3D Prismáticas) + Desempenho em Questões por Matéria */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Layers size={16} className="text-[#5252D4]" />
              Carga Horária por Método de Estudo
            </h3>
            <p className="text-[11px] text-slate-400">
              Equilíbrio entre teoria (videoaula, PDF, lei seca), revisão e prática (questões/simulados).
            </p>
          </div>

          {methodBreakdown.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">
              Nenhuma atividade registrada neste período.
            </p>
          ) : (
            <div className="space-y-3.5">
              {methodBreakdown.map((m) => {
                const Icon = m.icon;
                const share = Math.round((m.seconds / Math.max(1, metrics.totalSeconds)) * 100);
                return (
                  <div key={m.code} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <Icon size={13} style={{ color: m.color }} />
                        {m.label}
                        <span className="text-[10px] font-normal text-slate-400">
                          ({m.sessions}x)
                        </span>
                      </span>
                      <span className="font-bold text-slate-800">
                        {formatDuration(m.seconds)}{' '}
                        <span className="text-slate-400 font-medium">({share}%)</span>
                      </span>
                    </div>
                    <PrismBar3D percent={m.pct} color={m.color} />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              Precisão em Questões por Matéria
            </h3>
            <p className="text-[11px] text-slate-400">
              Verde ≥ 80% (domínio) • Índigo 60–79% (evolução) • Vermelho &lt; 60% (reforçar).
            </p>
          </div>

          {questionsBySubject.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">
              Registre questões feitas e acertos nas suas atividades para acompanhar sua taxa de acerto aqui.
            </p>
          ) : (
            <div className="space-y-3.5 max-h-80 overflow-y-auto pr-1">
              {questionsBySubject.map((sub) => {
                const barColor =
                  sub.accuracy >= 80 ? '#10B981' : sub.accuracy >= 60 ? '#5252D4' : '#E11D48';
                return (
                  <div key={sub.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="font-semibold text-slate-700 truncate">{sub.name}</span>
                      </span>
                      <span className="font-bold shrink-0" style={{ color: barColor }}>
                        {sub.accuracy}%{' '}
                        <span className="text-[11px] text-slate-400 font-medium">
                          ({sub.correct}/{sub.questions})
                        </span>
                      </span>
                    </div>
                    <PrismBar3D percent={sub.accuracy} color={barColor} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Linha 4: Ritmo Semanal 3D (Seg a Dom) */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Calendar size={16} className="text-[#5252D4]" />
            Ritmo de Estudo por Dia da Semana
          </h3>
          <p className="text-[11px] text-slate-400">
            Identifique em quais dias da semana seu rendimento é maior.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {weekdayProfile.map((day) => {
            const isPeak = day.pct === 100 && day.seconds > 0;
            return (
              <div
                key={day.wd}
                className={`pro-card-hover rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                  isPeak
                    ? 'bg-indigo-50/70 border-indigo-300 border-b-[4px] border-b-[#5252D4]'
                    : 'bg-slate-50/70 border-slate-200 border-b-[3px] border-b-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800">{day.label}</span>
                  <span className="text-[10px] font-semibold text-slate-400">{day.sessions}x</span>
                </div>

                <div className="h-14 flex items-end">
                  <div
                    className="w-full rounded-lg progress-bar-fill"
                    style={{
                      height: `${Math.max(day.seconds > 0 ? 18 : 6, day.pct)}%`,
                      background: isPeak
                        ? 'linear-gradient(180deg, #818cf8 0%, #4338ca 100%)'
                        : day.seconds > 0
                        ? 'linear-gradient(180deg, #34d399 0%, #059669 100%)'
                        : '#e2e8f0',
                      boxShadow:
                        day.seconds > 0 ? '0 4px 10px -4px rgba(15, 23, 42, 0.25)' : 'none',
                    }}
                  />
                </div>

                <p className="text-xs font-bold text-slate-800 text-center">
                  {formatDuration(day.seconds)}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
