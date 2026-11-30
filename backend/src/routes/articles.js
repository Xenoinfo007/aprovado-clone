import express from 'express';
import crypto from 'crypto';
import { prisma } from '../server.js';
import { fetchPageReadableContent, fetchRssFeed } from '../utils/rssHelper.js';
import {
  fetchDizerODireitoPosts,
  fetchMigalhasPosts,
} from '../utils/officialCourtsScraper.js';

const router = express.Router();

const DEFAULT_SOURCES = [
  {
    id: 'src-dizerodireito',
    name: 'Dizer o Direito',
    url: 'https://www.dizerodireito.com.br/feeds/posts/default?alt=json&max-results=30',
    fallbackUrl: 'https://www.dizerodireito.com.br/feeds/posts/default?alt=rss',
    category: 'Informativos Comentados',
    enabled: 1,
  },
  {
    id: 'src-migalhas',
    name: 'Migalhas',
    url: 'https://www.migalhas.com.br/rss/quentes',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:migalhas.com.br&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    category: 'Notícias e Decisões',
    enabled: 1,
  },
  {
    id: 'src-stf',
    name: 'STF Notícias',
    url: 'https://noticias.stf.jus.br/feed/',
    fallbackUrl: 'https://portal.stf.jus.br/noticias/rss.asp',
    category: 'Supremo Tribunal',
    enabled: 1,
  },
  {
    id: 'src-stj',
    name: 'STJ Notícias',
    url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
    fallbackUrl: 'https://www.stj.jus.br/sites/portalp/SiteAssets/rss/noticias.xml',
    category: 'Tribunal Superior',
    enabled: 1,
  },
  {
    id: 'src-conjur',
    name: 'ConJur',
    url: 'https://www.conjur.com.br/rss.xml',
    fallbackUrl: null,
    category: 'Decisões e Artigos',
    enabled: 1,
  },
];

async function ensureDefaultSources() {
  for (const src of DEFAULT_SOURCES) {
    await prisma.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "ArticleSource" ("id", "name", "url", "category", "enabled")
       VALUES (?, ?, ?, ?, ?)`,
      src.id,
      src.name,
      src.url,
      src.category,
      src.enabled
    );
  }
}

async function fetchItemsForSource(src, fallbackMap) {
  if (src.id === 'src-dizerodireito' || /dizerodireito\.com\.br/i.test(src.url || '')) {
    return fetchDizerODireitoPosts(30);
  }
  if (src.id === 'src-migalhas' || /migalhas\.com\.br/i.test(src.url || '')) {
    return fetchMigalhasPosts();
  }

  try {
    const items = await fetchRssFeed(src.url, src.name);
    if (items.length > 0) return items;
  } catch (err) {
    const fb = fallbackMap.get(src.id);
    if (fb) {
      return fetchRssFeed(fb, src.name);
    }
    throw err;
  }

  const fb = fallbackMap.get(src.id);
  if (fb) return fetchRssFeed(fb, src.name);
  return [];
}

async function syncAllArticleSources() {
  await ensureDefaultSources();
  const sources = await prisma.$queryRawUnsafe(
    `SELECT * FROM "ArticleSource" WHERE "enabled" = 1`
  );

  const fallbackMap = new Map(DEFAULT_SOURCES.map((s) => [s.id, s.fallbackUrl]));
  const stats = { fetched: 0, bySource: {}, errors: [] };

  await Promise.all(
    sources.map(async (src) => {
      let items = [];
      try {
        items = await fetchItemsForSource(src, fallbackMap);
      } catch (err) {
        stats.errors.push(`${src.name}: ${err?.message || 'falha de rede'}`);
        return;
      }

      const maxPerSource = src.id === 'src-dizerodireito' ? 30 : 20;
      let countForSrc = 0;

      for (const item of items.slice(0, maxPerSource)) {
        const id = crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 24);
        const categoriesJson = JSON.stringify(
          Array.isArray(item.categories) ? item.categories.slice(0, 8) : []
        );

        await prisma.$executeRawUnsafe(
          `INSERT INTO "CachedArticle"
            ("id", "sourceId", "sourceName", "title", "summary", "fullContent", "categoriesJson", "url", "imageUrl", "publishedAt", "fetchedAt")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT("id") DO UPDATE SET
             "title" = excluded."title",
             "summary" = CASE WHEN excluded."summary" != '' THEN excluded."summary" ELSE "CachedArticle"."summary" END,
             "fullContent" = CASE WHEN length(excluded."fullContent") > length(COALESCE("CachedArticle"."fullContent", '')) THEN excluded."fullContent" ELSE "CachedArticle"."fullContent" END,
             "categoriesJson" = CASE WHEN excluded."categoriesJson" != '[]' THEN excluded."categoriesJson" ELSE "CachedArticle"."categoriesJson" END,
             "imageUrl" = COALESCE(excluded."imageUrl", "CachedArticle"."imageUrl"),
             "publishedAt" = excluded."publishedAt",
             "fetchedAt" = CURRENT_TIMESTAMP`,
          id,
          src.id,
          src.name,
          item.title,
          item.summary || '',
          item.fullContent || '',
          categoriesJson,
          item.url,
          item.imageUrl || null,
          item.publishedAt
        );
        countForSrc += 1;
        stats.fetched += 1;
      }

      stats.bySource[src.name] = countForSrc;

      // Retenção por fonte (mantém os 30 mais recentes DE CADA portal, sem um portal apagar o outro)
      await prisma.$executeRawUnsafe(
        `DELETE FROM "CachedArticle"
         WHERE "sourceId" = ?
           AND "id" NOT IN (
             SELECT "id" FROM "CachedArticle"
             WHERE "sourceId" = ?
             ORDER BY "publishedAt" DESC
             LIMIT 30
           )`,
        src.id,
        src.id
      );
    })
  );

  return stats;
}

function hydrateArticle(row) {
  let categories = [];
  try {
    const parsed = JSON.parse(row.categoriesJson || '[]');
    if (Array.isArray(parsed)) categories = parsed;
  } catch {
    categories = [];
  }
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceName: row.sourceName,
    title: row.title,
    summary: row.summary || '',
    fullContent: row.fullContent || '',
    hasFullContent: Boolean(row.fullContent && row.fullContent.length >= 220),
    categories,
    url: row.url,
    imageUrl: row.imageUrl || null,
    publishedAt: row.publishedAt,
  };
}

// GET /api/articles
router.get('/', async (req, res) => {
  try {
    await ensureDefaultSources();
    const { sourceId = '', q = '', limit = '60' } = req.query;

    // Verifica se está vazio, antigo ou se falta Dizer o Direito / Migalhas no cache
    const latestRow = await prisma.$queryRawUnsafe(
      `SELECT MAX("fetchedAt") as lastFetch, COUNT(*) as total FROM "CachedArticle"`
    );
    const keySourcesCheck = await prisma.$queryRawUnsafe(
      `SELECT "sourceId", COUNT(*) as total FROM "CachedArticle"
       WHERE "sourceId" IN ('src-dizerodireito', 'src-migalhas')
       GROUP BY "sourceId"`
    );

    const totalCached = Number(latestRow?.[0]?.total || 0);
    const lastFetchMs = latestRow?.[0]?.lastFetch ? new Date(latestRow[0].lastFetch).getTime() : 0;
    const missingKeySources = (keySourcesCheck?.length || 0) < 2;
    const isStale =
      totalCached === 0 ||
      missingKeySources ||
      Date.now() - lastFetchMs > 2 * 60 * 60 * 1000;

    let syncError = null;
    if (isStale) {
      try {
        await syncAllArticleSources();
      } catch (err) {
        syncError = err?.message || 'Offline';
      }
    }

    const sources = await prisma.$queryRawUnsafe(
      `SELECT * FROM "ArticleSource" ORDER BY CASE WHEN "id" = 'src-dizerodireito' THEN 0 WHEN "id" = 'src-migalhas' THEN 1 ELSE 2 END, "name" ASC`
    );

    const enabledIds = new Set(sources.filter((s) => Number(s.enabled) === 1).map((s) => s.id));

    const allRows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "CachedArticle" ORDER BY "publishedAt" DESC LIMIT 180`
    );

    const enabledRows = allRows.filter((a) => enabledIds.has(a.sourceId)).map(hydrateArticle);

    const countsBySource = {};
    enabledRows.forEach((a) => {
      countsBySource[a.sourceId] = (countsBySource[a.sourceId] || 0) + 1;
    });

    const dizerODireito = enabledRows
      .filter((a) => a.sourceId === 'src-dizerodireito')
      .slice(0, 12);

    let articles = enabledRows;
    if (sourceId) {
      articles = articles.filter((a) => a.sourceId === String(sourceId));
    }
    if (q) {
      const needle = String(q).toLowerCase().trim();
      articles = articles.filter(
        (a) =>
          a.title.toLowerCase().includes(needle) ||
          a.summary.toLowerCase().includes(needle) ||
          a.sourceName.toLowerCase().includes(needle) ||
          a.categories.some((c) => c.toLowerCase().includes(needle))
      );
    }

    const maxItems = Math.min(120, Math.max(10, Number(limit) || 60));

    res.json({
      articles: articles.slice(0, maxItems),
      dizerODireito,
      sources: sources.map((s) => ({
        ...s,
        enabled: Number(s.enabled) === 1,
        count: countsBySource[s.id] || 0,
      })),
      syncError,
    });
  } catch (err) {
    console.error('[Articles GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar artigos jurídicos.' });
  }
});

// GET /api/articles/:id/content -> lê e devolve o teor completo do artigo no próprio app
router.get('/:id/content', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "CachedArticle" WHERE "id" = ?`,
      req.params.id
    );
    if (!rows?.[0]) {
      return res.status(404).json({ error: 'Artigo não encontrado.' });
    }

    const article = hydrateArticle(rows[0]);
    if (article.fullContent && article.fullContent.length >= 260) {
      return res.json(article);
    }

    if (article.url && /^https?:\/\//i.test(article.url)) {
      try {
        const extracted = await fetchPageReadableContent(article.url, 12000);
        if (extracted && extracted.length >= 160) {
          await prisma.$executeRawUnsafe(
            `UPDATE "CachedArticle" SET "fullContent" = ? WHERE "id" = ?`,
            extracted,
            article.id
          );
          article.fullContent = extracted;
          article.hasFullContent = true;
        }
      } catch {
        // Mantém resumo caso o site bloqueie leitura direta
      }
    }

    return res.json(article);
  } catch (err) {
    console.error('[Articles Content Error]', err);
    res.status(500).json({ error: 'Erro ao carregar teor do artigo.' });
  }
});

// POST /api/articles/refresh
router.post('/refresh', async (_req, res) => {
  try {
    const stats = await syncAllArticleSources();
    res.json({ ok: true, ...stats });
  } catch (err) {
    console.error('[Articles Refresh Error]', err);
    res.status(500).json({ error: 'Não foi possível atualizar os feeds agora.' });
  }
});

// POST /api/articles/sources
router.post('/sources', async (req, res) => {
  try {
    const { name = '', url = '', category = 'Personalizado' } = req.body || {};
    const cleanName = String(name).trim();
    const cleanUrl = String(url).trim();

    if (!cleanName || !/^https?:\/\//i.test(cleanUrl)) {
      return res.status(400).json({
        error: 'Informe um nome e um link RSS válido (começando com https://).',
      });
    }

    const id = `src-${crypto.randomBytes(6).toString('hex')}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ArticleSource" ("id", "name", "url", "category", "enabled") VALUES (?, ?, ?, ?, 1)`,
      id,
      cleanName,
      cleanUrl,
      String(category || 'Personalizado').trim()
    );

    let importedCount = 0;
    try {
      const items = await fetchRssFeed(cleanUrl, cleanName);
      for (const item of items.slice(0, 20)) {
        const artId = crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 24);
        await prisma.$executeRawUnsafe(
          `INSERT OR REPLACE INTO "CachedArticle"
            ("id", "sourceId", "sourceName", "title", "summary", "fullContent", "categoriesJson", "url", "imageUrl", "publishedAt", "fetchedAt")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
          artId,
          id,
          cleanName,
          item.title,
          item.summary || '',
          item.fullContent || '',
          JSON.stringify(item.categories || []),
          item.url,
          item.imageUrl || null,
          item.publishedAt
        );
        importedCount += 1;
      }
    } catch {
      // Salva fonte mesmo se falhar no momento
    }

    res.status(201).json({ id, name: cleanName, url: cleanUrl, category, enabled: true, importedCount });
  } catch (err) {
    console.error('[Articles Source POST Error]', err);
    res.status(500).json({ error: 'Erro ao cadastrar fonte de artigos.' });
  }
});

router.patch('/sources/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const enabled = req.body?.enabled ? 1 : 0;
    await prisma.$executeRawUnsafe(
      `UPDATE "ArticleSource" SET "enabled" = ? WHERE "id" = ?`,
      enabled,
      id
    );
    res.json({ ok: true, id, enabled: enabled === 1 });
  } catch {
    res.status(500).json({ error: 'Erro ao atualizar fonte.' });
  }
});

router.delete('/sources/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.$executeRawUnsafe(`DELETE FROM "CachedArticle" WHERE "sourceId" = ?`, id);
    await prisma.$executeRawUnsafe(`DELETE FROM "ArticleSource" WHERE "id" = ?`, id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Erro ao excluir fonte.' });
  }
});

export default router;
