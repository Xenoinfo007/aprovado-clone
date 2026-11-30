import {
  Video,
  BookOpen,
  FileCheck2,
  RefreshCw,
  FileText,
  GraduationCap,
  Scale,
  Gavel,
  BookMarked,
  ClipboardList,
  Layers,
  Network,
  PenTool,
  Headphones,
} from 'lucide-react';

export const STUDY_METHODS = [
  {
    value: 'VIDEO',
    label: 'Videoaula',
    icon: Video,
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    value: 'LEITURA',
    label: 'Leitura / PDF',
    icon: BookOpen,
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'QUESTOES',
    label: 'Questões',
    icon: FileCheck2,
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'REVISAO',
    label: 'Revisão',
    icon: RefreshCw,
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    value: 'RESUMO',
    label: 'Resumo',
    icon: FileText,
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  {
    value: 'AULA',
    label: 'Aula Presencial',
    icon: GraduationCap,
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    value: 'LEI_SECA',
    label: 'Lei Seca',
    icon: Scale,
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  {
    value: 'DOUTRINA',
    label: 'Doutrina',
    icon: BookMarked,
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    value: 'JURISPRUDENCIA',
    label: 'Jurisprudência',
    icon: Gavel,
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  {
    value: 'SIMULADO',
    label: 'Simulado',
    icon: ClipboardList,
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  {
    value: 'FLASHCARDS',
    label: 'Flashcards',
    icon: Layers,
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
  {
    value: 'MAPA_MENTAL',
    label: 'Mapa Mental',
    icon: Network,
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  {
    value: 'DISCURSIVA',
    label: 'Discursiva / Redação',
    icon: PenTool,
    badge: 'bg-pink-50 text-pink-700 border-pink-200',
  },
  {
    value: 'AUDIO',
    label: 'Áudio / Podcast',
    icon: Headphones,
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
];

export const STUDY_METHOD_MAP = STUDY_METHODS.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export function getStudyMethodMeta(code) {
  return STUDY_METHOD_MAP[code] || STUDY_METHOD_MAP.VIDEO;
}

export const REVIEW_METHODS = [
  {
    value: 'FLASHCARDS',
    label: 'Flashcards',
    icon: Layers,
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
    description: 'Revisão ativa com cartões de perguntas e respostas',
  },
  {
    value: 'QUESTOES',
    label: 'Questões',
    icon: FileCheck2,
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Fixação resolvendo baterias de exercícios da banca',
  },
  {
    value: 'RESUMOS',
    label: 'Resumos',
    icon: FileText,
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    description: 'Releitura direcionada de resumos, grifos e anotações',
  },
];

export const REVIEW_METHOD_MAP = REVIEW_METHODS.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export function getReviewMethodMeta(code) {
  return REVIEW_METHOD_MAP[code] || REVIEW_METHOD_MAP.QUESTOES;
}
