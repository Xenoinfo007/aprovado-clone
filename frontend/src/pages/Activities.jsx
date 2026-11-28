import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X, BookOpen, Clock } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import ActivityCard from '../components/activities/ActivityCard';
import { formatDuration, getRelativeDateLabel } from '../utils/formatters';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function Activities() {
  const { activities, openActivityModal, deleteActivity } = useStudy();
  const [subTab, setSubTab] = useState('calendario');
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  const activitiesByDay = useMemo(() => {
    const map = {};
    activities.forEach((act) => {
      const key = new Date(act.startedAt).toISOString().slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(act);
    });
    return map;
  }, [activities]);

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(year, month, day);
      const key = dateObj.toISOString().slice(0, 10);
      const dayActivities = activitiesByDay[key] || [];
      const totalSeconds = dayActivities.reduce((sum, a) => sum + a.durationSeconds, 0);
      cells.push({ day, key, dateObj, count: dayActivities.length, totalSeconds });
    }
    return cells;
  }, [currentMonth, activitiesByDay]);

  const historyGroups = useMemo(() => {
    const groups = [];
    const seen = {};
    activities.forEach((act) => {
      const key = new Date(act.startedAt).toISOString().slice(0, 10);
      if (!seen[key]) {
        seen[key] = { key, ...getRelativeDateLabel(act.startedAt), items: [] };
        groups.push(seen[key]);
      }
      seen[key].items.push(act);
    });
    return groups;
  }, [activities]);

  const monthLabel = currentMonth.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const changeMonth = (delta) => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const selectedDayActivities = selectedDayKey ? activitiesByDay[selectedDayKey] || [] : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex">
          <button
            onClick={() => setSubTab('calendario')}
            className={`px-5 py-2.5 text-xs font-semibold uppercase tracking-wide border-t border-l border-r rounded-t transition-colors ${
              subTab === 'calendario'
                ? 'bg-white text-gray-800 border-gray-200'
                : 'bg-gray-200/80 text-gray-500 border-transparent hover:bg-gray-200'
            }`}
          >
            Calendário
          </button>
          <button
            onClick={() => setSubTab('historico')}
            className={`px-5 py-2.5 text-xs font-semibold uppercase tracking-wide border-t border-l border-r rounded-t transition-colors ${
              subTab === 'historico'
                ? 'bg-white text-gray-800 border-gray-200'
                : 'bg-gray-200/80 text-gray-500 border-transparent hover:bg-gray-200'
            }`}
          >
            Histórico
          </button>
        </div>

        <button
          onClick={() => openActivityModal(null)}
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
        >
          <Plus size={14} />
          Nova Atividade
        </button>
      </div>

      {subTab === 'calendario' && (
        <div className="bg-white rounded-b rounded-tr border border-gray-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-5">
            <button
              onClick={() => changeMonth(-1)}
              className="w-8 h-8 rounded-full border-2 border-[#CC2947] text-[#CC2947] flex items-center justify-center hover:bg-red-50"
            >
              <ChevronLeft size={16} />
            </button>
            <h2 className="text-xl font-semibold text-gray-700 capitalize">{monthLabel}</h2>
            <button
              onClick={() => changeMonth(1)}
              className="w-8 h-8 rounded-full border-2 border-[#CC2947] text-[#CC2947] flex items-center justify-center hover:bg-red-50"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((day) => (
              <div key={day} className="text-center text-xs font-bold text-gray-500 py-2">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="h-24 bg-gray-50/50 rounded" />;

              const isToday = cell.key === new Date().toISOString().slice(0, 10);
              const hasData = cell.count > 0;

              return (
                <button
                  key={cell.key}
                  onClick={() => setSelectedDayKey(cell.key)}
                  className={`h-24 p-2 rounded border text-left flex flex-col justify-between transition-colors ${
                    hasData
                      ? 'bg-[#E8F5E9] border-emerald-200 hover:bg-[#DCF0DD]'
                      : 'bg-white border-gray-200 hover:bg-gray-50'
                  } ${isToday ? 'ring-2 ring-[#5252D4]' : ''}`}
                >
                  <span className="text-xs font-semibold text-gray-700">{cell.day}</span>
                  {hasData && (
                    <div className="space-y-1">
                      <div className="bg-white/90 text-[10px] font-semibold text-gray-700 px-1.5 py-0.5 rounded flex items-center gap-1">
                        <BookOpen className="text-[#5252D4]" size={10} />
                        {cell.count} Ativ.
                      </div>
                      <div className="bg-white/90 text-[10px] font-semibold text-gray-700 px-1.5 py-0.5 rounded flex items-center gap-1">
                        <Clock className="text-emerald-600" size={10} />
                        {formatDuration(cell.totalSeconds)}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'historico' && (
        <div className="bg-white rounded-b rounded-tr border border-gray-200 shadow-sm p-5">
          {historyGroups.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-10">
              Nenhuma atividade registrada no histórico.
            </p>
          ) : (
            <div className="space-y-6">
              {historyGroups.map((group) => (
                <div key={group.key}>
                  <div className="flex items-baseline gap-2 mb-2 pb-1 border-b border-gray-100">
                    <h3 className="text-base font-medium text-gray-700">{group.title}</h3>
                    <span className="text-xs text-gray-400">{group.subtitle}</span>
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
        </div>
      )}

      {selectedDayKey && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded shadow-xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <h3 className="text-xl font-light text-gray-700">
                {selectedDayKey.split('-').reverse().join('/')}
              </h3>
              <button
                onClick={() => setSelectedDayKey(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto space-y-2">
              {selectedDayActivities.length === 0 ? (
                <p className="text-center text-xs text-gray-400 py-6">
                  Nenhuma atividade registrada neste dia.
                </p>
              ) : (
                selectedDayActivities.map((act) => (
                  <ActivityCard
                    key={act.id}
                    activity={act}
                    onEdit={(a) => {
                      setSelectedDayKey(null);
                      openActivityModal(a);
                    }}
                    onDelete={deleteActivity}
                  />
                ))
              )}
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-between">
              <button
                onClick={() => {
                  const dateIso = new Date(`${selectedDayKey}T09:00:00`).toISOString();
                  setSelectedDayKey(null);
                  openActivityModal(null, { startedAt: dateIso });
                }}
                className="bg-[#5252D4] text-white text-xs font-medium px-4 py-1.5 rounded-full flex items-center gap-1"
              >
                <Plus size={13} />
                Adicionar neste dia
              </button>
              <button
                onClick={() => setSelectedDayKey(null)}
                className="bg-white border border-gray-300 text-gray-700 text-xs font-medium px-4 py-1.5 rounded-full"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}