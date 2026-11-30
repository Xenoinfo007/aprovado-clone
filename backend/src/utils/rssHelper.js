const HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  atilde: 'ã',
  eacute: 'é',
  ecirc: 'ê',
  iacute: 'í',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  uacute: 'ú',
  uuml: 'ü',
  ccedil: 'ç',
  Aacute: 'Á',
  Agrave: 'À',
  Acirc: 'Â',
  Atilde: 'Ã',
  Eacute: 'É',
  Ecirc: 'Ê',
  Iacute: 'Í',
  Oacute: 'Ó',
  Ocirc: 'Ô',
  Otilde: 'Õ',
  Uacute: 'Ú',
  Ccedil: 'Ç',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '...',
  ordm: 'º',
  ordf: 'ª',
  sect: '§',
  laquo: '«',
  raquo: '»',
  bull: '•',
};

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,application/rss+xml,application/atom+xml,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.7,en;q=0.6',
};

function decodeHtmlEntitiesOnce(input) {
  return String(input)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) =>
      HTML_ENTITIES[name] !== undefined ? HTML_ENTITIES[name] : full
    );
}

/**
 * Decodifica entidades HTML mesmo quando vêm duplamente escapadas (ex.: &amp;nbsp; -> espaço)
 */
export function decodeHtmlEntities(input) {
  if (!input) return '';
  let current = String(input);
  for (let pass = 0; pass < 3; pass += 1) {
    const next = decodeHtmlEntitiesOnce(current);
    if (next === current) break;
    current = next;
  }
  return current.replace(/&nbsp;/gi, ' ');
}

export function stripHtml(input) {
  if (!input) return '';
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u00FE\uF000-\uF8FF\u200B\uFEFF]/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOILERPLATE_LINE_REGEX =
  /^(?:compartilhe|compartilhar|tweetar|whatsapp|telegram|facebook|twitter|linkedin|imprimir|ouvir|enviar por e-mail|leia tamb[eé]m|veja tamb[eé]m|assine|cadastre-se|pol[ií]tica de privacidade|aceitar cookies|publicidade|an[uú]ncio|ir para o conte[uú]do|menu|buscar|baixar vers[aã]o completa:?|baixar vers[aã]o resumida:?|clique aqui para baixar.*|baixe aqui.*|confira abaixo o [ií]ndice\.?\s*bons estudos\.?|bons estudos\.?|julgado importante.*mudan[cç]a de entendimento|comentado|stf noticias|stj noticias|þ|b|p|\*)$/i;

/**
 * Normaliza e repara textos (decodifica entidades residuais, une frases quebradas e remove ruídos)
 */
export function cleanLegacyReadableText(input) {
  if (!input) return '';
  let text = decodeHtmlEntities(input)
    .replace(/[\u00FE\uF000-\uF8FF\u200B\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r/g, '\n');

  const rawLines = text
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter((l) => l.length > 0 && !BOILERPLATE_LINE_REGEX.test(l));

  const merged = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (merged.length > 0 && merged[merged.length - 1] === line) continue;

    if (merged.length > 0) {
      const prev = merged[merged.length - 1];
      const prevIsUpperWord = /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{2,24}$/.test(prev);
      const currIsUpperWord = /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ\s/-]{2,40}$/.test(line);

      if (prevIsUpperWord && currIsUpperWord && prev.length + line.length <= 45) {
        merged[merged.length - 1] = `${prev} ${line}`;
        continue;
      }

      const prevEndsSentence = /[.!?;:»”")]\s*$/.test(prev);
      const prevIsBullet = prev.startsWith('• ');
      const currIsBullet = line.startsWith('• ') || line.startsWith('§ ');
      const currStartsLower = /^[a-záàâãéêíóôõúç0-9(,;]/.test(line);
      const prevShortFragment =
        !prevEndsSentence &&
        !currIsBullet &&
        prev.length < 78 &&
        !/^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ\s0-9º°.-]{4,50}$/.test(prev) &&
        (currStartsLower ||
          /^(?:O|A|Os|As|Do|Da|Dos|Das|No|Na|Nos|Nas|De|Em|Por|Para|Com|Que|Se|E|Ou)\b/.test(line));

      if (
        (!prevEndsSentence && !currIsBullet && currStartsLower) ||
        (prevShortFragment && !prevIsBullet)
      ) {
        merged[merged.length - 1] = `${prev} ${line}`;
        continue;
      }
    }

    merged.push(line);
  }

  return merged.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Converte HTML rico em texto limpo preservando parágrafos reais (sem quebrar no meio de frases)
 */
export function htmlToReadableText(rawHtml) {
  if (!rawHtml) return '';
  let html = decodeHtmlEntities(rawHtml);

  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '');

  // Quebras de linha do código-fonte HTML são espaços em branco, não quebras de parágrafo
  html = html.replace(/[\r\n\t]+/g, ' ');

  html = html
    .replace(/(?:<br\s*\/?>\s*){2,}/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|section|article|blockquote|tr|table|h[1-6])>/gi, '\n\n')
    .replace(/<(?:p|div|section|article|blockquote|h[1-6])\b[^>]*>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<td\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '');

  html = decodeHtmlEntities(html);
  return cleanLegacyReadableText(html);
}

/**
 * Extrai o corpo principal de uma página HTML oficial
 */
export function extractMainArticleFromHtml(html) {
  if (!html || typeof html !== 'string') return '';

  const withoutChrome = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, '');

  const candidateSelectors = [
    /<div\b[^>]*class=["'][^"']*(?:post-body|entry-content|article-content|noticia-texto|texto-noticia|materia-conteudo|conteudo-noticia|stf-noticia|text-noticia|single-content|conteudo-materia)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    /<article\b[^>]*>([\s\S]*?)<\/article>/i,
    /<main\b[^>]*>([\s\S]*?)<\/main>/i,
    /<div\b[^>]*id=["'](?:conteudo|content|noticia|texto|materia|articleBody)["'][^>]*>([\s\S]*?)<\/div>/i,
  ];

  for (const regex of candidateSelectors) {
    const match = regex.exec(withoutChrome);
    if (match && match[1]) {
      const extracted = htmlToReadableText(match[1]);
      if (extracted.length >= 200) {
        return extracted.slice(0, 18000);
      }
    }
  }

  const pMatches = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = pRegex.exec(withoutChrome)) !== null) {
    const txt = stripHtml(pm[1]);
    if (
      txt.length >= 35 &&
      !/cookies|pol[ií]tica de privacidade|todos os direitos reservados/i.test(txt)
    ) {
      pMatches.push(txt);
    }
  }

  if (pMatches.length >= 2) {
    return cleanLegacyReadableText(pMatches.join('\n\n')).slice(0, 18000);
  }

  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(withoutChrome);
  return htmlToReadableText(bodyMatch ? bodyMatch[1] : withoutChrome).slice(0, 12000);
}

export async function fetchRawText(url, timeoutMs = 11000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: BROWSER_HEADERS,
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    const contentType = res.headers.get('content-type') || '';

    let text = buf.toString('utf8');
    const headSample = text.slice(0, 450);
    if (
      /iso-8859-1|windows-1252|latin1/i.test(contentType) ||
      /charset=["']?(?:iso-8859-1|windows-1252)/i.test(headSample) ||
      /encoding=["'](?:iso-8859-1|windows-1252)["']/i.test(headSample)
    ) {
      text = buf.toString('latin1');
    }

    return { text, finalUrl: res.url || url, contentType };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPageReadableContent(url, timeoutMs = 12000) {
  if (!url || !/^https?:\/\//i.test(url)) return '';
  if (/news\.google\.com/i.test(url)) return '';
  const { text } = await fetchRawText(url, timeoutMs);
  return extractMainArticleFromHtml(text);
}

function extractTag(block, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = regex.exec(block);
    if (match && match[1] && match[1].trim()) {
      return match[1].trim();
    }
  }
  return '';
}

function extractAtomLink(block) {
  const linkTags = block.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const isAlt = /\brel\s*=\s*["']alternate["']/i.test(tag);
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (isAlt && hrefMatch) return decodeHtmlEntities(hrefMatch[1]).trim();
  }
  for (const tag of linkTags) {
    const isHtml = /\btype\s*=\s*["']text\/html["']/i.test(tag);
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (isHtml && hrefMatch) return decodeHtmlEntities(hrefMatch[1]).trim();
  }
  for (const tag of linkTags) {
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (hrefMatch && !/\brel\s*=\s*["'](?:self|replies|edit)["']/i.test(tag)) {
      return decodeHtmlEntities(hrefMatch[1]).trim();
    }
  }

  const textLink = extractTag(block, ['link', 'guid']);
  return stripHtml(textLink);
}

function extractImageUrl(block, rawHtml) {
  const mediaMatch =
    /<(?:media:content|media:thumbnail|enclosure)\b[^>]*\burl=["']([^"']+)["'][^>]*\/?>/i.exec(
      block
    );
  if (mediaMatch && /\.(jpg|jpeg|png|webp|gif)|image/i.test(mediaMatch[0])) {
    return decodeHtmlEntities(mediaMatch[1]).trim();
  }

  const decodedHtml = decodeHtmlEntities(rawHtml || '');
  const imgMatch = /<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/i.exec(decodedHtml);
  if (imgMatch) return imgMatch[1].trim();

  return null;
}

export function parseRssOrAtomXml(xmlText, sourceName = 'Feed') {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const items = [];
  const rssRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const atomRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;

  const blocks = [];
  let m;
  while ((m = rssRegex.exec(xmlText)) !== null) blocks.push(m[1]);
  if (blocks.length === 0) {
    while ((m = atomRegex.exec(xmlText)) !== null) blocks.push(m[1]);
  }

  for (const block of blocks) {
    const title = stripHtml(extractTag(block, ['title']));
    const url = extractAtomLink(block);
    const rawEncoded = extractTag(block, ['content:encoded', 'content']);
    const rawDesc = extractTag(block, ['description', 'summary']);
    const richestHtml =
      rawEncoded && rawEncoded.length > (rawDesc || '').length ? rawEncoded : rawDesc;

    const fullContent = htmlToReadableText(richestHtml);
    const summary = stripHtml(rawDesc || rawEncoded).slice(0, 520);

    const rawDate = extractTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedDate = rawDate ? new Date(stripHtml(rawDate)) : new Date();
    const publishedAt = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

    const categories = [];
    const catRegex = /<category\b([^>]*)>([\s\S]*?)<\/category>/gi;
    let cm;
    while ((cm = catRegex.exec(block)) !== null) {
      const termAttr = /\bterm\s*=\s*["']([^"']+)["']/i.exec(cm[1] || '');
      const val = stripHtml(termAttr ? termAttr[1] : cm[2]);
      if (val && !categories.includes(val)) categories.push(val);
    }

    const imageUrl = extractImageUrl(block, richestHtml);

    if (title && url && /^https?:\/\//i.test(url)) {
      items.push({
        sourceName,
        title,
        summary,
        fullContent: fullContent.length >= 220 ? fullContent.slice(0, 20000) : '',
        url,
        imageUrl,
        categories,
        publishedAt,
      });
    }
  }

  return items;
}

export async function fetchRssFeed(url, sourceName, timeoutMs = 11000) {
  const { text } = await fetchRawText(url, timeoutMs);
  return parseRssOrAtomXml(text, sourceName);
}

export async function fetchBloggerJsonFeed(jsonUrl, sourceName, timeoutMs = 12000) {
  const { text } = await fetchRawText(jsonUrl, timeoutMs);
  const data = JSON.parse(text);
  const entries = data?.feed?.entry || [];
  const results = [];

  for (const entry of entries) {
    const title = stripHtml(entry?.title?.$t || '');
    const links = Array.isArray(entry?.link) ? entry.link : [];
    const altLink = links.find((l) => l.rel === 'alternate' && l.href) || links.find((l) => l.href);
    const url = altLink?.href || '';

    const rawHtml = entry?.content?.$t || entry?.summary?.$t || '';
    const fullContent = htmlToReadableText(rawHtml).slice(0, 24000);
    const summary = stripHtml(rawHtml).slice(0, 520);

    const rawDate = entry?.published?.$t || entry?.updated?.$t || '';
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const publishedAt = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

    const categories = (Array.isArray(entry?.category) ? entry.category : [])
      .map((c) => String(c?.term || '').trim())
      .filter(Boolean);

    const imageUrl = entry?.media$thumbnail?.url || extractImageUrl('', rawHtml) || null;

    if (title && url) {
      results.push({
        sourceName,
        title,
        summary,
        fullContent,
        url,
        imageUrl,
        categories,
        publishedAt,
      });
    }
  }

  return results;
}
