import {
  fetchBloggerJsonFeed,
  fetchRawText,
  fetchRssFeed,
  htmlToReadableText,
  stripHtml,
} from './rssHelper.js';

const JUNK_OR_PROMO_REGEX =
  /\b(enfam|golpe|whatsapp|falso atendimento|conhe[cç]a os tipos de sess[aã]o|tipos de sess[aã]o|posse de|cerim[oô]nia|homenagem|semin[aá]rio|simp[oó]sio|congresso|webinar|live institucional|est[aá]gio|estagi[aá]rio|expediente|recesso forense|hor[aá]rio de funcionamento|tv justi[cç]a|r[aá]dio justi[cç]a|podcast|visita t[eé]cnica|visita institucional|memorando de entendimento|acordo de coopera[cç][aã]o|lan[cç]amento de livro|exposi[cç][aã]o|anivers[aá]rio|completa \d+ anos|curso de forma[cç][aã]o|biblioteca do stj|museu do stf|boletim de not[ií]cias|agenda do presidente|nota de pesar|falecimento|cart[aã]o de cr[eé]dito consignado apresentadas|revis[aã]o para o concurso|revis[aã]o de v[eé]spera|reta final|edital publicado|inscri[cç][õo]es abertas|gabarito extraoficial|prova comentada|como estudar|dicas de estudo|black friday|promo[cç][aã]o|desconto|cupom|lan[cç]amento do livro|vade mecum|buscador dizer o direito|jusplay|assinatura|mentoria|simulado gratuito|aulas gratuitas)\b/i;

const JUDICIAL_DECISION_SIGNAL_REGEX =
  /\b(stf|stj|turma|se[cç][aã]o|plen[aá]rio|corte especial|ministro|relator|decidiu|decide|fixa tese|fixou tese|entendeu|julgou|julga|mant[eé]m|manteve|reforma|reformou|anula|anulou|condena|condenou|absolve|absolveu|nega|negou|concede|concedeu|reconhece|reconheceu|afasta|afastou|valida|validou|derruba|derrubou|rejeita|rejeitou|admite|admitiu|declara|declarou|inconstitucional|constitucional|repercuss[aã]o geral|tema repetitivo|tema \d+|s[úu]mula|informativo|habeas corpus|\bhc\b|\brhc\b|\bresp\b|\baresp\b|\badi\b|\badpf\b|\badc\b|\bre\b\s+\d+|recurso especial|recurso extraordin[aá]rio|agravo|embargos|pris[aã]o|pena|crime|indeniza[cç][aã]o|dano moral|tributo|icms|servidor|improbidade|alimentos|usucapi[aã]o|licita[cç][aã]o|tr[aá]fico|busca domiciliar|nulidade|prescri[cç][aã]o|demiss[aã]o|pad|compet[eê]ncia|execu[cç][aã]o)\b/i;

export function isInstitutionalNoise(title = '', summary = '') {
  const combined = `${title} ${summary}`;
  return JUNK_OR_PROMO_REGEX.test(combined);
}

/**
 * Detecta posts do Dizer o Direito que são APENAS índice de informativo / perguntas de chamada para baixar PDF
 * (ex.: "INFORMATIVO Comentado 908 STJ (completo e resumido)" que só lista perguntas sem a resposta)
 */
export function isDizerODireitoIndexOnlyPost(title = '', summary = '', fullContent = '') {
  const t = String(title || '');
  const body = `${summary || ''} ${fullContent || ''}`;

  // 1. Títulos típicos de post-índice para download de PDF
  if (
    /\b(?:completo e resumido|informativo comentado\s*\d+|informativos?\s+\d+\s*(?:a|e)\s*\d+|resumo dos informativos|colet[âa]nea de informativos|boletim de jurisprud[êe]ncia)\b/i.test(
      t
    )
  ) {
    return true;
  }

  // 2. Corpo típico de lista-índice (lista de tópicos/perguntas sem a explicação do caso)
  if (
    /\b(?:[ií]ndice do informativo|baixar vers[aã]o completa|baixar vers[aã]o resumida|confira abaixo o [ií]ndice|j[aá] est[aá] dispon[ií]vel mais um informativo|baixe o informativo comentado)\b/i.test(
      body
    )
  ) {
    return true;
  }

  // 3. Detecta posts que só trazem blocos "DIREITO X / TEMA / Pergunta?" sem desenvolvimento explicativo
  const textToCheck = String(fullContent || summary || '');
  if (textToCheck.length > 0) {
    const branchHeaders = (textToCheck.match(/\bDIREITO\s+[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{4,}/g) || []).length;
    const questionMarks = (textToCheck.match(/\?/g) || []).length;
    const hasExplanationSignals =
      /\b(?:imagine a seguinte situa[cç][aã]o|o que decidiu o st|entendimento do st|em resumo|no caso concreto|o ministro relator|a turma entendeu|o plen[aá]rio decidiu|assim,\s+o\s+st|portanto,|conclus[aã]o:|diante disso,|desse modo,)\b/i.test(
        textToCheck
      );

    if (branchHeaders >= 3 && !hasExplanationSignals) {
      return true;
    }
    if (questionMarks >= 3 && textToCheck.length < 1800 && !hasExplanationSignals) {
      return true;
    }
  }

  return false;
}

export function isRealJudicialDecision(title = '', summary = '') {
  if (isInstitutionalNoise(title, summary)) return false;
  return JUDICIAL_DECISION_SIGNAL_REGEX.test(`${title} ${summary}`);
}

export const DIZER_O_DIREITO_AREA_LABELS = [
  { label: 'Direito Constitucional', area: 'Direito Constitucional' },
  { label: 'Direito Administrativo', area: 'Direito Administrativo' },
  { label: 'Direito Penal', area: 'Direito Penal' },
  { label: 'Direito Processual Penal', area: 'Direito Processual Penal' },
  { label: 'Direito Civil', area: 'Direito Civil' },
  { label: 'Direito Processual Civil', area: 'Direito Processual Civil' },
  { label: 'Direito Tributário', area: 'Direito Tributário' },
  { label: 'Direito do Consumidor', area: 'Direito do Consumidor' },
  { label: 'Direito Previdenciário', area: 'Direito Previdenciário' },
  { label: 'Direito Empresarial', area: 'Direito Empresarial' },
  { label: 'Direito do Trabalho', area: 'Direito do Trabalho' },
  { label: 'Direito Ambiental', area: 'Direito Ambiental' },
  { label: 'Direito Eleitoral', area: 'Direito Eleitoral' },
];

function isCompleteDizerODireitoArticle(post) {
  if (!post || !post.title || !post.url) return false;
  if (isInstitutionalNoise(post.title, post.summary)) return false;
  if (isDizerODireitoIndexOnlyPost(post.title, post.summary, post.fullContent)) return false;
  // Garante que há comentário explicativo real (não apenas chamada curta)
  if (!post.fullContent || post.fullContent.length < 550) return false;
  return true;
}

export async function fetchDizerODireitoPosts(maxResults = 70) {
  const attempts = [
    async () =>
      fetchBloggerJsonFeed(
        `https://www.dizerodireito.com.br/feeds/posts/default?alt=json&max-results=${maxResults}`,
        'Dizer o Direito'
      ),
    async () =>
      fetchRssFeed(
        `https://www.dizerodireito.com.br/feeds/posts/default?max-results=${maxResults}`,
        'Dizer o Direito'
      ),
  ];

  let lastErr = null;
  for (const run of attempts) {
    try {
      const items = await run();
      if (Array.isArray(items) && items.length > 0) {
        return items.filter(isCompleteDizerODireitoArticle);
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Não foi possível acessar o Dizer o Direito.');
}

/**
 * Busca comentários COMPLETOS (caso hipotético + explicação + decisão) do Dizer o Direito em TODAS as áreas
 */
export async function fetchDizerODireitoByAllAreas(perAreaLimit = 18) {
  const allItems = [];
  const seenUrls = new Set();

  try {
    const mainPosts = await fetchDizerODireitoPosts(80);
    for (const post of mainPosts) {
      if (!seenUrls.has(post.url)) {
        seenUrls.add(post.url);
        allItems.push({ ...post, areaHint: '' });
      }
    }
  } catch {
    // Segue para busca por labels
  }

  const batchSize = 5;
  for (let i = 0; i < DIZER_O_DIREITO_AREA_LABELS.length; i += batchSize) {
    const batch = DIZER_O_DIREITO_AREA_LABELS.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ({ label, area }) => {
        const encoded = encodeURIComponent(label);
        const url = `https://www.dizerodireito.com.br/feeds/posts/default/-/${encoded}?alt=json&max-results=${perAreaLimit}`;
        try {
          const posts = await fetchBloggerJsonFeed(url, 'Dizer o Direito', 12000);
          for (const post of posts) {
            if (seenUrls.has(post.url)) continue;
            if (!isCompleteDizerODireitoArticle(post)) continue;
            seenUrls.add(post.url);
            allItems.push({ ...post, areaHint: area });
          }
        } catch {
          // Ignora label indisponível
        }
      })
    );
  }

  return allItems;
}

export async function fetchDizerODireitoInformativosAndSumulas(maxResults = 60) {
  const labels = ['STF', 'STJ', 'Repercussão Geral', 'Recursos Repetitivos', 'Súmulas'];
  const collected = [];
  const seen = new Set();

  for (const label of labels) {
    try {
      const url = `https://www.dizerodireito.com.br/feeds/posts/default/-/${encodeURIComponent(
        label
      )}?alt=json&max-results=${maxResults}`;
      const posts = await fetchBloggerJsonFeed(url, 'Dizer o Direito', 12000);
      for (const p of posts) {
        if (seen.has(p.url)) continue;
        if (!isCompleteDizerODireitoArticle(p)) continue;
        seen.add(p.url);
        collected.push(p);
      }
    } catch {
      // Próximo label
    }
  }

  return collected;
}

export async function fetchMigalhasPosts() {
  const urls = [
    'https://www.migalhas.com.br/rss/quentes',
    'https://www.migalhas.com.br/rss/rss.xml',
    'https://www.migalhas.com.br/rss',
  ];

  let lastErr = null;
  for (const url of urls) {
    try {
      const items = await fetchRssFeed(url, 'Migalhas');
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item) => ({
          ...item,
          title: item.title.replace(/\s*-\s*Migalhas\s*$/i, '').trim(),
          sourceName: 'Migalhas',
        }));
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Não foi possível acessar o Migalhas.');
}

/**
 * Busca decisões reais APENAS de fontes diretas oficiais/editoriais (ZERO Google News!)
 * Garante que todas as decisões tenham teor completo legível no próprio app.
 */
export async function fetchTargetedCourtDecisions() {
  const results = [];
  const seenUrls = new Set();

  const directFeeds = [
    {
      court: 'STF',
      sourceName: 'STF Oficial',
      url: 'https://noticias.stf.jus.br/feed/',
      fallbackUrl: 'https://portal.stf.jus.br/noticias/rss.asp',
      maxItems: 30,
    },
    {
      court: 'STJ',
      sourceName: 'STJ Oficial',
      url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
      fallbackUrl: 'https://www.stj.jus.br/sites/portalp/SiteAssets/rss/noticias.xml',
      maxItems: 30,
    },
    {
      court: 'AUTO',
      sourceName: 'ConJur (STF/STJ)',
      url: 'https://www.conjur.com.br/rss.xml',
      fallbackUrl: null,
      maxItems: 30,
    },
  ];

  await Promise.all(
    directFeeds.map(async (feed) => {
      let items = [];
      try {
        items = await fetchRssFeed(feed.url, feed.sourceName, 11000);
      } catch {
        if (feed.fallbackUrl) {
          try {
            items = await fetchRssFeed(feed.fallbackUrl, feed.sourceName, 11000);
          } catch {
            return;
          }
        } else {
          return;
        }
      }

      for (const item of items.slice(0, feed.maxItems)) {
        if (/news\.google\.com/i.test(item.url || '')) continue;
        const cleanTitle = item.title
          .replace(
            /\s*-\s*(?:Supremo Tribunal Federal|Superior Tribunal de Justi[cç]a|STF|STJ|Not[ií]cias|ConJur).*$/i,
            ''
          )
          .trim();

        // Para ConJur, aceita apenas julgados explícitos do STF ou STJ
        if (feed.court === 'AUTO') {
          const hay = `${cleanTitle} ${item.summary}`;
          if (!/\b(?:stf|supremo tribunal federal|stj|superior tribunal de justi[cç]a)\b/i.test(hay)) {
            continue;
          }
        }

        if (!isRealJudicialDecision(cleanTitle, item.summary)) continue;
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);

        results.push({
          ...item,
          title: cleanTitle,
          court: feed.court,
          sourceName: feed.sourceName,
        });
      }
    })
  );

  return results;
}

export async function fetchOfficialStjSumulas() {
  const sumulas = [];
  const seenNumbers = new Set();

  const packageUrls = [
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_search?q=sumulas&rows=8',
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=sumulas',
  ];

  const jsonResourceUrls = [];

  for (const pkgUrl of packageUrls) {
    try {
      const { text } = await fetchRawText(pkgUrl, 12000);
      const parsed = JSON.parse(text);
      const packages = parsed?.result?.results
        ? parsed.result.results
        : parsed?.result
        ? [parsed.result]
        : [];

      for (const pkg of packages) {
        const resources = Array.isArray(pkg?.resources) ? pkg.resources : [];
        for (const res of resources) {
          const fmt = String(res?.format || '').toUpperCase();
          const url = String(res?.url || '');
          if (
            url &&
            (fmt === 'JSON' || url.toLowerCase().endsWith('.json')) &&
            !jsonResourceUrls.includes(url)
          ) {
            jsonResourceUrls.push(url);
          }
        }
      }
      if (jsonResourceUrls.length > 0) break;
    } catch {
      // Próximo endpoint
    }
  }

  for (const resUrl of jsonResourceUrls.slice(0, 4)) {
    try {
      const { text } = await fetchRawText(resUrl, 16000);
      const data = JSON.parse(text);
      const records = Array.isArray(data)
        ? data
        : Array.isArray(data?.sumulas)
        ? data.sumulas
        : Array.isArray(data?.dados)
        ? data.dados
        : [];

      for (const rec of records) {
        const rawNum =
          rec.numero ?? rec.numSumula ?? rec.numeroSumula ?? rec.idSumula ?? rec.NUMERO ?? '';
        const num = String(rawNum).replace(/\D/g, '');
        const enunciado = stripHtml(
          rec.enunciado ?? rec.texto ?? rec.descricao ?? rec.ENUNCIADO ?? rec.TEXTO ?? ''
        );

        if (!num || !enunciado || seenNumbers.has(num)) continue;
        seenNumbers.add(num);

        const orgao = stripHtml(rec.orgaoJulgador ?? rec.orgao ?? rec.ORGAO_JULGADOR ?? '');
        const ramo = stripHtml(rec.ramoDireito ?? rec.tema ?? rec.assunto ?? rec.RAMO_DIREITO ?? '');
        const rawDate =
          rec.dataJulgamento ?? rec.dataPublicacao ?? rec.data ?? rec.DATA_JULGAMENTO ?? '';
        const cancelada =
          Boolean(rec.cancelada) || /cancelad|revogad/i.test(String(rec.situacao || enunciado));

        let isoDate = new Date().toISOString();
        const brDate = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(rawDate));
        if (brDate) {
          isoDate = new Date(`${brDate[3]}-${brDate[2]}-${brDate[1]}T12:00:00.000Z`).toISOString();
        } else if (rawDate) {
          const dt = new Date(rawDate);
          if (!Number.isNaN(dt.getTime())) isoDate = dt.toISOString();
        }

        const fullParts = [
          `SÚMULA Nº ${num} DO SUPERIOR TRIBUNAL DE JUSTIÇA (STJ)${cancelada ? ' [CANCELADA/SUPERADA]' : ''}`,
          '',
          'ENUNCIADO OFICIAL:',
          enunciado,
        ];
        if (orgao) fullParts.push('', `Órgão Julgador: ${orgao}`);
        if (rawDate) fullParts.push(`Data de aprovação: ${rawDate}`);
        if (ramo) fullParts.push(`Ramo / Tema oficial: ${ramo}`);

        sumulas.push({
          id: `sum-stj-${num}`,
          court: 'STJ',
          kind: 'PRECEDENTE',
          sourceName: 'STJ Oficial',
          referenceCode: `Súmula ${num} STJ`,
          title: `Súmula ${num} do STJ${cancelada ? ' (Cancelada/Superada)' : ''}`,
          summary: enunciado,
          fullContent: fullParts.join('\n'),
          areaHint: ramo,
          url: `https://scon.stj.jus.br/SCON/sumstj/toc.jsp?livre=${num}`,
          publishedAt: isoDate,
        });
      }
    } catch {
      // Continua
    }
  }

  return sumulas;
}

export async function fetchOfficialStfSumulasVinculantes() {
  const sumulas = [];
  const seenKeys = new Set();

  const svUrls = [
    'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    'https://portal.stf.jus.br/jurisprudencia/aplicacaosumulas.asp',
  ];

  for (const url of svUrls) {
    try {
      const { text } = await fetchRawText(url, 12000);
      const plain = htmlToReadableText(text);
      const svRegex =
        /S[úu]mula\s+Vinculante\s+(?:n[º°.]?\s*)?(\d{1,3})\s*[:\-–—.]?\s*([\s\S]*?)(?=(?:\n+S[úu]mula\s+Vinculante\s+(?:n[º°.]?\s*)?\d{1,3}\b)|$)/gi;
      let m;
      while ((m = svRegex.exec(plain)) !== null) {
        const num = m[1];
        const body = m[2].replace(/\s+/g, ' ').trim();
        if (!body || body.length < 25 || body.length > 2500) continue;
        const key = `sv-${num}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const cleanBody = body
          .split(/Veja os precedentes|Data de Aprova[cç][aã]o|Fonte de Publica[cç][aã]o/i)[0]
          .trim();
        if (cleanBody.length < 20) continue;

        const yearMatch = /\b(200[789]|201\d|202\d)\b/.exec(body);
        const year = yearMatch ? Number(yearMatch[1]) : 2015;

        sumulas.push({
          id: `sum-sv-${num}`,
          court: 'STF',
          kind: 'SUMULA_VINCULANTE',
          sourceName: 'STF Oficial',
          referenceCode: `Súmula Vinculante ${num}`,
          title: `Súmula Vinculante ${num} do STF`,
          summary: cleanBody,
          fullContent: `SÚMULA VINCULANTE Nº ${num} DO SUPREMO TRIBUNAL FEDERAL (STF)\n\nENUNCIADO OFICIAL:\n${cleanBody}`,
          areaHint: '',
          url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
          publishedAt: `${year}-06-15T12:00:00.000Z`,
          publishedYear: year,
        });
      }
      if (sumulas.length >= 10) break;
    } catch {
      // Tenta próxima URL
    }
  }

  return sumulas;
}

/**
 * Busca pautas futuras diretamente da página oficial da Pauta do STF (sem Google News)
 */
export async function fetchUpcomingJudgments() {
  const results = [];
  try {
    const { text } = await fetchRawText('https://portal.stf.jus.br/pauta/', 10000);
    const plain = htmlToReadableText(text);
    const procRegex = /\b((?:ADI|ADC|ADPF|RE|ARE|HC|MS|ACO|AP)\s+[\d.]+)\b[^\n]{15,240}/g;
    let m;
    let count = 0;
    while ((m = procRegex.exec(plain)) !== null && count < 10) {
      const line = m[0].replace(/\s+/g, ' ').trim();
      const procCode = m[1];
      if (line.length >= 25 && !isInstitutionalNoise(line, '')) {
        results.push({
          court: 'STF',
          sourceName: 'Pauta Oficial STF',
          title: `Em Pauta no STF: ${procCode} — ${line.slice(0, 120)}`,
          summary: line,
          fullContent: `PROCESSO EM PAUTA NO SUPREMO TRIBUNAL FEDERAL (STF)\n\nProcesso: ${procCode}\n\nAssunto da Pauta:\n${line}`,
          url: 'https://portal.stf.jus.br/pauta/',
          publishedAt: new Date().toISOString(),
          referenceCode: procCode,
        });
        count += 1;
      }
    }
  } catch {
    // Segue normalmente se o portal exigir JS
  }
  return results;
}
