export function formatDuration(totalSeconds = 0) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const parts = [];
  if (hrs > 0) parts.push(`${hrs}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (secs > 0 || parts.length === 0) {
    if (secs > 0) parts.push(`${secs}s`);
    else if (hrs === 0 && mins === 0) parts.push('0m');
  }
  return parts.join(' ');
}

export function formatTimeHHMM(dateInput) {
  const d = new Date(dateInput);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function getRelativeDateLabel(dateInput) {
  const target = new Date(dateInput);
  const now = new Date();
  const startTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((startNow - startTarget) / (1000 * 60 * 60 * 24));

  const fullDate = target.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (diffDays === 0) return { title: 'Hoje', subtitle: fullDate };
  if (diffDays === 1) return { title: 'Ontem', subtitle: fullDate };
  return { title: `Há ${diffDays} dias`, subtitle: fullDate };
}