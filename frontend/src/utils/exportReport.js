import { formatDuration } from './formatters';

function escapeCsv(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function exportActivitiesToCSV(activities, periodLabel = 'periodo') {
  const headers = [
    'Data',
    'Hora',
    'Matéria',
    'Conteúdo',
    'Tipo de Estudo',
    'Duração (min)',
    'Duração Formatada',
    'Questões',
    'Acertos',
    'Aproveitamento (%)',
    'Anotações',
  ];

  const rows = activities.map((act) => {
    const dateObj = new Date(act.startedAt);
    const totalQ = act.exercisesTotal || 0;
    const correctQ = act.exercisesCorrect || 0;
    const rate = totalQ > 0 ? Math.round((correctQ / totalQ) * 100) : '';

    return [
      dateObj.toLocaleDateString('pt-BR'),
      dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      act.subject?.name || 'Matéria',
      act.content?.title || '',
      act.studyType || 'VIDEO',
      Math.round((act.durationSeconds || 0) / 60),
      formatDuration(act.durationSeconds || 0),
      totalQ,
      correctQ,
      rate,
      act.notes || '',
    ].map(escapeCsv);
  });

  // BOM (\uFEFF) garante acentuação correta ao abrir no Excel / LibreOffice Calc
  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `relatorio-estudos-${periodLabel}-${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printStudyReport({
  activities,
  bySubject,
  totalSeconds,
  performance,
  periodLabel,
  userName,
}) {
  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) {
    alert('Permita pop-ups no navegador para gerar o relatório em PDF.');
    return;
  }

  const subjectRows = bySubject
    .map(
      (s) => `
      <tr>
        <td><span class="dot" style="background:${s.color}"></span>${s.name}</td>
        <td>${formatDuration(s.seconds)}</td>
        <td>${s.percent}%</td>
      </tr>`
    )
    .join('');

  const activityRows = activities
    .map((a) => {
      const d = new Date(a.startedAt);
      const qInfo =
        a.exercisesTotal > 0 ? `${a.exercisesCorrect}/${a.exercisesTotal}` : '-';
      return `
      <tr>
        <td>${d.toLocaleDateString('pt-BR')}</td>
        <td>${a.subject?.name || 'Matéria'}${a.content?.title ? ` — ${a.content.title}` : ''}</td>
        <td>${a.studyType || 'VIDEO'}</td>
        <td>${formatDuration(a.durationSeconds || 0)}</td>
        <td>${qInfo}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Relatório de Estudos - Aprovado</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1f2937; padding: 32px; }
          header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #5252D4; padding-bottom: 12px; margin-bottom: 24px; }
          h1 { color: #5252D4; margin: 0; font-size: 22px; }
          .meta { font-size: 12px; color: #6b7280; }
          .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
          .card { border: 1px solid #e5e7eb; border-radius: 6px; padding: 14px; background: #f9fafb; }
          .card-label { font-size: 11px; color: #6b7280; text-transform: uppercase; }
          .card-value { font-size: 22px; font-weight: bold; color: #111827; margin-top: 4px; }
          h2 { font-size: 15px; margin: 24px 0 10px; color: #374151; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border-bottom: 1px solid #e5e7eb; padding: 8px 6px; text-align: left; }
          th { background: #f3f4f6; font-weight: bold; color: #4b5563; }
          .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <header>
          <div>
            <h1>Aprovado • Relatório de Estudos</h1>
            <div class="meta">Estudante: ${userName || 'Usuário'} | Período: ${periodLabel}</div>
          </div>
          <div class="meta">Gerado em ${new Date().toLocaleDateString('pt-BR')}</div>
        </header>

        <div class="cards">
          <div class="card">
            <div class="card-label">Tempo Total</div>
            <div class="card-value">${formatDuration(totalSeconds)}</div>
          </div>
          <div class="card">
            <div class="card-label">Sessões Registradas</div>
            <div class="card-value">${activities.length}</div>
          </div>
          <div class="card">
            <div class="card-label">Aproveitamento em Questões</div>
            <div class="card-value">${performance.rate}% (${performance.correctQ}/${performance.totalQ})</div>
          </div>
        </div>

        <h2>Distribuição por Matéria</h2>
        <table>
          <thead>
            <tr><th>Matéria</th><th>Tempo</th><th>Participação</th></tr>
          </thead>
          <tbody>
            ${subjectRows || '<tr><td colspan="3">Sem registros no período.</td></tr>'}
          </tbody>
        </table>

        <h2>Atividades do Período</h2>
        <table>
          <thead>
            <tr><th>Data</th><th>Matéria / Conteúdo</th><th>Tipo</th><th>Duração</th><th>Questões</th></tr>
          </thead>
          <tbody>
            ${activityRows || '<tr><td colspan="5">Sem atividades no período.</td></tr>'}
          </tbody>
        </table>
      </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 250);
}