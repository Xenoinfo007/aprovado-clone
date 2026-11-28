import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  BarChart3,
  PieChart as PieIcon,
  Layers,
  Clock,
  Download,
  Printer,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { useAuth } from '../context/AuthContext';
import { formatDuration } from '../utils/formatters';
import { exportActivitiesToCSV, printStudyReport } from '../utils/exportReport';

const TABS = [
  { id: 'desempenho', label: 'Desempenho', icon: TrendingUp },
  { id: 'linha', label: 'Linha do Tempo', icon: BarChart3 },
  { id: 'tempo', label: 'Tempo de Estudo', icon: PieIcon },
  { id: 'tipo', label: 'Tipo de Estudo', icon: Layers },
];

const PERIODS = [
  { id: 'dia', label: 'Dia' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
  { id: 'ano', label: 'Ano' },
  { id: 'total', label: 'Total' },
];

const TYPE_COLORS = {
  VIDEO: '#5252D4',
  LEITURA: '#10B981',
  REVISAO: '#F59E0B',
  QUESTOES: '#CC2947',
  RESUMO: '#06B6D4',
  AULA: '#8B5CF6',
};

export default function Analytics() {
  const { activities, openActivityModal } = useStudy();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('linha');
  const [period, setPeriod] = useState('semana');

  const filteredActivities = useMemo(() => {
    const now = new Date();
    return activities.filter((a) => {
      if (period === 'total') return true;
      const d = new Date(a.startedAt);
      const diffDays = (now - d) / (1000 * 60 * 60 * 24);
      if (period === 'dia') return d.toDateString() === now.toDateString();
      if (period === 'semana') return diffDays <= 7;
      if (period === 'mes') return diffDays <= 30;
      if (period === 'ano') return diffDays <= 365;
      return true;
    });
  }, [activities, period]);

  const totalSeconds = useMemo(
    () => filteredActivities.reduce((sum, a) => sum + a.durationSeconds, 0),
    [filteredActivities]
  );

  const bySubject = useMemo(() => {
    const map = {};
    filteredActivities.forEach((a) => {
      const id = a.subjectId;
      if (!map[id]) {
        map[id] = {
          id,
          name: a.subject?.name || 'Matéria',
          color: a.subject?.color || '#5252D4',
          seconds: 0,
        };
      }
      map[id].seconds += a.durationSeconds;
    });
    return Object.values(map)
      .sort((a, b) => b.seconds - a.seconds)
      .map((item) => ({
        ...item,
        hours: Number((item.seconds / 3600).toFixed(2)),
        percent: totalSeconds > 0 ? ((item.seconds / totalSeconds) * 100).toFixed(1) : '0.0',
      }));
  }, [filteredActivities, totalSeconds]);

  const timelineData = useMemo(() => {
    const dayMap = {};
    filteredActivities.forEach((a) => {
      const day = new Date(a.startedAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      });
      if (!dayMap[day]) dayMap[day] = { day };
      const subName = a.subject?.name || 'Matéria';
      dayMap[day][subName] = Number(
        ((dayMap[day][subName] || 0) + a.durationSeconds / 3600).toFixed(2)
      );
    });
    return Object.values(dayMap).reverse();
  }, [filteredActivities]);

  const byStudyType = useMemo(() => {
    const map = {};
    filteredActivities.forEach((a) => {
      const type = a.studyType || 'VIDEO';
      if (!map[type]) {
        map[type] = { name: type, color: TYPE_COLORS[type] || '#5252D4', seconds: 0 };
      }
      map[type].seconds += a.durationSeconds;
    });
    return Object.values(map).map((item) => ({
      ...item,
      percent: totalSeconds > 0 ? ((item.seconds / totalSeconds) * 100).toFixed(1) : '0.0',
    }));
  }, [filteredActivities, totalSeconds]);

  const performance = useMemo(() => {
    const totalQ = filteredActivities.reduce((s, a) => s + (a.exercisesTotal || 0), 0);
    const correctQ = filteredActivities.reduce((s, a) => s + (a.exercisesCorrect || 0), 0);
    const rate = totalQ > 0 ? Math.round((correctQ / totalQ) * 100) : 0;

    const bySub = {};
    filteredActivities.forEach((a) => {
      if (!a.exercisesTotal) return;
      const name = a.subject?.name || 'Matéria';
      if (!bySub[name]) bySub[name] = { name, total: 0, correct: 0 };
      bySub[name].total += a.exercisesTotal;
      bySub[name].correct += a.exercisesCorrect;
    });

    const chart = Object.values(bySub).map((item) => ({
      name: item.name,
      taxa: Math.round((item.correct / item.total) * 100),
    }));

    return { totalQ, correctQ, rate, chart };
  }, [filteredActivities]);

  const currentPeriodLabel = PERIODS.find((p) => p.id === period)?.label || period;

  const EmptyState = ({ message }) => (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="w-16 h-16 rounded-full bg-indigo-50 text-[#5252D4] flex items-center justify-center mb-4">
        <Clock size={30} />
      </div>
      <p className="text-sm font-semibold text-gray-700 mb-3">{message}</p>
      <button
        onClick={() => openActivityModal(null)}
        className="bg-[#CC2947] hover:bg-[#B01F3B] text-white text-xs font-medium px-5 py-2 rounded-full"
      >
        Inicie uma atividade agora!
      </button>
    </div>
  );

  return (
    <div className="space-y-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5 border-t border-l border-r rounded-t transition-colors ${
                  active
                    ? 'bg-white text-gray-800 border-gray-200'
                    : 'bg-gray-200/80 text-gray-500 border-transparent hover:bg-gray-200'
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Botões de Exportação */}
        <div className="flex items-center gap-2 pb-2">
          <button
            type="button"
            disabled={filteredActivities.length === 0}
            onClick={() => exportActivitiesToCSV(filteredActivities, period)}
            className="bg-white hover:bg-gray-50 disabled:opacity-40 border border-gray-300 text-gray-700 text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
            title="Baixar planilha CSV do período"
          >
            <Download size={13} />
            CSV
          </button>
          <button
            type="button"
            disabled={filteredActivities.length === 0}
            onClick={() =>
              printStudyReport({
                activities: filteredActivities,
                bySubject,
                totalSeconds,
                performance,
                periodLabel: currentPeriodLabel,
                userName: user?.name,
              })
            }
            className="bg-[#5252D4] hover:bg-[#4343B8] disabled:opacity-40 text-white text-xs font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm"
            title="Imprimir ou salvar relatório em PDF"
          >
            <Printer size={13} />
            Relatório PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-b rounded-tr border border-gray-200 shadow-sm p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            {activeTab === 'linha' &&
              (timelineData.length === 0 ? (
                <EmptyState message="Você não possui atividades cadastradas nesse período" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timelineData}>
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}h`} />
                      <Tooltip />
                      {bySubject.map((sub) => (
                        <Bar
                          key={sub.id}
                          dataKey={sub.name}
                          stackId="a"
                          fill={sub.color}
                          barSize={36}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ))}

            {activeTab === 'tempo' &&
              (bySubject.length === 0 ? (
                <EmptyState message="Você não possui atividades cadastradas nesse período" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={bySubject}
                        dataKey="seconds"
                        nameKey="name"
                        innerRadius={65}
                        outerRadius={105}
                        paddingAngle={2}
                      >
                        {bySubject.map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatDuration(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ))}

            {activeTab === 'tipo' &&
              (byStudyType.length === 0 ? (
                <EmptyState message="Você não possui registros de tipo de estudo nesse período" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byStudyType}
                        dataKey="seconds"
                        nameKey="name"
                        innerRadius={65}
                        outerRadius={105}
                        paddingAngle={2}
                      >
                        {byStudyType.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatDuration(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ))}

            {activeTab === 'desempenho' &&
              (performance.totalQ === 0 ? (
                <EmptyState message="Você não possui registro de exercícios nesse período" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={performance.chart}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip formatter={(v) => [`${v}%`, 'Acertos']} />
                      <Bar dataKey="taxa" fill="#5252D4" radius={[4, 4, 0, 0]} barSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ))}
          </div>

          <div className="lg:col-span-4 space-y-4 border-t lg:border-t-0 lg:border-l border-gray-100 pt-4 lg:pt-0 lg:pl-6">
            {activeTab === 'desempenho' ? (
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-light text-gray-700">{performance.rate}%</span>
                  <div className="text-xs text-gray-500">
                    <div>{performance.totalQ} questões</div>
                    <div>{performance.correctQ} acertos</div>
                  </div>
                </div>
                <p className="text-xs text-gray-400 mt-1">Média de desempenho no período</p>
              </div>
            ) : (
              <div>
                <div className="text-3xl font-light text-gray-700">
                  {formatDuration(totalSeconds)}
                </div>
                <p className="text-xs text-gray-400 mt-1">Tempo total no período selecionado</p>
              </div>
            )}

            <ul className="divide-y divide-gray-100">
              {(activeTab === 'tipo' ? byStudyType : bySubject).map((item) => (
                <li key={item.name} className="py-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-semibold text-gray-700 truncate">{item.name}</span>
                  </div>
                  <span className="text-gray-500 shrink-0">
                    {formatDuration(item.seconds)} <strong>({item.percent}%)</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-gray-100">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`px-5 py-1.5 text-xs font-semibold rounded transition-colors ${
                period === p.id
                  ? 'bg-[#5252D4] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}