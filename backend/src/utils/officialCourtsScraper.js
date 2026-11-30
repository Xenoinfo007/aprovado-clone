import {
  fetchBloggerJsonFeed,
  fetchRawText,
  fetchRssFeed,
  htmlToReadableText,
  stripHtml,
} from './rssHelper.js';

const INSTITUTIONAL_NOISE_REGEX =
  /\b(enfam|golpe|whatsapp|falso atendimento|conhe[cç]a os tipos de sess[aã]o|tipos de sess[aã]o|posse de|cerim[oô]nia|homenagem|semin[aá]rio|simposio|simp[oó]sio|congresso|webinar|live institucional|est[aá]gio|estagi[aá]rio|edital de concurso para|expediente|recesso forense|hor[aá]rio de funcionamento|tv justi[cç]a|r[aá]dio justi[cç]a|podcast|visita t[eé]cnica|visita institucional|memorando de entendimento|acordo de coopera[cç][aã]o|lan[cç]amento de livro|exposic[aã]o|exposi[cç][aã]o|anivers[aá]rio|completa \d+ anos|curso de forma[cç][aã]o|biblioteca do stj|museu do stf|boletim de not[ií]cias|agenda do presidente|nota de pesar|falecimento|cart[aã]o de cr[eé]dito consignado apresentadas)\b/i;

const JUDICIAL_DECISION_SIGNAL_REGEX =
  /\b(stf|stj|turma|se[cç][aã]o|plen[aá]rio|corte especial|ministro|relator|decidiu|decide|fixa tese|fixou tese|entendeu|julgou|julga|mant[eé]m|manteve|reforma|reformou|anula|anulou|condena|condenou|absolve|absolveu|nega|negou|concede|concedeu|reconhece|reconheceu|afasta|afastou|valida|validou|derruba|derrubou|rejeita|rejeitou|admite|admitiu|declara|declarou|inconstitucional|constitucional|repercuss[aã]o geral|tema repetitivo|tema \d+|s[úu]mula|informativo|habeas corpus|\bhc\b|\brhc\b|\bresp\b|\baresp\b|\badi\b|\badpf\b|\badc\b|\bre\b\s+\d+|recurso especial|recurso extraordin[aá]rio|agravo|embargos|pris[aã]o|pena|crime|indeniza[cç][aã]o|dano moral|tributo|icms|servidor|improbidade|alimentos|usucapi[aã]o|licita[cç][aã]o|tr[aá]fico|busca domiciliar|nulidade|prescri[cç][aã]o)\b/i;

export function isInstitutionalNoise(title = '', summary = '') {
  const combined = `${title} ${summary}`;
  return INSTITUTIONAL_NOISE_REGEX.test(combined);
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

/**
 * Busca robusta dos artigos e informativos comentados do Dizer o Direito (teor completo)
 */
export async function fetchDizerODireitoPosts(maxResults = 40) {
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
    async () =>
      fetchRssFeed(
        `https://www.dizerodireito.com.br/feeds/posts/default?alt=rss&max-results=${maxResults}`,
        'Dizer o Direito'
      ),
  ];

  let lastErr = null;
  for (const run of attempts) {
    try {
      const items = await run();
      if (Array.isArray(items) && items.length > 0) {
        return items;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Não foi possível acessar o Dizer o Direito.');
}

/**
 * Busca decisões comentadas do Dizer o Direito separadas por TODAS as áreas do Direito
 */
export async function fetchDizerODireitoByAllAreas(perAreaLimit = 12) {
  const allItems = [];
  const seenUrls = new Set();

  // 1. Feed principal mais amplo (últimas 60 decisões/informativos)
  try {
    const mainPosts = await fetchDizerODireitoPosts(60);
    for (const post of mainPosts) {
      if (!seenUrls.has(post.url)) {
        seenUrls.add(post.url);
        allItems.push({ ...post, areaHint: '' });
      }
    }
  } catch {
    // Segue para busca por labels
  }

  // 2. Busca em lotes por cada área do Direito no Blogger JSON do Dizer o Direito
  const batchSize = 5;
  for (let i = 0; i < DIZER_O_DIREITO_AREA_LABELS.length; i += batchSize) {
    const batch = DIZER_O_DIREITO_AREA_LABELS.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ({ label, area }) => {
        const encoded = encodeURIComponent(label);
        const url = `https://www.dizerodireito.com.br/feeds/posts/default/-/${encoded}?alt=json&max-results=${perAreaLimit}`;
        try {
          const posts = await fetchBloggerJsonFeed(url, 'Dizer o Direito', 11000);
          for (const post of posts) {
            if (!seenUrls.has(post.url)) {
              seenUrls.add(post.url);
              allItems.push({ ...post, areaHint: area });
            }
          }
        } catch {
          // Ignora label indisponível
        }
      })
    );
  }

  return allItems;
}

/**
 * Busca robusta do portal Migalhas
 */
export async function fetchMigalhasPosts() {
  const urls = [
    'https://www.migalhas.com.br/rss/quentes',
    'https://www.migalhas.com.br/rss/rss.xml',
    'https://www.migalhas.com.br/rss',
    'https://news.google.com/rss/search?q=site:migalhas.com.br&hl=pt-BR&gl=BR&ceid=BR:pt-419',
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
 * Busca decisões reais recentes do STF e STJ via fontes oficiais + buscas filtradas por julgados
 */
export async function fetchTargetedCourtDecisions() {
  const results = [];
  const seenUrls = new Set();

  const decisionFeeds = [
    {
      court: 'STF',
      sourceName: 'STF Oficial',
      url: 'https://noticias.stf.jus.br/feed/',
    },
    {
      court: 'STJ',
      sourceName: 'STJ Oficial',
      url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
    },
    {
      court: 'STF',
      sourceName: 'STF Decisões',
      url: 'https://news.google.com/rss/search?q=site:noticias.stf.jus.br+(%22Plen%C3%A1rio%22+OR+%22Turma%22+OR+%22tese%22+OR+%22decide%22+OR+%22inconstitucional%22+OR+%22repercuss%C3%A3o+geral%22)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
    {
      court: 'STJ',
      sourceName: 'STJ Decisões',
      url: 'https://news.google.com/rss/search?q=site:stj.jus.br+(%22Turma%22+OR+%22Se%C3%A7%C3%A3o%22+OR+%22tema+repetitivo%22+OR+%22tese%22+OR+%22decide%22+OR+%22s%C3%BAmula%22)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ];

  await Promise.all(
    decisionFeeds.map(async (feed) => {
      try {
        const items = await fetchRssFeed(feed.url, feed.sourceName, 10000);
        for (const item of items.slice(0, 25)) {
          const cleanTitle = item.title
            .replace(/\s*-\s*(?:Supremo Tribunal Federal|Superior Tribunal de Justi[cç]a|STF|STJ|Not[ií]cias).*$/i, '')
            .trim();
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
      } catch {
        // Ignora falha pontual
      }
    })
  );

  return results;
}

/**
 * Importa Súmulas Oficiais do STJ (Dados Abertos STJ + fallback Súmulas comentadas)
 */
export async function fetchOfficialStjSumulas() {
  const sumulas = [];
  const seenNumbers = new Set();

  const packageUrls = [
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_search?q=sumulas&rows=8',
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=sumulas',
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=sumulas-do-stj',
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
      // Tenta próximo endpoint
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
          rec.numero ??
          rec.numSumula ??
          rec.numeroSumula ??
          rec.idSumula ??
          rec.NUMERO ??
          '';
        const num = String(rawNum).replace(/\D/g, '');
        const enunciado = stripHtml(
          rec.enunciado ??
            rec.texto ??
            rec.descricao ??
            rec.ENUNCIADO ??
            rec.TEXTO ??
            ''
        );

        if (!num || !enunciado || seenNumbers.has(num)) continue;
        seenNumbers.add(num);

        const orgao = stripHtml(rec.orgaoJulgador ?? rec.orgao ?? rec.ORGAO_JULGADOR ?? '');
        const ramo = stripHtml(rec.ramoDireito ?? rec.tema ?? rec.assunto ?? rec.RAMO_DIREITO ?? '');
        const rawDate =
          rec.dataJulgamento ??
          rec.dataPublicacao ??
          rec.data ??
          rec.DATA_JULGAMENTO ??
          '';
        const cancelada =
          Boolean(rec.cancelada) || /cancelad|revogad/i.test(String(rec.situacao || enunciado));

        const fullParts = [
          `SÚMULA Nº ${num} DO SUPERIOR TRIBUNAL DE JUSTIÇA (STJ)${cancelada ? ' [CANCELADA/SUPERADA]' : ''}`,
          '',
          'ENUNCIADO OFICIAL:',
          enunciado,
        ];
        if (orgao) fullParts.push('', `Órgão Julgador: ${orgao}`);
        if (rawDate) fullParts.push(`Data: ${rawDate}`);
        if (ramo) fullParts.push(`Ramo / Tema oficial: ${ramo}`);

        let isoDate = new Date().toISOString();
        const brDate = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(rawDate));
        if (brDate) {
          isoDate = new Date(`${brDate[3]}-${brDate[2]}-${brDate[1]}T12:00:00.000Z`).toISOString();
        } else if (rawDate) {
          const dt = new Date(rawDate);
          if (!Number.isNaN(dt.getTime())) isoDate = dt.toISOString();
        }

        sumulas.push({
          id: `sum-stj-${num}`,
          court: 'STJ',
          kind: 'SUMULA',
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

/**
 * Importa Súmulas comentadas pelo Dizer o Direito (STF e STJ) — fonte altamente confiável com texto completo
 */
export async function fetchDizerODireitoSumulas(maxResults = 80) {
  const labels = ['Súmulas', 'Súmula', 'Súmulas do STJ', 'Súmulas do STF', 'Súmula Vinculante'];
  const collected = [];
  const seen = new Set();

  for (const label of labels) {
    try {
      const url = `https://www.dizerodireito.com.br/feeds/posts/default/-/${encodeURIComponent(
        label
      )}?alt=json&max-results=${maxResults}`;
      const posts = await fetchBloggerJsonFeed(url, 'Dizer o Direito', 12000);
      for (const p of posts) {
        if (!seen.has(p.url)) {
          seen.add(p.url);
          collected.push(p);
        }
      }
      if (collected.length >= 60) break;
    } catch {
      // Tenta próximo label
    }
  }

  return collected;
}

/**
 * Importa Súmulas Vinculantes e Comuns do portal oficial do STF
 */
export async function fetchOfficialStfSumulas() {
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

        sumulas.push({
          id: `sum-sv-${num}`,
          court: 'STF',
          kind: 'SUMULA',
          sourceName: 'STF Oficial',
          referenceCode: `Súmula Vinculante ${num}`,
          title: `Súmula Vinculante ${num} do STF`,
          summary: cleanBody,
          fullContent: `SÚMULA VINCULANTE Nº ${num} DO SUPREMO TRIBUNAL FEDERAL (STF)\n\nENUNCIADO OFICIAL:\n${cleanBody}`,
          areaHint: '',
          url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
          publishedAt: new Date().toISOString(),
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
 * Busca pautas REAIS de julgamentos futuros (filtrando notícias institucionais)
 */
export async function fetchUpcomingJudgments() {
  const results = [];
  const seen = new Set();

  const pautaQueries = [
    {
      court: 'STF',
      sourceName: 'Pauta STF',
      url: 'https://news.google.com/rss/search?q=site:noticias.stf.jus.br+(%22vai+julgar%22+OR+%22julga+nesta%22+OR+%22retoma+julgamento%22+OR+%22pauta+do+plen%C3%A1rio%22+OR+%22definir%C3%A1+se%22)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
    {
      court: 'STJ',
      sourceName: 'Pauta STJ',
      url: 'https://news.google.com/rss/search?q=site:stj.jus.br+(%22vai+julgar%22+OR+%22vai+definir%22+OR+%22afeta+recurso%22+OR+%22tema+repetitivo%22+OR+%22julgar%C3%A1%22)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ];

  await Promise.all(
    pautaQueries.map(async (q) => {
      try {
        const items = await fetchRssFeed(q.url, q.sourceName, 10000);
        for (const item of items.slice(0, 12)) {
          const cleanTitle = item.title
            .replace(/\s*-\s*(?:Supremo Tribunal Federal|Superior Tribunal de Justi[cç]a|STF|STJ|Not[ií]cias).*$/i, '')
            .trim();
          if (!isRealJudicialDecision(cleanTitle, item.summary)) continue;
          if (seen.has(item.url)) continue;
          seen.add(item.url);

          results.push({
            ...item,
            court: q.court,
            sourceName: q.sourceName,
            title: cleanTitle,
          });
        }
      } catch {
        // Ignora falha pontual
      }
    })
  );

  return results;
}
