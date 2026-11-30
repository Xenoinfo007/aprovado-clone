import express from 'express';
import crypto from 'crypto';
import { prisma } from '../server.js';
import { fetchRssFeed } from '../utils/rssHelper.js';

const router = express.Router();

const DEFAULT_SOURCES = [
  {
    id: 'src-migalhas',
    name: 'Migalhas',
    url: 'https://www.migalhas.com.br/rss/quentes',
    fallbackUrl: 'https://www.migalhas.com.br/rss',
    category: 'Notícias e Decisões',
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
  {
    id: 'src-stj',
    name: 'STJ Notícias',
    url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
    fallbackUrl: 'https://www.stj.jus.br/sites/portalp/SiteAssets/rss/noticias.xml',
    category: 'Tribunal Superior',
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
    id: 'src-dizerodireito',
    name: 'Dizer o Direito',
    url: 'https://www.dizerodireito.com.br/feeds/posts/default?alt=rss',
    fallbackUrl: null,
    category: 'Informativos Comentados',
    enabled: 1,
  },
];

async function ensureDefaultSources() {
  const existing = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as total FROM "ArticleSource"`);
  const count = Number(existing?.[0]?.total || 0);
  if (count === 0) {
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
}

async function syncAllArticleSources() {
  await ensureDefaultSources();
  const sources = await prisma.$queryRawUnsafe(
    `SELECT * FROM "ArticleSource" WHERE "enabled" = 1`
  );

  const fallbackMap = new Map(DEFAULT_SOURCES.map((s) => [s.id, s.fallbackUrl]));
  const stats = { fetched: 0, errors: [] };

  await Promise.all(
    sources.map(async (src) => {
      let items = [];
      try {
        items = await fetchRssFeed(src.url, src.name);
      } catch (err) {
        const fb = fallbackMap.get(src.id);
        if (fb) {
          try {
            items = await fetchRssFeed(fb, src.name);
          } catch (err2) {
            stats.errors.push(`${src.name}: ${err2?.message || err?.message}`);
            return;
          }
        } else {
          stats.errors.push(`${src.name}: ${err?.message}`);
          return;
        }
      }

      for (const item of items.slice(0, 15)) {
        const id = crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 24);
        await prisma.$executeRawUnsafe(
          `INSERT INTO "CachedArticle" ("id", "sourceId", "sourceName", "title", "summary", "url", "imageUrl", "publishedAt", "fetchedAt")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT("id") DO UPDATE SET
             "title" = excluded."title",
             "summary" = excluded."summary",
             "imageUrl" = COALESCE(excluded."imageUrl", "CachedArticle"."imageUrl"),
             "publishedAt" = excluded."publishedAt",
             "fetchedAt" = CURRENT_TIMESTAMP`,
          id,
          src.id,
          src.name,
          item.title,
          item.summary || '',
          item.url,
          item.imageUrl || null,
          item.publishedAt
        );
        stats.fetched += 1;
      }
    })
  );

  // Mantém no máximo 150 artigos mais recentes no cache local
  await prisma.$executeRawUnsafe(`
    DELETE FROM "CachedArticle"
    WHERE "id" NOT IN (
      SELECT "id" FROM "CachedArticle" ORDER BY "publishedAt" DESC LIMIT 150
    )
  `);

  return stats;
}

// GET /api/articles -> retorna artigos do cache (e sincroniza automaticamente se vazio ou antigo)
router.get('/', async (req, res) => {
  try {
    await ensureDefaultSources();
    const { sourceId = '', q = '', limit = '40' } = req.query;

    const latestRow = await prisma.$queryRawUnsafe(
      `SELECT MAX("fetchedAt") as lastFetch, COUNT(*) as total FROM "CachedArticle"`
    );
    const totalCached = Number(latestRow?.[0]?.total || 0);
    const lastFetchMs = latestRow?.[0]?.lastFetch ? new Date(latestRow[0].lastFetch).getTime() : 0;
    const isStale = totalCached === 0 || Date.now() - lastFetchMs > 2 * 60 * 60 * 1000;

    let syncError = null;
    if (isStale) {
      try {
        await syncAllArticleSources();
      } catch (err) {
        syncError = err?.message || 'Offline';
      }
    }

    const sources = await prisma.$queryRawUnsafe(
      `SELECT * FROM "ArticleSource" ORDER BY "name" ASC`
    );

    const enabledIds = new Set(sources.filter((s) => Number(s.enabled) === 1).map((s) => s.id));
    let articles = await prisma.$queryRawUnsafe(
      `SELECT * FROM "CachedArticle" ORDER BY "publishedAt" DESC LIMIT ?`,
      Math.min(120, Math.max(10, Number(limit) || 40))
    );

    articles = articles.filter((a) => enabledIds.has(a.sourceId));
    if (sourceId) {
      articles = articles.filter((a) => a.sourceId === String(sourceId));
    }
    if (q) {
      const needle = String(q).toLowerCase().trim();
      articles = articles.filter(
        (a) =>
          String(a.title || '').toLowerCase().includes(needle) ||
          String(a.summary || '').toLowerCase().includes(needle) ||
          String(a.sourceName || '').toLowerCase().includes(needle)
      );
    }

    res.json({
      articles,
      sources: sources.map((s) => ({ ...s, enabled: Number(s.enabled) === 1 })),
      syncError,
    });
  } catch (err) {
    console.error('[Articles GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar artigos jurídicos.' });
  }
});

// POST /api/articles/refresh -> força atualização imediata de todas as fontes ativas
router.post('/refresh', async (_req, res) => {
  try {
    const stats = await syncAllArticleSources();
    const sources = await prisma.$queryRawUnsafe(
      `SELECT * FROM "ArticleSource" ORDER BY "name" ASC`
    );
    const enabledIds = new Set(sources.filter((s) => Number(s.enabled) === 1).map((s) => s.id));
    const articles = (
      await prisma.$queryRawUnsafe(
        `SELECT * FROM "CachedArticle" ORDER BY "publishedAt" DESC LIMIT 60`
      )
    ).filter((a) => enabledIds.has(a.sourceId));

    res.json({
      ok: true,
      ...stats,
      articles,
      sources: sources.map((s) => ({ ...s, enabled: Number(s.enabled) === 1 })),
    });
  } catch (err) {
    console.error('[Articles Refresh Error]', err);
    res.status(500).json({ error: 'Não foi possível atualizar os feeds agora.' });
  }
});

// POST /api/articles/sources -> adiciona um novo site/feed RSS escolhido pelo usuário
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

    // Tenta buscar imediatamente os artigos da nova fonte
    let importedCount = 0;
    try {
      const items = await fetchRssFeed(cleanUrl, cleanName);
      for (const item of items.slice(0, 15)) {
        const artId = crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 24);
        await prisma.$executeRawUnsafe(
          `INSERT OR REPLACE INTO "CachedArticle" ("id", "sourceId", "sourceName", "title", "summary", "url", "imageUrl", "publishedAt", "fetchedAt")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
          artId,
          id,
          cleanName,
          item.title,
          item.summary || '',
          item.url,
          item.imageUrl || null,
          item.publishedAt
        );
        importedCount += 1;
      }
    } catch {
      // Salva a fonte mesmo se falhar no momento
    }

    res.status(201).json({ id, name: cleanName, url: cleanUrl, category, enabled: true, importedCount });
  } catch (err) {
    console.error('[Articles Source POST Error]', err);
    res.status(500).json({ error: 'Erro ao cadastrar fonte de artigos.' });
  }
});

// PATCH /api/articles/sources/:id -> ativa/desativa uma fonte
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
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar fonte.' });
  }
});

// DELETE /api/articles/sources/:id -> remove uma fonte
router.delete('/sources/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.$executeRawUnsafe(`DELETE FROM "CachedArticle" WHERE "sourceId" = ?`, id);
    await prisma.$executeRawUnsafe(`DELETE FROM "ArticleSource" WHERE "id" = ?`, id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir fonte.' });
  }
});

export default router;
