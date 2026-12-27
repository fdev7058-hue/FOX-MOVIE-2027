export async function apiRequest(path, { method = 'GET', body, signal, headers = {} } = {}) {
  const init = {
    method,
    credentials: 'same-origin',
    signal,
    headers: { Accept: 'application/json', ...headers },
  };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Network request failed. Check your connection and try again.');
  }
  let data = null;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON response body.
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  if (data && typeof data === 'object' && 'poster_url' in data) data.poster_url = safePosterUrl(data.poster_url);
  return data;
}

export function apiGet(path, signal) {
  return apiRequest(path, { signal });
}
export function apiPost(path, body, signal) {
  return apiRequest(path, { method: 'POST', body: body ?? {}, signal });
}
export function apiPatch(path, body, signal) {
  return apiRequest(path, { method: 'PATCH', body: body ?? {}, signal });
}
export function apiDelete(path, signal) {
  return apiRequest(path, { method: 'DELETE', signal });
}

export function safePosterUrl(value) {
  const s = String(value || '').trim();
  if (!s) return '';
  if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

export function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function trailerUrl(movie) {
  if (!movie) return '';
  if (movie.trailerKey) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(movie.trailerKey)}?autoplay=1&rel=0`;
  if (movie.trailerSearchUrl) return movie.trailerSearchUrl;
  const query = `${movie.title || ''} ${movie.year || ''} official trailer`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function hasPlayableVideo(movie) {
  return Boolean(movie && typeof movie.videoUrl === 'string' && /^(https?:\/\/|\/uploads\/)/i.test(movie.videoUrl.trim()));
}

export function formatRuntime(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours ? `${hours}h ${mins}m` : `${mins}m`;
}

export function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    return `${hours}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatRelative(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
}

export function ratingText(item) {
  const rating = Number(item?.rating);
  return Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : 'NR';
}

export function itemKey(type, id) {
  return `${type || 'movie'}:${id}`;
}

export function uniqueById(items) {
  const seen = new Set();
  return (items || []).filter((item) => {
    if (!item) return false;
    const key = `${item.type || 'movie'}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function initials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function csvToArray(value) {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function snapshotOf(item) {
  if (!item || typeof item !== 'object') return {};
  const keys = [
    'id', 'type', 'title', 'year', 'genres', 'rating', 'runtime', 'maturity', 'director', 'cast', 'tagline',
    'synopsis', 'overview', 'poster_url', 'backdrop_url', 'art', 'palette', 'free', 'source', 'tmdbId', 'videoUrl',
    'seriesId', 'seasonId', 'seasonNumber', 'episodeNumber', 'still_url', 'seriesTitle', 'subtitles', 'airDate',
    'trailerKey', 'trending', 'featured',
  ];
  const out = {};
  for (const key of keys) {
    if (item[key] !== undefined) {
      if (key === 'poster_url' || key === 'backdrop_url' || key === 'still_url') {
        const safe = safePosterUrl(item[key]);
        if (safe) out[key] = safe;
      } else {
        out[key] = item[key];
      }
    }
  }
  return out;
}

export function libraryEntryToItem(entry) {
  if (!entry) return null;
  const snapshot = entry.snapshot || {};
  const id = entry.itemId || snapshot.id || entry.id;
  const type = entry.itemType || snapshot.type || entry.type || 'movie';
  if (!id) return null;
  return {
    ...snapshot,
    id,
    type,
    title: snapshot.title || entry.title || entry.episodeTitle || 'Untitled',
    genres: Array.isArray(snapshot.genres) ? snapshot.genres : [],
    poster_url: safePosterUrl(snapshot.poster_url),
    backdrop_url: safePosterUrl(snapshot.backdrop_url),
    progress: entry.percent || 0,
    progressSeconds: entry.seconds || 0,
    progressDuration: entry.duration || 0,
    recordType: entry.itemType || type,
    resumeSeriesId: entry.seriesId || snapshot.seriesId || null,
    resumeItemId: entry.itemId || id,
    episodeTitle: entry.episodeTitle || snapshot.seriesTitle || '',
    updatedAt: entry.updatedAt || entry.createdAt || null,
  };
}

export function emptyLibrary() {
  return {
    favorites: [], watchlist: [], progress: [], continueWatching: [], history: [],
    counts: { favorites: 0, watchlist: 0, history: 0, continueWatching: 0 },
  };
}

export function deriveLibraryCounts(library) {
  return {
    ...library,
    counts: {
      favorites: library.favorites?.length || 0,
      watchlist: library.watchlist?.length || 0,
      history: library.history?.length || 0,
      continueWatching: library.continueWatching?.length || 0,
    },
  };
}
