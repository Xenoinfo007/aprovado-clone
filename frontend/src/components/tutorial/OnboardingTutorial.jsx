import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  BookOpen,
  Timer,
  CalendarCheck,
  BarChart3,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  Rocket,
} from 'lucide-react';

const STEPS = [
  {
    badge: 'Boas-vindas',
    title: 'Bem-vindo ao Aprovado!',
    description:
      'Seu gerenciador de estudos desktop feito para manter constância, foco e controle total da sua preparação.',
    icon: Sparkles,
    accent: 'from-[#5252D4] to-[#7C3AED]',
    tips: [
      '100% local e offline: seus dados ficam salvos direto no seu computador, sem precisar de login ou internet.',
      'Rápido e leve: abra o programa e comece a cronometrar seus estudos em segundos.',
      'Atualizações automáticas: sempre que sair uma versão nova, o próprio app avisa e atualiza com um clique.',
    ],
  },
  {
    badge: 'Passo 1 de 5',
    title: 'Cadastre suas Matérias e Conteúdos',
    description:
      'Antes de começar a estudar, organize as disciplinas do seu edital e os tópicos de cada matéria.',
    icon: BookOpen,
    accent: 'from-blue-600 to-indigo-600',
    tips: [
      'Acesse a aba "Matérias" no menu superior ou clique em "Nova matéria" no canto inferior direito.',
      'Escolha uma cor diferente para cada disciplina — isso facilita a leitura nos gráficos e no histórico.',
      'Clique sobre uma matéria para expandir e cadastrar os conteúdos específicos do seu edital.',
    ],
  },
  {
    badge: 'Passo 2 de 5',
    title: 'Estude com Cronômetro Livre ou Pomodoro',
    description:
      'A barra escura fixa na parte inferior fica sempre disponível enquanto você navega pelo app.',
    icon: Timer,
    accent: 'from-[#CC2947] to-rose-600',
    tips: [
      'Modo Livre: cronômetro progressivo ideal para sessões sem tempo fixo.',
      'Modo Pomodoro: contagem regressiva de 25m até 120m, com alarme sonoro e notificação nativa ao finalizar.',
      'Ao clicar em "Finalizar", você pode registrar o tipo de estudo, questões feitas, acertos e anotações.',
    ],
  },
  {
    badge: 'Passo 3 de 5',
    title: 'Organize Planejamento, Ciclo e Revisões',
    description:
      'Use as abas do menu superior para distribuir sua carga horária e não esquecer o que já estudou.',
    icon: CalendarCheck,
    accent: 'from-emerald-600 to-teal-600',
    tips: [
      'Planejamento: defina metas semanais de horas para cada matéria e acompanhe o progresso.',
      'Ciclo de estudos: monte a fila rotativa de matérias para estudar sempre na ordem ideal.',
      'Revisões: agende revisões espaçadas — o número vermelho no menu avisa quantas estão pendentes.',
    ],
  },
  {
    badge: 'Passo 4 de 5',
    title: 'Acompanhe sua Evolução',
    description:
      'Cada sessão registrada alimenta automaticamente seus indicadores e relatórios de desempenho.',
    icon: BarChart3,
    accent: 'from-amber-500 to-orange-600',
    tips: [
      'Na aba "Início", veja rapidamente seu tempo estudado hoje, na semana e suas atividades recentes.',
      'Na aba "Atividades", clique em qualquer registro para editar duração, questões ou anotações.',
      'Na aba "Acompanhamento", analise horas por matéria e sua taxa de acertos em exercícios.',
    ],
  },
  {
    badge: 'Passo 5 de 5',
    title: 'Tudo pronto para começar!',
    description:
      'Você pode rever este guia sempre que quiser clicando no botão "?" no canto superior direito.',
    icon: RefreshCw,
    accent: 'from-violet-600 to-purple-600',
    tips: [
      'Clique no selo da versão (ex.: v2.3.0) no topo direito sempre que quiser checar novas atualizações.',
      'No modo Pomodoro, use o ícone do sino na barra inferior para testar o som e a notificação antes de começar.',
      'Dica inicial: comece cadastrando suas 3 primeiras matérias agora mesmo!',
    ],
  },
];

export default function OnboardingTutorial({ isOpen, onClose, onGoToSubjects }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const step = STEPS[stepIndex];
  const StepIcon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;
  const progressPercent = Math.round(((stepIndex + 1) / STEPS.length) * 100);

  return (
    <div className="modal-backdrop fixed inset-0 bg-slate-900/65 z-50 flex items-center justify-center p-4">
      <div className="modal-panel bg-white rounded-2xl shadow-2xl w-full max-w-xl border border-slate-200 overflow-hidden">
        {/* Barra de progresso superior */}
        <div className="h-1.5 w-full bg-slate-100">
          <div
            className="h-full bg-gradient-to-r from-[#5252D4] to-[#7C3AED] progress-bar-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Cabeçalho colorido */}
        <div className={`bg-gradient-to-r ${step.accent} px-6 py-5 text-white relative`}>
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-white/80 hover:text-white hover:bg-white/15 p-1.5 rounded-full"
            title="Fechar tutorial"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <StepIcon size={24} className="text-white" />
            </div>
            <div>
              <span className="inline-block text-[10px] uppercase tracking-wider font-bold bg-white/20 px-2.5 py-0.5 rounded-full mb-1">
                {step.badge}
              </span>
              <h2 className="text-xl font-bold leading-tight">{step.title}</h2>
            </div>
          </div>
        </div>

        {/* Conteúdo do passo */}
        <div key={stepIndex} className="page-transition px-6 py-5 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">{step.description}</p>

          <ul className="space-y-2.5">
            {step.tips.map((tip, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed"
              >
                <CheckCircle2 size={15} className="text-[#5252D4] shrink-0 mt-0.5" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Rodapé de navegação */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {/* Bolinhas indicadoras */}
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-6 bg-[#5252D4]'
                    : 'w-2 bg-slate-300 hover:bg-slate-400'
                }`}
                title={`Ir para o passo ${idx + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => prev - 1)}
                className="bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                Anterior
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="text-slate-500 hover:text-slate-700 text-xs font-medium px-3 py-2"
              >
                Pular tutorial
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => prev + 1)}
                className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1 shadow-sm"
              >
                Próximo
                <ChevronRight size={14} />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {onGoToSubjects && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToSubjects();
                    }}
                    className="bg-white border border-indigo-200 hover:bg-indigo-50 text-[#5252D4] text-xs font-semibold px-3.5 py-2 rounded-full"
                  >
                    Cadastrar Matérias
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-[#CC2947] hover:bg-[#B01F3B] text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-sm"
                >
                  <Rocket size={13} />
                  Começar a estudar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
