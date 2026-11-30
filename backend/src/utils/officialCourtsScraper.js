import {
  fetchBloggerJsonFeed,
  fetchRawText,
  fetchRssFeed,
  htmlToReadableText,
  stripHtml,
} from './rssHelper.js';

/**
 * Busca robusta dos artigos e informativos comentados do Dizer o Direito (com teor completo!)
 */
export async function fetchDizerODireitoPosts(maxResults = 30) {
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
    async () =>
      fetchRssFeed(
        'https://news.google.com/rss/search?q=site:dizerodireito.com.br&hl=pt-BR&gl=BR&ceid=BR:pt-419',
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
 * Busca robusta do portal Migalhas (tenta RSS oficial e usa fallback confiável caso haja bloqueio)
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
 * Importa TODAS as Súmulas Oficiais do STJ diretamente do portal Dados Abertos do STJ (JSON oficial)
 */
export async function fetchOfficialStjSumulas() {
  const sumulas = [];
  const seenNumbers = new Set();

  const packageUrls = [
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=sumulas',
    'https://dadosabertos.web.stj.jus.br/api/3/action/package_search?q=sumulas&rows=5',
  ];

  const jsonResourceUrls = [];

  for (const pkgUrl of packageUrls) {
    try {
      const { text } = await fetchRawText(pkgUrl, 14000);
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
      // Tenta próximo endpoint oficial
    }
  }

  for (const resUrl of jsonResourceUrls.slice(0, 4)) {
    try {
      const { text } = await fetchRawText(resUrl, 18000);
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
        const refLeg = Array.isArray(rec.referenciasLegislativas)
          ? rec.referenciasLegislativas
              .map((r) => (typeof r === 'string' ? r : JSON.stringify(r)))
              .join('; ')
          : stripHtml(rec.referenciaLegislativa ?? '');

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
        if (refLeg) fullParts.push(`Referência Legislativa: ${refLeg}`);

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
      // Continua para próximo recurso
    }
  }

  return sumulas;
}

/**
 * Importa Súmulas Vinculantes e Súmulas Comuns Oficiais do portal do STF
 */
export async function fetchOfficialStfSumulas() {
  const sumulas = [];
  const seenKeys = new Set();

  // 1. Súmulas Vinculantes do STF (página oficial consolidada)
  const svUrls = [
    'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    'https://portal.stf.jus.br/jurisprudencia/aplicacaosumulas.asp',
  ];

  for (const url of svUrls) {
    try {
      const { text } = await fetchRawText(url, 14000);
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

        const cleanBody = body.split(/Veja os precedentes|Data de Aprova[cç][aã]o|Fonte de Publica[cç][aã]o/i)[0].trim();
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

  // 2. Súmulas Comuns do STF (página oficial consolidada)
  try {
    const { text } = await fetchRawText(
      'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
      15000
    );
    const plain = htmlToReadableText(text);
    const stfRegex =
      /(?:^|\n)S[úu]mula\s+(?:n[º°.]?\s*)?(\d{1,3})\s*[:\-–—.]?\s*([\s\S]*?)(?=(?:\n+S[úu]mula\s+(?:n[º°.]?\s*)?\d{1,3}\b)|$)/gi;
    let m;
    while ((m = stfRegex.exec(plain)) !== null) {
      const num = m[1];
      const body = m[2].replace(/\s+/g, ' ').trim();
      if (!body || body.length < 20 || body.length > 2000) continue;
      if (/^vinculante/i.test(body)) continue;
      const key = `stf-${num}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const cleanBody = body.split(/Veja os precedentes|Data de Aprova[cç][aã]o/i)[0].trim();
      if (cleanBody.length < 18) continue;

      sumulas.push({
        id: `sum-stf-${num}`,
        court: 'STF',
        kind: 'SUMULA',
        sourceName: 'STF Oficial',
        referenceCode: `Súmula ${num} STF`,
        title: `Súmula ${num} do STF`,
        summary: cleanBody,
        fullContent: `SÚMULA Nº ${num} DO SUPREMO TRIBUNAL FEDERAL (STF)\n\nENUNCIADO OFICIAL:\n${cleanBody}`,
        areaHint: '',
        url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
        publishedAt: new Date().toISOString(),
      });
    }
  } catch {
    // Segue com o que foi obtido
  }

  return sumulas;
}

/**
 * Busca pautas de julgamentos (decisões que estão para ser julgadas no STF e no STJ)
 */
export async function fetchUpcomingJudgments() {
  const results = [];

  const pautaQueries = [
    {
      court: 'STF',
      sourceName: 'Pauta STF',
      url: 'https://news.google.com/rss/search?q=site:noticias.stf.jus.br+(pauta+OR+"vai+julgar"+OR+"julga+nesta"+OR+"retoma+julgamento"+OR+"sessão+plenária")&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
    {
      court: 'STJ',
      sourceName: 'Pauta STJ',
      url: 'https://news.google.com/rss/search?q=site:stj.jus.br+(pauta+OR+"vai+julgar"+OR+"julga"+OR+"afetado"+OR+"tema+repetitivo")&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ];

  await Promise.all(
    pautaQueries.map(async (q) => {
      try {
        const items = await fetchRssFeed(q.url, q.sourceName, 10000);
        for (const item of items.slice(0, 12)) {
          results.push({
            ...item,
            court: q.court,
            sourceName: q.sourceName,
            title: item.title.replace(/\s*-\s*(?:Supremo Tribunal Federal|STF|STJ|Notícias).*$/i, '').trim(),
          });
        }
      } catch {
        // Ignora falha pontual
      }
    })
  );

  // Também tenta ler a página pública da Pauta do STF
  try {
    const { text } = await fetchRawText('https://portal.stf.jus.br/pauta/', 10000);
    const plain = htmlToReadableText(text);
    const procRegex =
      /\b((?:ADI|ADC|ADPF|RE|ARE|HC|MS|ACO|AP)\s+[\d.]+)\b[^\n]{10,220}/g;
    let m;
    let count = 0;
    while ((m = procRegex.exec(plain)) !== null && count < 10) {
      const line = m[0].replace(/\s+/g, ' ').trim();
      const procCode = m[1];
      if (line.length >= 25) {
        results.push({
          court: 'STF',
          sourceName: 'Pauta Oficial STF',
          title: `Em Pauta no STF: ${procCode} — ${line.slice(0, 130)}`,
          summary: line,
          fullContent: `PROCESSO EM PAUTA NO SUPREMO TRIBUNAL FEDERAL (STF)\n\nProcesso: ${procCode}\n\nResumo da Pauta:\n${line}`,
          url: 'https://portal.stf.jus.br/pauta/',
          publishedAt: new Date().toISOString(),
          referenceCode: procCode,
        });
        count += 1;
      }
    }
  } catch {
    // Segue normalmente se o portal de pauta exigir JS
  }

  return results;
}
