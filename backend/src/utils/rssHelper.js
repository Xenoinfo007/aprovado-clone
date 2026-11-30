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
};

export function decodeHtmlEntities(input) {
  if (!input) return '';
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

export function stripHtml(input) {
  if (!input) return '';
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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
  const altMatch = /<link\b[^>]*\brel=["']alternate["'][^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i.exec(
    block
  );
  if (altMatch) return decodeHtmlEntities(altMatch[1]).trim();

  const hrefMatch = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (hrefMatch) return decodeHtmlEntities(hrefMatch[1]).trim();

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
  while ((m = rssRegex.exec(xmlText)) !== null) {
    blocks.push(m[1]);
  }
  if (blocks.length === 0) {
    while ((m = atomRegex.exec(xmlText)) !== null) {
      blocks.push(m[1]);
    }
  }

  for (const block of blocks) {
    const title = stripHtml(extractTag(block, ['title']));
    const url = extractAtomLink(block);
    const rawDesc = extractTag(block, ['description', 'summary', 'content:encoded', 'content']);
    const summary = stripHtml(rawDesc).slice(0, 500);
    const rawDate = extractTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedDate = rawDate ? new Date(stripHtml(rawDate)) : new Date();
    const publishedAt = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

    const categories = [];
    const catRegex = /<category\b[^>]*>([\s\S]*?)<\/category>/gi;
    let cm;
    while ((cm = catRegex.exec(block)) !== null) {
      const val = stripHtml(cm[1]);
      if (val && !categories.includes(val)) categories.push(val);
    }

    const imageUrl = extractImageUrl(block, rawDesc);

    if (title && url && /^https?:\/\//i.test(url)) {
      items.push({
        sourceName,
        title,
        summary,
        url,
        imageUrl,
        categories,
        publishedAt,
      });
    }
  }

  return items;
}

export async function fetchRssFeed(url, sourceName, timeoutMs = 8500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AprovadoDesktop/2.6; +https://github.com/Xenoinfo007/aprovado-clone)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    const contentType = res.headers.get('content-type') || '';

    let text = buf.toString('utf8');
    if (
      /iso-8859-1|windows-1252|latin1/i.test(contentType) ||
      /encoding=["']iso-8859-1["']/i.test(text.slice(0, 200))
    ) {
      text = buf.toString('latin1');
    }

    return parseRssOrAtomXml(text, sourceName);
  } finally {
    clearTimeout(timer);
  }
}
