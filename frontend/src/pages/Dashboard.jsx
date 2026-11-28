import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { BarChart2, BookOpen, CalendarDays, MessageSquareText, Plus } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import ActivityCard from '../components/activities/ActivityCard';
import { formatDuration, getRelativeDateLabel } from '../utils/formatters';

const MOCK_ARTICLES = [
  {
    id: 1,
    title: 'O segredo para marcar X com confiança',
    summary:
      'Depois de ouvir os avisos dos monitores, Mariana agora recebia seu caderno de questões. Quando ela chegou ali, por volta das 8:50, encontrou muitas pessoas...',
    image:
      'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=200&q=80',
  },
  { id: 2, title: 'Por que fazer curso para concurso pode ser um erro... E o que fazer a respeito' },
  { id: 3, title: '4 dicas para passar em medicina (e mais 7 faculdades!)' },
  { id: 4, title: 'Como eu perdi 1 ano estudando para o ENEM' },
  { id: 5, title: '4 práticas para organizar sua vida e aumentar sua produtividade (parte 2)' },
];

export default function Dashboard() {
  const { activities, openActivityModal, deleteActivity } = useStudy();
  const [topPeriod, setTopPeriod] = useState('hoje'); // 'hoje' | 'semana' | 'mes'

  // 1. Dados do gráfico "Últimos 7 dias"
  const last7DaysData = useMemo(() => {
    const days = [];
    const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);

      const totalSeconds = activities
        .filter((a) => new Date(a.startedAt).toISOString().slice(0, 10) === key)
        .reduce((acc, curr) => acc + curr.durationSeconds, 0);

      days.push({
        label: i === 0 ? 'hoje' : weekdays[d.getDay()],
        hours: Number((totalSeconds / 3600).toFixed(2)),
        totalSeconds,
      });
    }
    return days;
  }, [activities]);

  // 2. Dados do card "Matérias mais estudadas"
  const topSubjects = useMemo(() => {
    const now = new Date();
    const filtered = activities.filter((a) => {
      const actDate = new Date(a.startedAt);
      const diffMs = now - actDate;
      if (topPeriod === 'hoje') {
        return actDate.toDateString() === now.toDateString();
      }
      if (topPeriod === 'semana') return diffMs <= 7 * 86400000;
      return diffMs <= 30 * 86400000;
    });

    const map = {};
    filtered.forEach((a) => {
      const id = a.subjectId;
      if (!map[id]) {
        map[id] = {
          id,
          name: a.subject?.name || 'Sem nome',
          color: a.subject?.color || '#5252D4',
          totalSeconds: 0,
        };
      }
      map[id].totalSeconds += a.durationSeconds;
    });

    return Object.values(map).sort((a, b) => b.totalSeconds - a.totalSeconds);
  }, [activities, topPeriod]);

  // 3. Agrupamento de "Atividades recentes" por dia
  const groupedActivities = useMemo(() => {
    const groups = [];
    const map = {};

    activities.slice(0, 10).forEach((act) => {
      const dayKey = new Date(act.startedAt).toISOString().slice(0, 10);
      if (!map[dayKey]) {
        const meta = getRelativeDateLabel(act.startedAt);
        map[dayKey] = { key: dayKey, ...meta, items: [] };
        groups.push(map[dayKey]);
      }
      map[dayKey].items.push(act);
    });

    return groups;
  }, [activities]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* COLUNA ESQUERDA (3 cols) */}
      <div className="lg:col-span-3 space-y-5">
        {/* Card: Últimos 7 dias */}
        <section className="bg-white rounded border border-gray-200/80 shadow-sm p-4">
          <div className="flex items-center gap-2 text-gray-500 mb-4">
            <BarChart2 size={17} className="text-blue-400" />
            <h2 className="text-base font-light text-gray-600">Últimos 7 dias</h2>
          </div>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last7DaysData} margin={{ top: 5, right: 5, left: -24, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#9CA3AF' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#9CA3AF' }}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  formatter={(_, __, item) => [formatDuration(item.payload.totalSeconds), 'Estudado']}
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                />
                <Bar dataKey="hours" fill="#5B8FF9" radius={[2, 2, 0, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Card: Matérias mais estudadas */}
        <section className="bg-white rounded border border-gray-200/80 shadow-sm p-4">
          <div className="flex items-center gap-2 text-gray-500 mb-3">
            <BookOpen size={17} className="text-amber-500" />
            <h2 className="text-base font-light text-gray-600">Matérias mais estudadas</h2>
          </div>

          {/* Abas Hoje | Semana | Mês */}
          <div className="flex items-center gap-1.5 mb-4">
            {[
              { id: 'hoje', label: 'Hoje' },
              { id: 'semana', label: 'Semana' },
              { id: 'mes', label: 'Mês' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTopPeriod(tab.id)}
                className={`flex-1 py-1 text-xs font-medium rounded-full transition-colors ${
                  topPeriod === tab.id
                    ? 'bg-[#5252D4] text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {topSubjects.length === 0 ? (
            <p className="text-center text-xs font-semibold text-gray-600 py-5">
              Poxa! Você ainda não estudou nenhuma matéria =\
            </p>
          ) : (
            <ul className="space-y-2.5">
              {topSubjects.map((sub) => (
                <li key={sub.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="text-gray-700 font-medium truncate">{sub.name}</span>
                  </div>
                  <span className="text-gray-500 font-semibold shrink-0">
                    {formatDuration(sub.totalSeconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* COLUNA CENTRAL (5 cols) */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-white rounded border border-gray-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={18} className="text-amber-500" />
              <h2 className="text-lg font-light text-gray-600">Atividades recentes</h2>
            </div>

            <button
              onClick={() => openActivityModal(null)}
              className="text-xs bg-[#5252D4] hover:bg-[#4343B8] text-white px-3 py-1.5 rounded-full flex items-center gap-1 transition-colors"
            >
              <Plus size={13} />
              Nova
            </button>
          </div>

          {groupedActivities.length === 0 ? (
            <div className="text-center py-10 text-sm text-gray-400">
              Nenhuma atividade registrada ainda. Clique em <strong>Iniciar</strong> ou{' '}
              <strong>+ Nova</strong> para começar.
            </div>
          ) : (
            <div className="space-y-5">
              {groupedActivities.map((group) => (
                <div key={group.key}>
                  <div className="flex items-baseline gap-2 mb-2 pb-1 border-b border-gray-100">
                    <h3 className="text-base font-medium text-gray-700">{group.title}</h3>
                    <span className="text-[11px] text-gray-400">{group.subtitle}</span>
                  </div>
                  <div className="space-y-1">
                    {group.items.map((act) => (
                      <ActivityCard
                        key={act.id}
                        activity={act}
                        onEdit={(a) => openActivityModal(a)}
                        onDelete={deleteActivity}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* COLUNA DIREITA (4 cols) */}
      <div className="lg:col-span-4">
        <section className="bg-white rounded border border-gray-200/80 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquareText size={18} className="text-sky-500" />
            <h2 className="text-lg font-light text-gray-600">Artigos recentes</h2>
          </div>

          {/* Artigo em Destaque */}
          <article className="pb-4 border-b border-gray-100">
            <h3 className="text-xs font-bold text-gray-800 mb-2">
              {MOCK_ARTICLES[0].title}
            </h3>
            <div className="flex gap-3">
              <img
                src={MOCK_ARTICLES[0].image}
                alt={MOCK_ARTICLES[0].title}
                className="w-24 h-24 object-cover rounded shrink-0"
              />
              <p className="text-[11.5px] text-gray-600 leading-relaxed">
                {MOCK_ARTICLES[0].summary}
              </p>
            </div>
            <div className="flex justify-end mt-2">
              <button className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-[11px] font-medium px-3 py-1 rounded-full">
                + Leia mais
              </button>
            </div>
          </article>

          {/* Lista de Artigos */}
          <ul className="divide-y divide-gray-100 mt-2">
            {MOCK_ARTICLES.slice(1).map((article) => (
              <li key={article.id} className="py-2.5">
                <a
                  href="#blog"
                  onClick={(e) => e.preventDefault()}
                  className="text-xs font-semibold text-gray-700 hover:text-[#5252D4] transition-colors block leading-snug"
                >
                  {article.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}