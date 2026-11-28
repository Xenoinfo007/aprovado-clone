import React from 'react';
import {
  Clock,
  Timer,
  Trash2,
  Video,
  BookOpen,
  RefreshCw,
  FileCheck2,
  FileText,
  GraduationCap,
} from 'lucide-react';
import { formatDuration, formatTimeHHMM } from '../../utils/formatters';

const STUDY_TYPE_ICONS = {
  VIDEO: { icon: Video, label: 'Vídeo' },
  LEITURA: { icon: BookOpen, label: 'Leitura' },
  REVISAO: { icon: RefreshCw, label: 'Revisão' },
  QUESTOES: { icon: FileCheck2, label: 'Questões' },
  RESUMO: { icon: FileText, label: 'Resumo' },
  AULA: { icon: GraduationCap, label: 'Aula' },
};

export default function ActivityCard({ activity, onEdit, onDelete }) {
  const typeMeta = STUDY_TYPE_ICONS[activity.studyType] || STUDY_TYPE_ICONS.VIDEO;
  const TypeIcon = typeMeta.icon;

  return (
    <div
      onClick={() => onEdit?.(activity)}
      className="group p-2.5 rounded transition-colors cursor-pointer hover:bg-[#E2F4C5]/70 border-b border-gray-100 last:border-b-0"
    >
      <div className="flex items-start justify-between gap-2">
        {/* Esquerda: Bolinha colorida + Matéria */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: activity.subject?.color || '#5252D4' }}
          />
          <h4 className="text-[13px] font-bold text-gray-800 truncate">
            {activity.subject?.name || 'Matéria'}
          </h4>
        </div>

        {/* Direita: Horário, Duração, Tipo de Estudo e Lixeira */}
        <div className="flex items-center gap-2.5 text-[11px] text-gray-500 shrink-0">
          <span className="flex items-center gap-1" title="Horário de início">
            <Clock size={12} className="text-gray-400" />
            {formatTimeHHMM(activity.startedAt)}
          </span>

          <span className="flex items-center gap-1" title="Duração">
            <Timer size={12} className="text-gray-400" />
            {formatDuration(activity.durationSeconds)}
          </span>

          <span title={`Tipo: ${typeMeta.label}`}>
            <TypeIcon size={13} className="text-gray-500" />
          </span>

          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm('Deseja excluir esta atividade?')) {
                  onDelete(activity.id);
                }
              }}
              className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-[#CC2947] transition-opacity p-0.5"
              title="Excluir atividade"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Conteúdo + Anotações em itálico */}
      {activity.content?.title && (
        <p className="text-[11px] text-gray-600 font-medium mt-0.5 pl-5">
          {activity.content.title}
        </p>
      )}

      {activity.notes && (
        <p className="text-[11.5px] italic text-gray-500 mt-1 leading-relaxed line-clamp-3">
          {activity.notes}
        </p>
      )}
    </div>
  );
}