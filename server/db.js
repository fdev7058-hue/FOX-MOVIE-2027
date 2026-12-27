import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { MOVIES } from './data/movies.js';
import { hashPassword } from './security.js';

const require = createRequire(import.meta.url);
const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
const SQL = await initSqlJs({ locateFile: () => wasmPath });

const memoryMode = !process.env.DATABASE_PATH || process.env.DATABASE_PATH === ':memory:';
const envDataDir = process.env.DATA_DIR || (memoryMode ? path.join(os.tmpdir(), 'fox-movie-data') : path.resolve(process.cwd(), '.data'));
const dbPath = memoryMode ? ':memory:' : path.resolve(process.env.DATABASE_PATH || path.join(envDataDir, 'fox-movie.db'));

let db;
let saveScheduled = false;

function loadDatabase() {
  if (memoryMode) return new SQL.Database();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  if (fs.existsSync(dbPath)) {
    try {
      return new SQL.Database(fs.readFileSync(dbPath));
    } catch (error) {
      console.error('FOX MOVIE database could not be read, starting fresh:', error.message);
    }
  }
  return new SQL.Database();
}

db = loadDatabase();

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS movies (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  year INTEGER NOT NULL DEFAULT 0,
  genres TEXT NOT NULL DEFAULT '[]',
  rating REAL NOT NULL DEFAULT 0,
  maturity TEXT NOT NULL DEFAULT '',
  runtime INTEGER NOT NULL DEFAULT 0,
  director TEXT NOT NULL DEFAULT '',
  cast_list TEXT NOT NULL DEFAULT '[]',
  tagline TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  free INTEGER NOT NULL DEFAULT 0,
  video_url TEXT,
  poster_url TEXT,
  backdrop_url TEXT,
  art TEXT NOT NULL DEFAULT 'signal',
  palette TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'local',
  tmdb_id TEXT,
  trending INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS series (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  year INTEGER NOT NULL DEFAULT 0,
  genres TEXT NOT NULL DEFAULT '[]',
  rating REAL NOT NULL DEFAULT 0,
  maturity TEXT NOT NULL DEFAULT '',
  overview TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  director TEXT NOT NULL DEFAULT '',
  cast_list TEXT NOT NULL DEFAULT '[]',
  featured INTEGER NOT NULL DEFAULT 0,
  poster_url TEXT,
  backdrop_url TEXT,
  art TEXT NOT NULL DEFAULT 'ember',
  palette TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'local',
  tmdb_id TEXT,
  trending INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seasons (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  air_year INTEGER,
  overview TEXT NOT NULL DEFAULT '',
  poster_url TEXT
);
CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  episode_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  overview TEXT NOT NULL DEFAULT '',
  runtime INTEGER NOT NULL DEFAULT 0,
  air_date TEXT,
  still_url TEXT,
  video_url TEXT,
  subtitles TEXT NOT NULL DEFAULT '[]',
  art TEXT NOT NULL DEFAULT 'signal',
  palette TEXT NOT NULL DEFAULT '{}',
  free INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  genre TEXT NOT NULL DEFAULT '',
  content_type TEXT NOT NULL DEFAULT 'mixed',
  core INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  snapshot TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS watchlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  snapshot TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS user_ratings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS watch_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  series_id TEXT,
  episode_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  episode_title TEXT NOT NULL DEFAULT '',
  snapshot TEXT NOT NULL DEFAULT '{}',
  watched_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS playback_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  series_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  episode_title TEXT NOT NULL DEFAULT '',
  snapshot TEXT NOT NULL DEFAULT '{}',
  seconds REAL NOT NULL DEFAULT 0,
  duration REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_type, item_id)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS tmdb_cache (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_seasons_series ON seasons(series_id, season_number);
CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(series_id, season_id, episode_number);
CREATE INDEX IF NOT EXISTS idx_history_user ON watch_history(user_id, watched_at DESC);
CREATE INDEX IF NOT EXISTS idx_progress_user ON playback_progress(user_id, updated_at DESC);
`;

db.exec(SCHEMA);
if (!memoryMode) db.exec('PRAGMA foreign_keys = ON;');

function bindParams(params = []) {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });
}

function rawRun(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    const bound = bindParams(params);
    if (bound.length) stmt.bind(bound);
    stmt.step();
  } finally {
    stmt.free();
  }
  const changes = db.getRowsModified();
  let lastInsertRowid = 0;
  try {
    const row = rawGet('SELECT last_insert_rowid() AS id');
    lastInsertRowid = row?.id || 0;
  } catch {
    lastInsertRowid = 0;
  }
  return { changes, lastInsertRowid };
}

function rawAll(sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = [];
  try {
    const bound = bindParams(params);
    if (bound.length) stmt.bind(bound);
    while (stmt.step()) rows.push(stmt.getAsObject());
  } finally {
    stmt.free();
  }
  return rows;
}

function rawGet(sql, params = []) {
  const rows = rawAll(sql, params);
  return rows[0] || null;
}

export function save() {
  if (memoryMode) return;
  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const tempPath = `${dbPath}.tmp-${process.pid}`;
    fs.writeFileSync(tempPath, Buffer.from(db.export()));
    fs.renameSync(tempPath, dbPath);
  } catch (error) {
    console.error('FOX MOVIE database save failed:', error.message);
  }
}

export function run(sql, params = []) {
  const result = rawRun(sql, params);
  save();
  return result;
}

export function all(sql, params = []) {
  return rawAll(sql, params);
}

export function get(sql, params = []) {
  return rawGet(sql, params);
}

export function getDataDir() {
  return envDataDir;
}

export function getUploadDir() {
  return process.env.UPLOAD_DIR || path.join(envDataDir, 'uploads');
}

export function openUploadDir() {
  const dir = getUploadDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDbPath() {
  return dbPath;
}

const CORE_CATEGORIES = [
  ['movies', 'Movies', 'Feature films across every genre', 1],
  ['series', 'Series', 'Episodic stories with seasons and episodes', 2],
  ['anime', 'Anime', 'Japanese and global animation', 3],
  ['drama', 'Drama', 'Character-driven films and series', 4],
  ['trending', 'Trending', 'What everyone is watching right now', 5],
  ['popular', 'Popular', 'Fan favorites and blockbuster hits', 6],
  ['recently-added', 'Recently Added', 'Fresh titles added to FOX MOVIE', 7],
  ['recommended', 'Recommended', 'Picked for your taste', 8],
  ['continue-watching', 'Continue Watching', 'Pick up where you left off', 9],
  ['favorites', 'My Favorites', 'Everything you saved', 10],
];

function seed() {
  const now = new Date().toISOString();

  if ((rawGet('SELECT COUNT(*) AS c FROM categories')?.c || 0) === 0) {
    for (const [slug, name, description, sortOrder] of CORE_CATEGORIES) {
      rawRun(
        'INSERT INTO categories (slug, name, description, sort_order, active, genre, content_type, core) VALUES (?, ?, ?, ?, 1, ?, ?, 1)',
        [slug, name, description, sortOrder, '', slug === 'movies' || slug === 'series' || slug === 'anime' ? slug : 'mixed'],
      );
    }
  }

  if ((rawGet('SELECT COUNT(*) AS c FROM movies')?.c || 0) === 0) {
    const base = Date.parse('2026-01-01T00:00:00.000Z');
    MOVIES.forEach((movie, index) => {
      const stamp = new Date(base + index * 60000).toISOString();
      rawRun(
        `INSERT INTO movies
          (id, title, year, genres, rating, maturity, runtime, director, cast_list, tagline, synopsis, featured, free, video_url, poster_url, backdrop_url, art, palette, source, tmdb_id, trending, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 'local', NULL, ?, ?, ?)`,
        [
          movie.id, movie.title, movie.year || 0, JSON.stringify(movie.genres || []), movie.rating || 0,
          movie.maturity || '', movie.runtime || 0, movie.director || '', JSON.stringify(movie.cast || []),
          movie.tagline || '', movie.synopsis || '', movie.featured ? 1 : 0, movie.free ? 1 : 0,
          movie.videoUrl || null, movie.art || 'signal', JSON.stringify(movie.palette || {}),
          movie.featured ? 1 : 0, stamp, stamp,
        ],
      );
    });
  }

  if ((rawGet('SELECT COUNT(*) AS c FROM series')?.c || 0) === 0) {
    const byId = Object.fromEntries(MOVIES.map((movie) => [movie.id, movie]));
    const anthology = {
      id: 'blender-open-anthology',
      title: 'Blender Open Anthology',
      year: 2006,
      genres: ['Animation', 'Sci-Fi', 'Fantasy'],
      rating: 7.6,
      maturity: 'PG',
      overview:
        'An anthology series collecting the Blender Foundation open-licensed short films. Every episode is a freely licensed film with its real credited creators and a legal open stream.',
      tagline: 'Open cinema, one short film at a time.',
      director: 'Blender Foundation',
      cast: ['Blender Institute', 'Blender Studio'],
      featured: 1,
      art: 'meadow',
      palette: { bg1: '#240a0d', bg2: '#e50914', bg3: '#ffb4a8', accent: '#ff2b2b', ink: '#fff4f0' },
      stamp: new Date(Date.parse('2026-01-02T00:00:00.000Z')).toISOString(),
    };
    rawRun(
      `INSERT INTO series
        (id, title, year, genres, rating, maturity, overview, tagline, director, cast_list, featured, poster_url, backdrop_url, art, palette, source, tmdb_id, trending, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 'local', NULL, 1, ?, ?)`,
      [
        anthology.id, anthology.title, anthology.year, JSON.stringify(anthology.genres), anthology.rating,
        anthology.maturity, anthology.overview, anthology.tagline, anthology.director,
        JSON.stringify(anthology.cast), anthology.featured, anthology.art,
        JSON.stringify(anthology.palette), anthology.stamp, anthology.stamp,
      ],
    );
    const seasons = [
      {
        id: 'bo-s1', number: 1, name: 'Origins', airYear: 2006,
        overview: 'The first open films that proved free cinema could look world-class.',
        episodes: ['elephants-dream', 'big-buck-bunny'],
      },
      {
        id: 'bo-s2', number: 2, name: 'New Voices', airYear: 2010,
        overview: 'Ambitious open productions that pushed crowd-created filmmaking further.',
        episodes: ['sintel', 'tears-of-steel'],
      },
    ];
    for (const season of seasons) {
      rawRun(
        'INSERT INTO seasons (id, series_id, season_number, name, air_year, overview, poster_url) VALUES (?, ?, ?, ?, ?, ?, NULL)',
        [season.id, anthology.id, season.number, season.name, season.airYear, season.overview],
      );
      season.episodes.forEach((episodeId, epIndex) => {
        const film = byId[episodeId];
        if (!film) return;
        const epId = `bo-${episodeId}`;
        const airDate = { 'elephants-dream': '2006-03-24', 'big-buck-bunny': '2008-05-30', sintel: '2010-09-27', 'tears-of-steel': '2012-09-26' }[episodeId] || '';
        rawRun(
          `INSERT INTO episodes
            (id, series_id, season_id, episode_number, title, overview, runtime, air_date, still_url, video_url, subtitles, art, palette, free, source, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, '[]', ?, ?, 1, 'local', ?)`,
          [
            epId, anthology.id, season.id, epIndex + 1, film.title, film.synopsis || '', film.runtime || 0,
            airDate, film.videoUrl || null, film.art || 'signal', JSON.stringify(film.palette || {}),
            new Date(Date.parse('2026-01-02T00:00:00.000Z') + epIndex * 60000).toISOString(),
          ],
        );
      });
    }
  }

  for (const [key, value] of [['site_notice', ''], ['featured_limit', '8']]) {
    if (!rawGet('SELECT key FROM settings WHERE key = ?', [key])) {
      rawRun('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value]);
    }
  }

  const adminUsername = String(process.env.ADMIN_USERNAME || '').trim();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '');
  if (adminUsername && adminPassword.length >= 8) {
    const existing = rawGet('SELECT id FROM users WHERE username = ?', [adminUsername]);
    const { hash, salt } = hashPassword(adminPassword);
    if (existing) {
      rawRun('UPDATE users SET role = ?, password_hash = ?, password_salt = ? WHERE id = ?', ['admin', hash, salt, existing.id]);
    } else {
      const adminEmail = String(process.env.ADMIN_EMAIL || `${adminUsername}@foxmovie.local`);
      rawRun(
        'INSERT INTO users (username, email, display_name, password_hash, password_salt, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [adminUsername, adminEmail, adminUsername, hash, salt, 'admin', now],
      );
    }
  }

  save();
}

seed();

console.log(`FOX MOVIE SQLite ready (${memoryMode ? 'in-memory test database' : dbPath})`);
