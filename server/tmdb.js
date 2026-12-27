import { get, run } from './db.js';

const IMAGE_BASE = 'https://image.tmdb.org/t/p';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const CACHE_TTL_MS = 10 * 60 * 1000;
const ERROR_TTL_MS = 60 * 1000;

export const GENRE_NAMES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller',
  10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10764: 'Reality',
  10766: 'Soap', 10765: 'Sci-Fi & Fantasy', 10768: 'War & Politics',
};

const TMDB_IDS_BY_NAME = {
  action: 28, adventure: 12, animation: 16, anime: 16, comedy: 35, crime: 80, documentary: 99,
  drama: 18, family: 10751, fantasy: 14, history: 36, horror: 27, music: 10402, mystery: 9648,
  romance: 10749, 'sci-fi': 878, 'science fiction': 878, thriller: 53, war: 10752, western: 37,
  'action & adventure': 10759,
};

const DEFAULT_PALETTE = { bg1: '#26090d', bg2: '#e50914', bg3: '#ffb3ad', accent: '#ff3b30', ink: '#fff5f2' };

export function tmdbConfig() {
  const key = String(process.env.TMDB_API_KEY || '').trim();
  const bearer = String(process.env.TMDB_BEARER_TOKEN || '').trim();
  return { configured: Boolean(key || bearer), key, bearer };
}

export function tmdbStatus() {
  const { configured } = tmdbConfig();
  return {
    configured,
    configurationMessage: configured
      ? ''
      : 'Live TMDB metadata is not configured. Add TMDB_API_KEY (or TMDB_BEARER_TOKEN) in Settings → Environment variables to load official posters, backdrops, series, anime and drama metadata. Until then, FOX MOVIE shows the bundled open-film and curated catalog.',
  };
}

export function tmdbGenreId(name) {
  return TMDB_IDS_BY_NAME[String(name || '').trim().toLowerCase()] || null;
}

export function imageUrl(pathValue, size = 'w500') {
  if (!pathValue) return null;
  if (/^https?:\/\//i.test(pathValue)) return pathValue;
  return `${IMAGE_BASE}/${size}${pathValue}`;
}

export function normalizeGenre(name) {
  if (name === 'Science Fiction') return 'Sci-Fi';
  if (name === 'Action & Adventure') return 'Action';
  return name;
}

function cacheGet(key) {
  const row = get('SELECT payload, expires_at FROM tmdb_cache WHERE key = ?', [key]);
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    run('DELETE FROM tmdb_cache WHERE key = ?', [key]);
    return null;
  }
  try {
    const parsed = JSON.parse(row.payload);
    if (parsed && parsed.__error) throw Object.assign(new Error(parsed.__error), { tmdbCached: true });
    return parsed;
  } catch (error) {
    if (error.tmdbCached) throw error;
    return null;
  }
}

function cacheSet(key, payload) {
  const ttl = payload && payload.__error ? ERROR_TTL_MS : CACHE_TTL_MS;
  const expires = new Date(Date.now() + ttl).toISOString();
  run(
    'INSERT INTO tmdb_cache (key, payload, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, expires_at = excluded.expires_at',
    [key, JSON.stringify(payload), expires],
  );
}

export async function tmdbGet(pathname, params = {}) {
  const { configured, key, bearer } = tmdbConfig();
  if (!configured) throw Object.assign(new Error('TMDB is not configured'), { status: 503 });

  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );
  const cacheKey = `${pathname}?${JSON.stringify(cleanParams)}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const url = new URL(`${TMDB_BASE}${pathname}`);
  for (const [k, v] of Object.entries(cleanParams)) url.searchParams.set(k, String(v));
  if (!bearer) url.searchParams.set('api_key', key);

  let response;
  try {
    response = await fetch(url, {
      headers: bearer ? { Authorization: `Bearer ${bearer}`, Accept: 'application/json' } : { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    const message = error.name === 'TimeoutError' ? 'TMDB request timed out' : 'TMDB network request failed';
    cacheSet(cacheKey, { __error: message });
    throw Object.assign(new Error(message), { status: 502 });
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body.status_message || '';
    } catch {
      // Ignore non-JSON error bodies.
    }
    const message = response.status === 401
      ? 'TMDB rejected the configured API credentials (401)'
      : `TMDB request failed (${response.status})${detail ? `: ${detail}` : ''}`;
    cacheSet(cacheKey, { __error: message });
    throw Object.assign(new Error(message), { status: 502 });
  }

  const data = await response.json();
  cacheSet(cacheKey, data);
  return data;
}

function genresFromResult(media) {
  const source = media.genres?.map((g) => g.name) || media.genre_ids?.map((id) => GENRE_NAMES[id]) || [];
  return [...new Set(source.map(normalizeGenre).filter(Boolean))];
}

export function normalizeTmdbMovie(media, { detail = false, anime = false } = {}) {
  const year = Number.parseInt(String(media.release_date || '').slice(0, 4), 10) || 0;
  const genres = genresFromResult(media);
  return {
    id: `tmdb-movie-${media.id}`,
    type: 'movie',
    title: media.title || media.original_title || 'Untitled',
    year,
    genres,
    rating: Number(Number(media.vote_average || 0).toFixed(1)),
    maturity: media.adult ? '18+' : '',
    runtime: media.runtime || 0,
    director: '',
    cast: [],
    tagline: media.tagline || '',
    synopsis: media.overview || '',
    overview: media.overview || '',
    featured: false,
    free: false,
    videoUrl: null,
    trailerKey: null,
    poster_url: imageUrl(media.poster_path, 'w500'),
    backdrop_url: imageUrl(media.backdrop_path, 'w1280'),
    art: null,
    palette: DEFAULT_PALETTE,
    source: 'tmdb',
    tmdbId: String(media.id),
    subtype: anime ? 'anime' : undefined,
    trending: false,
    popularity: media.popularity || 0,
    createdAt: null,
    updatedAt: null,
    detailLoaded: detail,
  };
}

export function normalizeTmdbTv(media, { detail = false, anime = false } = {}) {
  const year = Number.parseInt(String(media.first_air_date || '').slice(0, 4), 10) || 0;
  const genres = genresFromResult(media);
  return {
    id: `tmdb-tv-${media.id}`,
    type: 'series',
    title: media.name || media.original_name || 'Untitled',
    year,
    genres,
    rating: Number(Number(media.vote_average || 0).toFixed(1)),
    maturity: media.adult ? '18+' : '',
    runtime: media.episode_run_time?.[0] || 0,
    director: '',
    cast: [],
    tagline: media.tagline || '',
    synopsis: media.overview || '',
    overview: media.overview || '',
    featured: false,
    free: false,
    videoUrl: null,
    trailerKey: null,
    poster_url: imageUrl(media.poster_path, 'w500'),
    backdrop_url: imageUrl(media.backdrop_path, 'w1280'),
    art: null,
    palette: DEFAULT_PALETTE,
    source: 'tmdb',
    tmdbId: String(media.id),
    subtype: anime ? 'anime' : undefined,
    trending: false,
    popularity: media.popularity || 0,
    createdAt: null,
    updatedAt: null,
    detailLoaded: detail,
  };
}

export function normalizeTmdbMultiResult(media) {
  if (media.media_type === 'person') {
    return {
      kind: 'person',
      id: `tmdb-person-${media.id}`,
      name: media.name || 'Unknown',
      profileUrl: imageUrl(media.profile_path, 'w185'),
      knownFor: (media.known_for || []).slice(0, 3).map((item) => item.title || item.name).filter(Boolean),
    };
  }
  if (media.media_type === 'tv') return { kind: 'item', item: normalizeTmdbTv(media) };
  if (media.media_type === 'movie') return { kind: 'item', item: normalizeTmdbMovie(media) };
  return null;
}

export function pickTrailerKey(videos) {
  const results = videos?.results || [];
  if (!results.length) return null;
  const youtube = results.filter((video) => video.site === 'YouTube' && video.key);
  const ranked = youtube.sort((a, b) => {
    const score = (video) => (video.type === 'Trailer' ? 0 : video.type === 'Teaser' ? 1 : 2) + (video.official ? 0 : 0.5);
    return score(a) - score(b);
  });
  return ranked[0]?.key || null;
}

export function normalizeTmdbSeason(season, tvId, seriesTitle, seasonNumber) {
  return {
    id: `tmdb-season-${tvId}-${seasonNumber}`,
    seriesId: `tmdb-tv-${tvId}`,
    seasonNumber,
    name: season.name || `Season ${seasonNumber}`,
    airYear: Number.parseInt(String(season.air_date || '').slice(0, 4), 10) || null,
    overview: season.overview || '',
    poster_url: imageUrl(season.poster_path, 'w300'),
    episodeCount: season.episode_count || (season.episodes?.length ?? null),
    title: seriesTitle,
  };
}

export function normalizeTmdbEpisode(episode, tvId, seasonNumber, seriesTitle) {
  return {
    id: `tmdb-ep-${tvId}-s${seasonNumber}e${episode.episode_number}`,
    seriesId: `tmdb-tv-${tvId}`,
    seasonId: `tmdb-season-${tvId}-${seasonNumber}`,
    seasonNumber,
    episodeNumber: episode.episode_number,
    title: episode.name || `Episode ${episode.episode_number}`,
    overview: episode.overview || '',
    runtime: episode.runtime || 0,
    airDate: episode.air_date || '',
    still_url: imageUrl(episode.still_path, 'w300'),
    videoUrl: null,
    subtitles: [],
    art: null,
    palette: DEFAULT_PALETTE,
    free: false,
    source: 'tmdb',
    seriesTitle,
  };
}

export async function discoverTmdb(kind, params) {
  const data = await tmdbGet(`/discover/${kind}`, params);
  const anime = kind === 'tv' && String(params.with_genres || '').includes('16') && String(params.with_origin_country || '') === 'JP';
  const items = (data.results || []).map((media) => (
    kind === 'tv' ? normalizeTmdbTv(media, { anime }) : normalizeTmdbMovie(media)
  ));
  return {
    items,
    page: data.page || 1,
    pages: Math.min(500, data.total_pages || 1),
    total: data.total_results || items.length,
  };
}

export async function popularTmdb(kind, page = 1) {
  const data = await tmdbGet(`/${kind}/popular`, { page });
  const items = (data.results || []).map((media) => (
    kind === 'tv' ? normalizeTmdbTv(media) : normalizeTmdbMovie(media)
  ));
  return { items, page: data.page || 1, pages: Math.min(500, data.total_pages || 1), total: data.total_results || items.length };
}

export async function trendingTmdb(page = 1) {
  const data = await tmdbGet('/trending/all/week', { page });
  const items = [];
  for (const media of data.results || []) {
    const mapped = normalizeTmdbMultiResult(media);
    if (mapped?.kind === 'item') items.push({ ...mapped.item, trending: true });
  }
  return { items, page: data.page || 1, pages: Math.min(500, data.total_pages || 1), total: data.total_results || items.length };
}

export async function nowPlayingTmdb(page = 1) {
  const data = await tmdbGet('/movie/now_playing', { page });
  return {
    items: (data.results || []).map((media) => normalizeTmdbMovie(media)),
    page: data.page || 1,
    pages: Math.min(500, data.total_pages || 1),
    total: data.total_results || 0,
  };
}

export async function topRatedTmdb(page = 1) {
  const data = await tmdbGet('/movie/top_rated', { page });
  return {
    items: (data.results || []).map((media) => normalizeTmdbMovie(media)),
    page: data.page || 1,
    pages: Math.min(500, data.total_pages || 1),
    total: data.total_results || 0,
  };
}

export async function multiSearchTmdb(query, page = 1) {
  const data = await tmdbGet('/search/multi', { query, page, include_adult: 'false' });
  const items = [];
  const people = [];
  for (const media of data.results || []) {
    const mapped = normalizeTmdbMultiResult(media);
    if (!mapped) continue;
    if (mapped.kind === 'person') people.push(mapped);
    else items.push(mapped.item);
  }
  return {
    items,
    people,
    page: data.page || 1,
    pages: Math.min(500, data.total_pages || 1),
    total: data.total_results || 0,
  };
}

export async function tmdbMovieDetail(tmdbId) {
  const data = await tmdbGet(`/movie/${encodeURIComponent(tmdbId)}`, {
    append_to_response: 'credits,videos,recommendations',
  });
  const item = normalizeTmdbMovie(data, { detail: true });
  item.runtime = data.runtime || 0;
  item.tagline = data.tagline || '';
  item.cast = (data.credits?.cast || []).slice(0, 8).map((person) => person.name);
  item.director = (data.credits?.crew || []).find((person) => person.job === 'Director')?.name || '';
  item.trailerKey = pickTrailerKey(data.videos);
  item.trailerSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} ${item.year} official trailer`)}`;
  item.overview = data.overview || item.synopsis;
  item.synopsis = item.overview;
  item.releaseDate = data.release_date || '';
  const similar = (data.recommendations?.results || []).slice(0, 8).map((media) => normalizeTmdbMovie(media));
  return { item, similar };
}

export async function tmdbTvDetail(tmdbId, requestedSeason) {
  const data = await tmdbGet(`/tv/${encodeURIComponent(tmdbId)}`, {
    append_to_response: 'credits,videos,recommendations',
  });
  const item = normalizeTmdbTv(data, { detail: true });
  item.cast = (data.credits?.cast || []).slice(0, 8).map((person) => person.name);
  item.director = (data.created_by || []).map((person) => person.name).join(', ');
  item.tagline = data.tagline || '';
  item.trailerKey = pickTrailerKey(data.videos);
  item.trailerSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} ${item.year} official trailer`)}`;
  item.overview = data.overview || item.overview;
  item.synopsis = item.overview;
  const seasonSummaries = (data.seasons || [])
    .filter((season) => season.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const seasons = seasonSummaries.map((season) => normalizeTmdbSeason(season, data.id, item.title, season.season_number));
  const wanted = Number(requestedSeason) || seasons[0]?.seasonNumber || 1;
  const activeSeason = seasons.some((season) => season.seasonNumber === wanted) ? wanted : seasons[0]?.seasonNumber || 1;
  let episodes = [];
  if (seasonSummaries.length) {
    const seasonData = await tmdbGet(`/tv/${encodeURIComponent(tmdbId)}/season/${activeSeason}`);
    episodes = (seasonData.episodes || []).map((episode) => normalizeTmdbEpisode(episode, data.id, activeSeason, item.title));
  }
  const similar = (data.recommendations?.results || []).slice(0, 8).map((media) => normalizeTmdbTv(media));
  return { item, seasons, episodes, activeSeason, similar };
}

export function defaultPalette() {
  return DEFAULT_PALETTE;
}
