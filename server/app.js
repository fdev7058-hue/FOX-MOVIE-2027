import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MOVIES, GENRE_ORDER, SORTS } from './data/movies.js';
import { all, get, run, openUploadDir } from './db.js';
import { hashPassword, publicUser, verifyPassword } from './security.js';
import {
  clearRateLimit,
  createSession,
  destroySession,
  loginUser,
  optionalAuth,
  rateLimit,
  registerUser,
  requireAdmin,
  requireAuth,
  sameOriginGuard,
} from './auth.js';
import { tmdbStatus, defaultPalette, normalizeGenre } from './tmdb.js';
import {
  getHome,
  browseCategory,
  searchContent,
  getTitleDetail,
  localMovies,
  localSeries,
  listCategories,
  getSettings,
  getGenres,
  movieFromRow,
  episodeFromRow,
  getLibrary,
  updateLibraryItem,
  recordProgress,
  deleteHistoryEntry,
  clearProgressItem,
  profileStats,
} from './catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');

const SORT_FNS = {
  popular: (a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating,
  rating: (a, b) => b.rating - a.rating || b.year - a.year,
  year: (a, b) => b.year - a.year || b.rating - a.rating,
  title: (a, b) => a.title.localeCompare(b.title),
  runtime: (a, b) => a.runtime - b.runtime || b.rating - a.rating,
};

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ART_STYLES = ['signal', 'ember', 'eclipse', 'prism', 'horizon', 'meadow'];
const PHONE_TIME = () => new Date().toISOString();

function cleanStr(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

function cleanInt(value, fallback = 0, min = 0, max = 100000) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanNumber(value, fallback = 0, min = 0, max = 10) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  return ['1', 'true', 'on', 'yes'].includes(String(value ?? '').trim().toLowerCase());
}

function cleanList(value, maxItems = 12, maxItemLen = 40) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(',');
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const text = cleanStr(item, maxItemLen);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cleanGenres(value) {
  return cleanList(value, 12, 40).map((genre) => normalizeGenre(genre));
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'item';
}

function safeMediaUrl(value, { allowUpload = false, allowEmpty = true } = {}) {
  const text = cleanStr(value, 1000);
  if (!text) return allowEmpty ? '' : null;
  if (allowUpload && /^\/uploads\/[A-Za-z0-9._-]+$/.test(text)) return text;
  try {
    const url = new URL(text);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString();
  } catch {
    // Fall through to invalid.
  }
  return null;
}

function cleanPalette(value) {
  const base = defaultPalette();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return base;
  const out = { ...base };
  for (const key of Object.keys(base)) {
    const color = String(value[key] || '').trim();
    if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(color)) out[key] = color;
  }
  return out;
}

function publicUserFromRow(row) {
  return row ? publicUser(row) : null;
}

function cleanupItemRefs(itemId) {
  for (const table of ['favorites', 'watchlist', 'playback_progress', 'watch_history']) {
    run(`DELETE FROM ${table} WHERE item_id = ?`, [itemId]);
  }
  run("DELETE FROM watch_history WHERE series_id = ? AND item_type = 'episode'", [itemId]);
  run("DELETE FROM playback_progress WHERE series_id = ? AND item_type = 'episode'", [itemId]);
}

function validateMovieInput(body, existing = null) {
  const src = existing
    ? {
      title: body.title !== undefined ? body.title : existing.title,
      year: body.year !== undefined ? body.year : existing.year,
      genres: body.genres !== undefined ? body.genres : JSON.parse(existing.genres || '[]'),
      rating: body.rating !== undefined ? body.rating : existing.rating,
      maturity: body.maturity !== undefined ? body.maturity : existing.maturity,
      runtime: body.runtime !== undefined ? body.runtime : existing.runtime,
      director: body.director !== undefined ? body.director : existing.director,
      cast: body.cast !== undefined ? body.cast : JSON.parse(existing.cast_list || '[]'),
      tagline: body.tagline !== undefined ? body.tagline : existing.tagline,
      synopsis: body.synopsis !== undefined ? body.synopsis : existing.synopsis,
      featured: body.featured !== undefined ? body.featured : Boolean(existing.featured),
      free: body.free !== undefined ? body.free : Boolean(existing.free),
      videoUrl: body.videoUrl !== undefined ? body.videoUrl : existing.video_url,
      posterUrl: body.posterUrl !== undefined ? body.posterUrl : existing.poster_url,
      backdropUrl: body.backdropUrl !== undefined ? body.backdropUrl : existing.backdrop_url,
      art: body.art !== undefined ? body.art : existing.art,
      palette: body.palette !== undefined ? body.palette : JSON.parse(existing.palette || '{}'),
      trending: body.trending !== undefined ? body.trending : Boolean(existing.trending),
    }
    : {
      title: body.title,
      year: body.year,
      genres: body.genres,
      rating: body.rating,
      maturity: body.maturity,
      runtime: body.runtime,
      director: body.director,
      cast: body.cast,
      tagline: body.tagline,
      synopsis: body.synopsis,
      featured: body.featured,
      free: body.free,
      videoUrl: body.videoUrl,
      posterUrl: body.posterUrl ?? body.poster_url,
      backdropUrl: body.backdropUrl ?? body.backdrop_url,
      art: body.art,
      palette: body.palette,
      trending: body.trending,
    };

  const title = cleanStr(src.title, 200);
  if (title.length < 1) return { error: 'Title is required' };
  const year = cleanInt(src.year, new Date().getFullYear(), 1888, 2100);
  const rating = cleanNumber(src.rating, 7, 0, 10);
  const runtime = cleanInt(src.runtime, 0, 0, 600);
  const maturity = cleanStr(src.maturity, 12);
  const videoUrl = safeMediaUrl(src.videoUrl, { allowUpload: false });
  if (videoUrl === null) return { error: 'Video URL must be a valid http(s) link' };
  const posterUrl = safeMediaUrl(src.posterUrl, { allowUpload: true });
  if (posterUrl === null) return { error: 'Poster URL must be a valid http(s) link or uploaded image' };
  const backdropUrl = safeMediaUrl(src.backdropUrl, { allowUpload: true });
  if (backdropUrl === null) return { error: 'Backdrop URL must be a valid http(s) link or uploaded image' };
  const art = ART_STYLES.includes(String(src.art)) ? String(src.art) : 'signal';
  return {
    values: {
      title,
      year,
      genres: JSON.stringify(cleanGenres(src.genres)),
      rating,
      maturity,
      runtime,
      director: cleanStr(src.director, 100),
      cast: JSON.stringify(cleanList(src.cast, 20, 60)),
      tagline: cleanStr(src.tagline, 160),
      synopsis: cleanStr(src.synopsis, 4000),
      featured: cleanBool(src.featured) ? 1 : 0,
      free: cleanBool(src.free) ? 1 : 0,
      video_url: videoUrl || null,
      poster_url: posterUrl || null,
      backdrop_url: backdropUrl || null,
      art,
      palette: JSON.stringify(cleanPalette(src.palette)),
      trending: cleanBool(src.trending) ? 1 : 0,
    },
  };
}

function validateSeriesInput(body, existing = null) {
  const src = existing
    ? {
      title: body.title !== undefined ? body.title : existing.title,
      year: body.year !== undefined ? body.year : existing.year,
      genres: body.genres !== undefined ? body.genres : JSON.parse(existing.genres || '[]'),
      rating: body.rating !== undefined ? body.rating : existing.rating,
      maturity: body.maturity !== undefined ? body.maturity : existing.maturity,
      overview: body.overview !== undefined ? body.overview : existing.overview,
      tagline: body.tagline !== undefined ? body.tagline : existing.tagline,
      director: body.director !== undefined ? body.director : existing.director,
      cast: body.cast !== undefined ? body.cast : JSON.parse(existing.cast_list || '[]'),
      featured: body.featured !== undefined ? body.featured : Boolean(existing.featured),
      trending: body.trending !== undefined ? body.trending : Boolean(existing.trending),
      posterUrl: body.posterUrl !== undefined ? body.posterUrl : existing.poster_url,
      backdropUrl: body.backdropUrl !== undefined ? body.backdropUrl : existing.backdrop_url,
      art: body.art !== undefined ? body.art : existing.art,
      palette: body.palette !== undefined ? body.palette : JSON.parse(existing.palette || '{}'),
    }
    : {
      title: body.title,
      year: body.year,
      genres: body.genres,
      rating: body.rating,
      maturity: body.maturity,
      overview: body.overview,
      tagline: body.tagline,
      director: body.director,
      cast: body.cast,
      featured: body.featured,
      trending: body.trending,
      posterUrl: body.posterUrl ?? body.poster_url,
      backdropUrl: body.backdropUrl ?? body.backdrop_url,
      art: body.art,
      palette: body.palette,
    };

  const title = cleanStr(src.title, 200);
  if (title.length < 1) return { error: 'Title is required' };
  const posterUrl = safeMediaUrl(src.posterUrl, { allowUpload: true });
  if (posterUrl === null) return { error: 'Poster URL must be a valid http(s) link or uploaded image' };
  const backdropUrl = safeMediaUrl(src.backdropUrl, { allowUpload: true });
  if (backdropUrl === null) return { error: 'Backdrop URL must be a valid http(s) link or uploaded image' };
  const art = ART_STYLES.includes(String(src.art)) ? String(src.art) : 'ember';
  return {
    values: {
      title,
      year: cleanInt(src.year, new Date().getFullYear(), 1888, 2100),
      genres: JSON.stringify(cleanGenres(src.genres)),
      rating: cleanNumber(src.rating, 7, 0, 10),
      maturity: cleanStr(src.maturity, 12),
      overview: cleanStr(src.overview, 4000),
      tagline: cleanStr(src.tagline, 160),
      director: cleanStr(src.director, 100),
      cast_list: JSON.stringify(cleanList(src.cast, 20, 60)),
      featured: cleanBool(src.featured) ? 1 : 0,
      trending: cleanBool(src.trending) ? 1 : 0,
      poster_url: posterUrl || null,
      backdrop_url: backdropUrl || null,
      art,
      palette: JSON.stringify(cleanPalette(src.palette)),
    },
  };
}

function validateEpisodeInput(body, existing = null, seasonId = null) {
  const src = existing
    ? {
      episodeNumber: body.episodeNumber !== undefined ? body.episodeNumber : existing.episode_number,
      title: body.title !== undefined ? body.title : existing.title,
      overview: body.overview !== undefined ? body.overview : existing.overview,
      runtime: body.runtime !== undefined ? body.runtime : existing.runtime,
      airDate: body.airDate !== undefined ? body.airDate : existing.air_date,
      stillUrl: body.stillUrl !== undefined ? body.stillUrl : existing.still_url,
      videoUrl: body.videoUrl !== undefined ? body.videoUrl : existing.video_url,
      subtitles: body.subtitles !== undefined ? body.subtitles : JSON.parse(existing.subtitles || '[]'),
      free: body.free !== undefined ? body.free : Boolean(existing.free),
      art: body.art !== undefined ? body.art : existing.art,
      palette: body.palette !== undefined ? body.palette : JSON.parse(existing.palette || '{}'),
    }
    : {
      episodeNumber: body.episodeNumber,
      title: body.title,
      overview: body.overview,
      runtime: body.runtime,
      airDate: body.airDate,
      stillUrl: body.stillUrl ?? body.still_url,
      videoUrl: body.videoUrl ?? body.video_url,
      subtitles: body.subtitles,
      free: body.free,
      art: body.art,
      palette: body.palette,
    };
  const title = cleanStr(src.title, 200);
  if (title.length < 1) return { error: 'Episode title is required' };
  const episodeNumber = cleanInt(src.episodeNumber, 0, 1, 999);
  if (episodeNumber < 1) return { error: 'Episode number must be 1 or greater' };
  const videoUrl = safeMediaUrl(src.videoUrl, { allowUpload: false });
  if (videoUrl === null) return { error: 'Video URL must be a valid http(s) link' };
  const stillUrl = safeMediaUrl(src.stillUrl, { allowUpload: true });
  if (stillUrl === null) return { error: 'Still URL must be a valid http(s) link or uploaded image' };
  let subtitles = [];
  if (Array.isArray(src.subtitles)) {
    subtitles = src.subtitles
      .slice(0, 10)
      .map((entry) => {
        const label = cleanStr(entry?.label || entry?.lang || 'Subtitles', 40);
        const srcUrl = safeMediaUrl(entry?.src || entry?.url, { allowUpload: false });
        return srcUrl ? { label: label || 'Subtitles', src: srcUrl } : null;
      })
      .filter(Boolean);
  }
  if (src.airDate !== undefined && src.airDate !== null && String(src.airDate).trim()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(src.airDate).trim())) return { error: 'Air date must be YYYY-MM-DD' };
  }
  const art = ART_STYLES.includes(String(src.art)) ? String(src.art) : 'signal';
  return {
    values: {
      episode_number: episodeNumber,
      title,
      overview: cleanStr(src.overview, 2000),
      runtime: cleanInt(src.runtime, 0, 0, 600),
      air_date: cleanStr(src.airDate, 10) || null,
      still_url: stillUrl || null,
      video_url: videoUrl || null,
      subtitles: JSON.stringify(subtitles),
      free: cleanBool(src.free) || Boolean(videoUrl) ? 1 : 0,
      art,
      palette: JSON.stringify(cleanPalette(src.palette)),
      season_id: seasonId,
    },
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));
  app.use(sameOriginGuard);
  app.use(optionalAuth);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; frame-src https://www.youtube.com https://www.youtube-nocookie.com; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'",
    );
    next();
  });

  const uploadDir = openUploadDir();
  app.use('/uploads', express.static(uploadDir, { maxAge: '7d', index: false, dotfiles: 'deny' }));

  // ---------- Health, meta & legacy endpoints ----------
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'fox-movie',
      movies: localMovies().length,
      series: localSeries().length,
      tmdbConfigured: tmdbStatus().configured,
    });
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
        ].join(' ').toLowerCase();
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
    if (!movie) return res.status(404).json({ error: 'Movie not found' });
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

  // ---------- Public catalog ----------
  app.get('/api/home', wrap(async (req, res) => {
    res.json(await getHome(req.user));
  }));

  app.get('/api/categories', (_req, res) => {
    res.json({ categories: listCategories(true), genres: getGenres(), tmdb: tmdbStatus() });
  });

  app.get('/api/browse', wrap(async (req, res) => {
    const slug = cleanStr(req.query.slug || req.query.category, 60).toLowerCase();
    if (!slug) return res.status(400).json({ error: 'Category slug is required' });
    const result = await browseCategory(slug, {
      page: req.query.page,
      limit: req.query.limit,
      genre: req.query.genre,
      user: req.user,
    });
    if (!result) return res.status(404).json({ error: 'Category not found' });
    return res.json(result);
  }));

  app.get('/api/search', wrap(async (req, res) => {
    res.json(await searchContent({
      q: req.query.q,
      type: req.query.type,
      genre: req.query.genre,
      page: req.query.page,
    }));
  }));

  app.get('/api/titles/:type/:id', wrap(async (req, res) => {
    const type = cleanStr(req.params.type, 12).toLowerCase();
    if (!['movie', 'series', 'tv'].includes(type)) return res.status(400).json({ error: 'Type must be movie or series' });
    const result = await getTitleDetail(type, req.params.id, { season: req.query.season });
    return res.json(result);
  }));

  // ---------- Auth & profile ----------
  app.post('/api/auth/register', (req, res) => {
    const body = req.body || {};
    const result = registerUser({
      username: body.username,
      email: body.email,
      password: body.password,
      displayName: body.displayName,
    });
    if (result.error) return res.status(400).json({ error: result.error });
    createSession(req, res, result.user.id);
    return res.status(201).json({ user: result.user });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body || {};
    const identifier = cleanStr(body.identifier ?? body.username ?? body.email, 120);
    const limiterKey = `login:${req.ip || 'unknown'}:${identifier.toLowerCase()}`;
    if (!rateLimit(limiterKey, 12, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
    }
    const result = loginUser({ identifier, password: body.password });
    if (result.error) return res.status(401).json({ error: result.error });
    clearRateLimit(limiterKey);
    createSession(req, res, result.user.id);
    return res.json({ user: result.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'Not signed in' });
    return res.json({ user: req.user, stats: profileStats(req.user.id), tmdb: tmdbStatus() });
  });

  app.patch('/api/auth/profile', requireAuth, (req, res) => {
    const body = req.body || {};
    const row = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!row) return res.status(404).json({ error: 'Account not found' });
    const displayName = body.displayName !== undefined ? cleanStr(body.displayName, 60) : row.display_name;
    if (!displayName) return res.status(400).json({ error: 'Display name cannot be empty' });
    let hash = row.password_hash;
    let salt = row.password_salt;
    if (body.newPassword) {
      const newPassword = String(body.newPassword);
      if (newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({ error: 'New password must be 8-128 characters' });
      }
      if (!verifyPassword(String(body.currentPassword || ''), row.password_hash, row.password_salt)) {
        return res.status(400).json({ error: 'Current password is incorrect' });
      }
      const next = hashPassword(newPassword);
      hash = next.hash;
      salt = next.salt;
    }
    run('UPDATE users SET display_name = ?, password_hash = ?, password_salt = ? WHERE id = ?', [displayName, hash, salt, row.id]);
    if (body.newPassword) {
      run('DELETE FROM sessions WHERE user_id = ? AND id != ?', [row.id, req.sessionId || 0]);
    }
    const updated = get('SELECT * FROM users WHERE id = ?', [row.id]);
    return res.json({ user: publicUserFromRow(updated), stats: profileStats(row.id) });
  });

  // ---------- Personal library ----------
  app.get('/api/library', requireAuth, (req, res) => {
    res.json(getLibrary(req.user.id));
  });

  app.post('/api/library/:kind', requireAuth, (req, res) => {
    const kind = cleanStr(req.params.kind, 20).toLowerCase();
    const result = updateLibraryItem(req.user.id, kind, req.body || {});
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json(result);
  });

  app.delete('/api/library/:kind/:itemType/:itemId', requireAuth, (req, res) => {
    const kind = cleanStr(req.params.kind, 20).toLowerCase();
    const result = updateLibraryItem(req.user.id, kind, {
      itemType: req.params.itemType,
      itemId: req.params.itemId,
      action: 'remove',
    });
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json(result);
  });

  app.post('/api/progress', requireAuth, (req, res) => {
    const result = recordProgress(req.user.id, req.body || {});
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json(result);
  });

  app.delete('/api/progress', requireAuth, (req, res) => {
    const itemType = cleanStr(req.query.itemType || req.body?.itemType, 20);
    const itemId = cleanStr(req.query.itemId || req.body?.itemId, 140);
    res.json(clearProgressItem(req.user.id, itemType, itemId));
  });

  app.delete('/api/history/:id', requireAuth, (req, res) => {
    res.json(deleteHistoryEntry(req.user.id, req.params.id));
  });

  // ---------- Admin ----------
  const adminOnly = [requireAuth, requireAdmin];

  app.get('/api/admin/stats', ...adminOnly, (_req, res) => {
    const count = (sql) => get(sql)?.c || 0;
    res.json({
      movies: count('SELECT COUNT(*) AS c FROM movies'),
      series: count('SELECT COUNT(*) AS c FROM series'),
      seasons: count('SELECT COUNT(*) AS c FROM seasons'),
      episodes: count('SELECT COUNT(*) AS c FROM episodes'),
      users: count('SELECT COUNT(*) AS c FROM users'),
      admins: count("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"),
      playableMovies: count('SELECT COUNT(*) AS c FROM movies WHERE video_url IS NOT NULL AND video_url != \'\''),
      categories: count('SELECT COUNT(*) AS c FROM categories'),
      favorites: count('SELECT COUNT(*) AS c FROM favorites'),
      watchHistory: count('SELECT COUNT(*) AS c FROM watch_history'),
      progress: count('SELECT COUNT(*) AS c FROM playback_progress'),
      tmdb: tmdbStatus(),
    });
  });

  app.get('/api/admin/movies', ...adminOnly, (_req, res) => {
    res.json({ items: localMovies() });
  });

  app.post('/api/admin/movies', ...adminOnly, (req, res) => {
    const validated = validateMovieInput(req.body || {});
    if (validated.error) return res.status(400).json({ error: validated.error });
    const base = `admin-${slugify(validated.values.title)}`;
    let id = base;
    let suffix = 0;
    while (get('SELECT id FROM movies WHERE id = ?', [id])) {
      suffix += 1;
      id = `${base}-${suffix + 1}`;
    }
    const now = PHONE_TIME();
    const v = validated.values;
    run(
      `INSERT INTO movies
        (id, title, year, genres, rating, maturity, runtime, director, cast_list, tagline, synopsis, featured, free, video_url, poster_url, backdrop_url, art, palette, source, tmdb_id, trending, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', NULL, ?, ?, ?)`,
      [
        id, v.title, v.year, v.genres, v.rating, v.maturity, v.runtime, v.director, v.cast, v.tagline, v.synopsis,
        v.featured, v.free, v.video_url, v.poster_url, v.backdrop_url, v.art, v.palette, v.trending, now, now,
      ],
    );
    return res.status(201).json({ item: movieFromRow(get('SELECT * FROM movies WHERE id = ?', [id])) });
  });

  app.patch('/api/admin/movies/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Movie not found' });
    const validated = validateMovieInput(req.body || {}, existing);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const v = validated.values;
    run(
      `UPDATE movies SET title = ?, year = ?, genres = ?, rating = ?, maturity = ?, runtime = ?, director = ?,
        cast_list = ?, tagline = ?, synopsis = ?, featured = ?, free = ?, video_url = ?, poster_url = ?, backdrop_url = ?,
        art = ?, palette = ?, trending = ?, updated_at = ? WHERE id = ?`,
      [
        v.title, v.year, v.genres, v.rating, v.maturity, v.runtime, v.director, v.cast, v.tagline, v.synopsis,
        v.featured, v.free, v.video_url, v.poster_url, v.backdrop_url, v.art, v.palette, v.trending, PHONE_TIME(), existing.id,
      ],
    );
    return res.json({ item: movieFromRow(get('SELECT * FROM movies WHERE id = ?', [existing.id])) });
  });

  app.delete('/api/admin/movies/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM movies WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Movie not found' });
    run('DELETE FROM movies WHERE id = ?', [existing.id]);
    cleanupItemRefs(existing.id);
    res.json({ ok: true });
  });

  app.get('/api/admin/series', ...adminOnly, (_req, res) => {
    const items = localSeries().map((series) => ({
      ...series,
      seasonsCount: get('SELECT COUNT(*) AS c FROM seasons WHERE series_id = ?', [series.id])?.c || 0,
      episodesCount: get('SELECT COUNT(*) AS c FROM episodes WHERE series_id = ?', [series.id])?.c || 0,
    }));
    res.json({ items });
  });

  app.get('/api/admin/series/:id', ...adminOnly, (req, res) => {
    const series = localSeries().find((item) => item.id === req.params.id);
    if (!series) return res.status(404).json({ error: 'Series not found' });
    const seasons = all('SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number', [series.id]).map((season) => ({
      id: season.id,
      seriesId: season.series_id,
      seasonNumber: season.season_number,
      name: season.name || `Season ${season.season_number}`,
      airYear: season.air_year || null,
      overview: season.overview || '',
      poster_url: season.poster_url || null,
      episodes: all(
        'SELECT e.*, s.season_number FROM episodes e JOIN seasons s ON s.id = e.season_id WHERE e.season_id = ? ORDER BY e.episode_number',
        [season.id],
      ).map((row) => episodeFromRow(row, series.title)),
    }));
    res.json({ item: series, seasons });
  });

  app.post('/api/admin/series', ...adminOnly, (req, res) => {
    const validated = validateSeriesInput(req.body || {});
    if (validated.error) return res.status(400).json({ error: validated.error });
    const base = `admin-${slugify(validated.values.title)}`;
    let id = base;
    let suffix = 0;
    while (get('SELECT id FROM series WHERE id = ?', [id])) {
      suffix += 1;
      id = `${base}-${suffix + 1}`;
    }
    const now = PHONE_TIME();
    const v = validated.values;
    run(
      `INSERT INTO series
        (id, title, year, genres, rating, maturity, overview, tagline, director, cast_list, featured, poster_url, backdrop_url, art, palette, source, tmdb_id, trending, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', NULL, ?, ?, ?)`,
      [
        id, v.title, v.year, v.genres, v.rating, v.maturity, v.overview, v.tagline, v.director, v.cast_list,
        v.featured, v.poster_url, v.backdrop_url, v.art, v.palette, v.trending, now, now,
      ],
    );
    const series = localSeries().find((item) => item.id === id);
    return res.status(201).json({ item: series });
  });

  app.patch('/api/admin/series/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM series WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Series not found' });
    const validated = validateSeriesInput(req.body || {}, existing);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const v = validated.values;
    run(
      `UPDATE series SET title = ?, year = ?, genres = ?, rating = ?, maturity = ?, overview = ?, tagline = ?,
        director = ?, cast_list = ?, featured = ?, poster_url = ?, backdrop_url = ?, art = ?, palette = ?,
        trending = ?, updated_at = ? WHERE id = ?`,
      [
        v.title, v.year, v.genres, v.rating, v.maturity, v.overview, v.tagline, v.director, v.cast_list, v.featured,
        v.poster_url, v.backdrop_url, v.art, v.palette, v.trending, PHONE_TIME(), existing.id,
      ],
    );
    return res.json({ item: localSeries().find((item) => item.id === existing.id) });
  });

  app.delete('/api/admin/series/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM series WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Series not found' });
    run('DELETE FROM episodes WHERE series_id = ?', [existing.id]);
    run('DELETE FROM seasons WHERE series_id = ?', [existing.id]);
    run('DELETE FROM series WHERE id = ?', [existing.id]);
    cleanupItemRefs(existing.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/series/:id/seasons', ...adminOnly, (req, res) => {
    const series = get('SELECT * FROM series WHERE id = ?', [req.params.id]);
    if (!series) return res.status(404).json({ error: 'Series not found' });
    const seasonNumber = cleanInt(req.body?.seasonNumber, 0, 0, 100);
    if (seasonNumber < 0) return res.status(400).json({ error: 'Season number must be 0 or greater' });
    if (get('SELECT id FROM seasons WHERE series_id = ? AND season_number = ?', [series.id, seasonNumber])) {
      return res.status(409).json({ error: `Season ${seasonNumber} already exists for this series` });
    }
    const id = `admin-${series.id}-s${seasonNumber}-${crypto.randomBytes(3).toString('hex')}`;
    const posterUrl = safeMediaUrl(req.body?.posterUrl, { allowUpload: true });
    if (posterUrl === null) return res.status(400).json({ error: 'Poster URL must be a valid http(s) link or uploaded image' });
    run(
      'INSERT INTO seasons (id, series_id, season_number, name, air_year, overview, poster_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        id, series.id, seasonNumber, cleanStr(req.body?.name, 80) || `Season ${seasonNumber}`,
        req.body?.airYear ? cleanInt(req.body.airYear, null, 1888, 2100) : null,
        cleanStr(req.body?.overview, 2000), posterUrl || null,
      ],
    );
    const season = get('SELECT * FROM seasons WHERE id = ?', [id]);
    return res.status(201).json({
      season: {
        id: season.id, seriesId: season.series_id, seasonNumber: season.season_number, name: season.name,
        airYear: season.air_year, overview: season.overview, poster_url: season.poster_url, episodes: [],
      },
    });
  });

  app.patch('/api/admin/seasons/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Season not found' });
    const body = req.body || {};
    const posterUrl = body.posterUrl !== undefined ? safeMediaUrl(body.posterUrl, { allowUpload: true }) : existing.poster_url;
    if (posterUrl === null) return res.status(400).json({ error: 'Poster URL must be a valid http(s) link or uploaded image' });
    const name = body.name !== undefined ? cleanStr(body.name, 80) : existing.name;
    const overview = body.overview !== undefined ? cleanStr(body.overview, 2000) : existing.overview;
    const airYear = body.airYear !== undefined
      ? (body.airYear ? cleanInt(body.airYear, null, 1888, 2100) : null)
      : existing.air_year;
    run('UPDATE seasons SET name = ?, air_year = ?, overview = ?, poster_url = ? WHERE id = ?', [
      name || `Season ${existing.season_number}`, airYear, overview, posterUrl || null, existing.id,
    ]);
    const season = get('SELECT * FROM seasons WHERE id = ?', [existing.id]);
    return res.json({ season: { ...season, seriesId: season.series_id, seasonNumber: season.season_number } });
  });

  app.delete('/api/admin/seasons/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Season not found' });
    run('DELETE FROM episodes WHERE season_id = ?', [existing.id]);
    run('DELETE FROM seasons WHERE id = ?', [existing.id]);
    res.json({ ok: true });
  });

  app.post('/api/admin/seasons/:id/episodes', ...adminOnly, (req, res) => {
    const season = get('SELECT * FROM seasons WHERE id = ?', [req.params.id]);
    if (!season) return res.status(404).json({ error: 'Season not found' });
    const validated = validateEpisodeInput(req.body || {}, null, season.id);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const v = validated.values;
    if (get('SELECT id FROM episodes WHERE season_id = ? AND episode_number = ?', [season.id, v.episode_number])) {
      return res.status(409).json({ error: `Episode ${v.episode_number} already exists in this season` });
    }
    const id = `admin-${season.id}-e${v.episode_number}-${crypto.randomBytes(3).toString('hex')}`;
    run(
      `INSERT INTO episodes
        (id, series_id, season_id, episode_number, title, overview, runtime, air_date, still_url, video_url, subtitles, art, palette, free, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?)`,
      [
        id, season.series_id, season.id, v.episode_number, v.title, v.overview, v.runtime, v.air_date, v.still_url,
        v.video_url, v.subtitles, v.art, v.palette, v.free, PHONE_TIME(),
      ],
    );
    const row = get(
      'SELECT e.*, s.season_number FROM episodes e JOIN seasons s ON s.id = e.season_id WHERE e.id = ?',
      [id],
    );
    const series = get('SELECT title FROM series WHERE id = ?', [season.series_id]);
    return res.status(201).json({ episode: episodeFromRow(row, series?.title || '') });
  });

  app.patch('/api/admin/episodes/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM episodes WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Episode not found' });
    const validated = validateEpisodeInput(req.body || {}, existing);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const v = validated.values;
    const clash = get(
      'SELECT id FROM episodes WHERE season_id = ? AND episode_number = ? AND id != ?',
      [existing.season_id, v.episode_number, existing.id],
    );
    if (clash) return res.status(409).json({ error: `Episode ${v.episode_number} already exists in this season` });
    run(
      `UPDATE episodes SET episode_number = ?, title = ?, overview = ?, runtime = ?, air_date = ?, still_url = ?,
        video_url = ?, subtitles = ?, art = ?, palette = ?, free = ? WHERE id = ?`,
      [
        v.episode_number, v.title, v.overview, v.runtime, v.air_date, v.still_url, v.video_url, v.subtitles,
        v.art, v.palette, v.free, existing.id,
      ],
    );
    const row = get(
      'SELECT e.*, s.season_number FROM episodes e JOIN seasons s ON s.id = e.season_id WHERE e.id = ?',
      [existing.id],
    );
    const series = get('SELECT title FROM series WHERE id = ?', [existing.series_id]);
    return res.json({ episode: episodeFromRow(row, series?.title || '') });
  });

  app.delete('/api/admin/episodes/:id', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM episodes WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Episode not found' });
    run('DELETE FROM episodes WHERE id = ?', [existing.id]);
    cleanupItemRefs(existing.id);
    res.json({ ok: true });
  });

  app.get('/api/admin/categories', ...adminOnly, (_req, res) => {
    res.json({ items: listCategories(false) });
  });

  app.post('/api/admin/categories', ...adminOnly, (req, res) => {
    const body = req.body || {};
    const slug = cleanStr(body.slug, 30).toLowerCase();
    const name = cleanStr(body.name, 40);
    if (!/^[a-z0-9-]{2,30}$/.test(slug)) return res.status(400).json({ error: 'Slug must be 2-30 lowercase letters, numbers or hyphens' });
    if (name.length < 2) return res.status(400).json({ error: 'Category name is required' });
    if (get('SELECT slug FROM categories WHERE slug = ?', [slug])) return res.status(409).json({ error: 'Category slug already exists' });
    const contentType = ['movie', 'series', 'mixed'].includes(body.contentType) ? body.contentType : 'mixed';
    run(
      'INSERT INTO categories (slug, name, description, sort_order, active, genre, content_type, core) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
      [slug, name, cleanStr(body.description, 200), cleanInt(body.sortOrder, 50, 0, 999), cleanBool(body.active ?? true) ? 1 : 0, cleanStr(body.genre, 40), contentType],
    );
    return res.status(201).json({ category: listCategories(false).find((item) => item.slug === slug) });
  });

  app.patch('/api/admin/categories/:slug', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM categories WHERE slug = ?', [req.params.slug]);
    if (!existing) return res.status(404).json({ error: 'Category not found' });
    const body = req.body || {};
    const name = body.name !== undefined ? cleanStr(body.name, 40) : existing.name;
    if (name.length < 2) return res.status(400).json({ error: 'Category name is required' });
    if (existing.core) {
      run('UPDATE categories SET name = ?, description = ?, sort_order = ? WHERE slug = ?', [
        name, body.description !== undefined ? cleanStr(body.description, 200) : existing.description,
        body.sortOrder !== undefined ? cleanInt(body.sortOrder, existing.sort_order, 0, 999) : existing.sort_order, existing.slug,
      ]);
    } else {
      const contentType = body.contentType !== undefined
        ? (['movie', 'series', 'mixed'].includes(body.contentType) ? body.contentType : existing.content_type)
        : existing.content_type;
      run(
        'UPDATE categories SET name = ?, description = ?, sort_order = ?, active = ?, genre = ?, content_type = ? WHERE slug = ?',
        [
          name, body.description !== undefined ? cleanStr(body.description, 200) : existing.description,
          body.sortOrder !== undefined ? cleanInt(body.sortOrder, existing.sort_order, 0, 999) : existing.sort_order,
          body.active !== undefined ? (cleanBool(body.active) ? 1 : 0) : existing.active,
          body.genre !== undefined ? cleanStr(body.genre, 40) : existing.genre,
          contentType, existing.slug,
        ],
      );
    }
    return res.json({ category: listCategories(false).find((item) => item.slug === existing.slug) });
  });

  app.delete('/api/admin/categories/:slug', ...adminOnly, (req, res) => {
    const existing = get('SELECT * FROM categories WHERE slug = ?', [req.params.slug]);
    if (!existing) return res.status(404).json({ error: 'Category not found' });
    if (existing.core) return res.status(400).json({ error: 'Built-in categories cannot be deleted' });
    run('DELETE FROM categories WHERE slug = ?', [existing.slug]);
    res.json({ ok: true });
  });

  app.get('/api/admin/settings', ...adminOnly, (_req, res) => {
    res.json({ ...getSettings(), tmdb: tmdbStatus() });
  });

  app.patch('/api/admin/settings', ...adminOnly, (req, res) => {
    const body = req.body || {};
    const current = getSettings();
    const siteNotice = body.siteNotice !== undefined ? cleanStr(body.siteNotice, 300) : current.siteNotice;
    const featuredLimit = body.featuredLimit !== undefined ? cleanInt(body.featuredLimit, current.featuredLimit, 3, 20) : current.featuredLimit;
    run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ['site_notice', siteNotice]);
    run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ['featured_limit', String(featuredLimit)]);
    res.json(getSettings());
  });

  app.get('/api/admin/users', ...adminOnly, (_req, res) => {
    const rows = all('SELECT * FROM users ORDER BY created_at DESC LIMIT 500');
    res.json({
      items: rows.map((row) => ({
        ...publicUserFromRow(row),
        favorites: get('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?', [row.id])?.c || 0,
        watchlist: get('SELECT COUNT(*) AS c FROM watchlist WHERE user_id = ?', [row.id])?.c || 0,
        history: get('SELECT COUNT(*) AS c FROM watch_history WHERE user_id = ?', [row.id])?.c || 0,
      })),
    });
  });

  app.patch('/api/admin/users/:id', ...adminOnly, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const target = get('SELECT * FROM users WHERE id = ?', [id]);
    if (!target) return res.status(404).json({ error: 'User not found' });
    const role = req.body?.role;
    if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Role must be user or admin' });
    if (target.id === req.user.id && role !== 'admin') return res.status(400).json({ error: 'You cannot remove your own administrator access' });
    if (target.role === 'admin' && role === 'user') {
      const admins = get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'")?.c || 0;
      if (admins <= 1) return res.status(400).json({ error: 'At least one administrator is required' });
    }
    run('UPDATE users SET role = ? WHERE id = ?', [role, target.id]);
    if (role === 'user') run('DELETE FROM sessions WHERE user_id = ?', [target.id]);
    return res.json({ user: publicUserFromRow(get('SELECT * FROM users WHERE id = ?', [target.id])) });
  });

  app.delete('/api/admin/users/:id', ...adminOnly, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const target = get('SELECT * FROM users WHERE id = ?', [id]);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account here' });
    for (const table of ['sessions', 'favorites', 'watchlist', 'playback_progress', 'watch_history', 'user_ratings']) {
      run(`DELETE FROM ${table} WHERE user_id = ?`, [target.id]);
    }
    run('DELETE FROM users WHERE id = ?', [target.id]);
    res.json({ ok: true });
  });

  // ---------- Authorized image uploads (admin) ----------
  app.post('/api/admin/uploads', ...adminOnly, (req, res) => {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (!match) return res.status(400).json({ error: 'Upload a PNG, JPEG or WebP image' });
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 4 * 1024 * 1024) {
      return res.status(413).json({ error: 'Image must be between 1 byte and 4 MB' });
    }
    const mime = match[1].toLowerCase();
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isWebp = buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if ((mime === 'png' && !isPng) || ((mime === 'jpeg' || mime === 'jpg') && !isJpeg) || (mime === 'webp' && !isWebp)) {
      return res.status(400).json({ error: 'Image content does not match its declared format' });
    }
    const ext = mime === 'png' ? 'png' : mime === 'webp' ? 'webp' : 'jpg';
    const filename = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadDir, filename), buffer);
    return res.status(201).json({ url: `/uploads/${filename}` });
  });

  // ---------- Unknown API & SPA ----------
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
      res.status(503).type('text/plain').send('FOX MOVIE client is not built yet. Run "npm run build" and restart.');
    });
  }

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request body' });
    const status = Number(err?.status) || 500;
    if (status >= 500) console.error(err);
    return res.status(status).json({ error: status >= 500 && !err?.status ? 'Internal server error' : (err?.message || 'Internal server error') });
  });

  return app;
}
