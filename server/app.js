import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MOVIES, GENRE_ORDER, SORTS } from './data/movies.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');

const SORT_FNS = {
  popular: (a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating,
  rating: (a, b) => b.rating - a.rating || b.year - a.year,
  year: (a, b) => b.year - a.year || b.rating - a.rating,
  title: (a, b) => a.title.localeCompare(b.title),
  runtime: (a, b) => a.runtime - b.runtime || b.rating - a.rating,
};

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'fox-movie', movies: MOVIES.length });
  });

  app.get('/api/meta', (_req, res) => {
    const counts = new Map();
    for (const movie of MOVIES) {
      for (const genre of movie.genres) counts.set(genre, (counts.get(genre) || 0) + 1);
    }
    const genres = GENRE_ORDER.filter((name) => counts.has(name)).map((name) => ({
      name,
      count: counts.get(name),
    }));
    res.json({
      genres,
      sorts: SORTS,
      total: MOVIES.length,
      freeCount: MOVIES.filter((m) => m.free).length,
      decades: [1970, 1990, 2000, 2010, 2020],
    });
  });

  app.get('/api/featured', (_req, res) => {
    res.json({ items: MOVIES.filter((m) => m.featured) });
  });

  app.get('/api/movies', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const genre = String(req.query.genre || '').trim();
    const decade = Number(req.query.decade || 0);
    const sort = SORT_FNS[String(req.query.sort || 'popular')] ? String(req.query.sort || 'popular') : 'popular';
    const freeOnly = req.query.free === '1' || req.query.free === 'true';
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));

    let items = MOVIES.filter((movie) => {
      if (genre && !movie.genres.includes(genre)) return false;
      if (decade && (movie.year < decade || movie.year >= decade + 10)) return false;
      if (freeOnly && !movie.free) return false;
      if (q) {
        const haystack = [
          movie.title,
          movie.director,
          movie.tagline,
          movie.synopsis,
          ...movie.cast,
          ...movie.genres,
          String(movie.year),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    items = items.slice().sort(SORT_FNS[sort]);
    const total = items.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, pages);
    const start = (safePage - 1) * limit;

    res.json({
      items: items.slice(start, start + limit),
      total,
      page: safePage,
      pages,
      limit,
      query: { q, genre, decade: decade || null, sort, free: freeOnly },
    });
  });

  app.get('/api/movies/:id', (req, res) => {
    const movie = MOVIES.find((m) => m.id === req.params.id);
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found' });
    }
    const similar = MOVIES.filter((m) => m.id !== movie.id)
      .map((m) => ({
        movie: m,
        score: m.genres.filter((g) => movie.genres.includes(g)).length * 10 + m.rating,
      }))
      .filter((entry) => entry.score > 10)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.movie);
    res.json({ movie, similar });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  const hasBuild = fs.existsSync(path.join(distDir, 'index.html'));
  if (hasBuild) {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(distDir, 'index.html'));
      }
      return next();
    });
  } else {
    app.get('/', (_req, res) => {
      res
        .status(503)
        .type('text/plain')
        .send('FOX MOVIE client is not built yet. Run "npm run build" and restart.');
    });
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
