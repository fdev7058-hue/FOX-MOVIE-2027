import { all, get, run } from './db.js';
import { tmdbStatus, tmdbGenreId, normalizeTmdbSeason, normalizeTmdbEpisode, normalizeGenre, defaultPalette, discoverTmdb, popularTmdb, trendingTmdb, nowPlayingTmdb, topRatedTmdb, multiSearchTmdb, tmdbMovieDetail, tmdbTvDetail, imageUrl, pickTrailerKey } from './tmdb.js';

export const LIBRARY_ONLY_CATEGORIES = ['continue-watching', 'favorites'];

function parseJson(value, fallback) {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function movieFromRow(row) {
  const synopsis = row.synopsis || '';
  return {
    id: row.id,
    type: 'movie',
    title: row.title,
    year: row.year || 0,
    genres: parseJson(row.genres, []),
    rating: Number(row.rating || 0),
    maturity: row.maturity || '',
    runtime: row.runtime || 0,
    director: row.director || '',
    cast: parseJson(row.cast_list, []),
    tagline: row.tagline || '',
    synopsis,
    overview: synopsis,
    featured: Boolean(row.featured),
    free: Boolean(row.free),
    videoUrl: row.video_url || null,
    poster_url: row.poster_url || null,
    backdrop_url: row.backdrop_url || null,
    art: row.art || 'signal',
    palette: parseJson(row.palette, defaultPalette()),
    source: row.source || 'local',
    tmdbId: row.tmdb_id || null,
    trending: Boolean(row.trending),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

export function seriesFromRow(row) {
  const synopsis = row.overview || '';
  return {
    id: row.id,
    type: 'series',
    title: row.title,
    year: row.year || 0,
    genres: parseJson(row.genres, []),
    rating: Number(row.rating || 0),
    maturity: row.maturity || '',
    runtime: 0,
    director: row.director || '',
    cast: parseJson(row.cast_list, []),
    tagline: row.tagline || '',
    synopsis,
    overview: synopsis,
    featured: Boolean(row.featured),
    free: false,
    videoUrl: null,
    poster_url: row.poster_url || null,
    backdrop_url: row.backdrop_url || null,
    art: row.art || 'ember',
    palette: parseJson(row.palette, defaultPalette()),
    source: row.source || 'local',
    tmdbId: row.tmdb_id || null,
    trending: Boolean(row.trending),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

export function episodeFromRow(row, seriesTitle = '') {
  return {
    id: row.id,
    type: 'episode',
    seriesId: row.series_id,
    seasonId: row.season_id,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    title: row.title,
    overview: row.overview || '',
    runtime: row.runtime || 0,
    airDate: row.air_date || '',
    still_url: row.still_url || null,
    videoUrl: row.video_url || null,
    subtitles: parseJson(row.subtitles, []),
    art: row.art || 'signal',
    palette: parseJson(row.palette, defaultPalette()),
    free: Boolean(row.free),
    source: row.source || 'local',
    seriesTitle,
  };
}

export function listCategories(activeOnly = false) {
  const rows = all(`SELECT * FROM categories${activeOnly ? ' WHERE active = 1' : ''} ORDER BY sort_order, slug`);
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    description: row.description || '',
    sortOrder: row.sort_order,
    active: Boolean(row.active),
    genre: row.genre || '',
    contentType: row.content_type || 'mixed',
    core: Boolean(row.core),
  }));
}

export function getSettings() {
  const rows = all('SELECT key, value FROM settings');
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    siteNotice: map.site_notice || '',
    featuredLimit: Number.parseInt(map.featured_limit, 10) || 8,
  };
}

export function getGenres() {
  const genres = new Set();
  for (const item of [...localMovies(), ...localSeries()]) {
    for (const genre of item.genres) genres.add(genre);
  }
  return [...genres].sort((a, b) => a.localeCompare(b));
}

export function localMovies() {
  return all('SELECT * FROM movies ORDER BY rating DESC, title').map(movieFromRow);
}

export function localSeries() {
  return all('SELECT * FROM series ORDER BY rating DESC, title').map(seriesFromRow);
}

function paginate(items, page, limit) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  return {
    items: items.slice((page - 1) * limit, page * limit),
    page,
    pages,
    total,
  };
}

function mergeItems(...lists) {
  const out = [];
  const seenIds = new Set();
  const seenKeys = new Set();
  for (const list of lists) {
    for (const item of list || []) {
      if (!item) continue;
      if (item.id && seenIds.has(item.id)) continue;
      const key = `${item.type || 'movie'}:${String(item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}:${item.year || ''}`;
      if (seenKeys.has(key)) continue;
      if (item.id) seenIds.add(item.id);
      seenKeys.add(key);
      out.push(item);
    }
  }
  return out;
}

function interleave(a, b) {
  const out = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

function normGenre(value) {
  return normalizeGenre(String(value || '')).trim().toLowerCase();
}

function matchesGenre(item, genre) {
  const wanted = normGenre(genre);
  if (!wanted) return true;
  return (item.genres || []).some((value) => normGenre(value) === wanted);
}

function isAnime(item) {
  if (item.subtype === 'anime') return true;
  return (item.genres || []).some((genre) => ['anime', 'animation'].includes(String(genre).toLowerCase()));
}

function isDrama(item) {
  return matchesGenre(item, 'Drama');
}

function localVisibleMovies(tmdbOk) {
  const movies = localMovies();
  return tmdbOk ? movies.filter((movie) => movie.free || movie.source === 'admin') : movies;
}

function localVisibleSeries() {
  return localSeries();
}

function localCategoryItems(record, slug, genre, user, tmdbOk) {
  const movies = localVisibleMovies(tmdbOk);
  const series = localVisibleSeries();
  let items = [];
  const effectiveGenre = genre || (record.core ? '' : record.genre || '');

  switch (slug) {
    case 'movies':
      items = movies;
      break;
    case 'series':
      items = series;
      break;
    case 'anime':
      items = mergeItems(movies.filter(isAnime), series.filter(isAnime));
      break;
    case 'drama':
      items = mergeItems(movies.filter(isDrama), series.filter(isDrama));
      break;
    case 'trending':
      items = mergeItems(
        movies.filter((item) => item.trending || item.featured),
        series.filter((item) => item.trending || item.featured),
        movies,
        series,
      );
      break;
    case 'popular':
      items = interleave(movies, series);
      break;
    case 'recently-added':
      items = [...movies, ...series].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      break;
    case 'recommended': {
      const favGenres = new Set();
      if (user) {
        const rows = all('SELECT snapshot FROM favorites WHERE user_id = ?', [user.id]);
        for (const row of rows) {
          const snapshot = parseJson(row.snapshot, {});
          for (const value of snapshot.genres || []) favGenres.add(normGenre(value));
        }
      }
      const score = (item) => {
        const boost = item.genres.reduce((sum, value) => sum + (favGenres.has(normGenre(value)) ? 1.5 : 0), 0);
        const featuredBoost = !user && item.featured ? 0.3 : 0;
        return item.rating + boost + featuredBoost;
      };
      items = interleave(movies, series).sort((a, b) => score(b) - score(a) || b.rating - a.rating);
      break;
    }
    default: {
      const base = record.content_type === 'movie'
        ? movies
        : record.content_type === 'series'
          ? series
          : interleave(movies, series);
      items = effectiveGenre ? base.filter((item) => matchesGenre(item, effectiveGenre)) : base;
      break;
    }
  }

  if (genre && slug !== 'movies' && slug !== 'series') {
    items = items.filter((item) => matchesGenre(item, genre));
  }
  return items;
}

async function tmdbCategory(record, slug, page, user, genre) {
  const gid = genre ? tmdbGenreId(genre) : null;
  const filterByGenre = (items) => (genre ? items.filter((item) => matchesGenre(item, genre)) : items);

  switch (slug) {
    case 'movies': {
      const res = gid
        ? await discoverTmdb('movie', { with_genres: gid, sort_by: 'popularity.desc', page })
        : await popularTmdb('movie', page);
      return { ...res, items: filterByGenre(res.items) };
    }
    case 'series': {
      const res = gid
        ? await discoverTmdb('tv', { with_genres: gid, sort_by: 'popularity.desc', page })
        : await popularTmdb('tv', page);
      return { ...res, items: filterByGenre(res.items) };
    }
    case 'anime': {
      const params = { with_genres: gid || '16', with_origin_country: 'JP', sort_by: 'popularity.desc', page };
      if (gid && gid !== 16) params.with_genres = `${gid},16`;
      const res = await discoverTmdb('tv', params);
      return { ...res, items: filterByGenre(res.items) };
    }
    case 'drama': {
      const params = { with_genres: gid || '18', sort_by: 'popularity.desc', page };
      const [moviesRes, tvRes] = await Promise.all([discoverTmdb('movie', params), discoverTmdb('tv', params)]);
      return {
        items: filterByGenre(interleave(moviesRes.items, tvRes.items)),
        page: page,
        pages: Math.max(moviesRes.pages, tvRes.pages),
        total: moviesRes.total + tvRes.total,
      };
    }
    case 'trending': {
      const res = await trendingTmdb(page);
      return { ...res, items: filterByGenre(res.items) };
    }
    case 'popular': {
      if (gid) {
        const [moviesRes, tvRes] = await Promise.all([
          discoverTmdb('movie', { with_genres: gid, sort_by: 'popularity.desc', page }),
          discoverTmdb('tv', { with_genres: gid, sort_by: 'popularity.desc', page }),
        ]);
        return {
          items: filterByGenre(interleave(moviesRes.items, tvRes.items)),
          page,
          pages: Math.max(moviesRes.pages, tvRes.pages),
          total: moviesRes.total + tvRes.total,
        };
      }
      const [moviesRes, tvRes] = await Promise.all([popularTmdb('movie', page), popularTmdb('tv', page)]);
      return {
        items: filterByGenre(interleave(moviesRes.items, tvRes.items)),
        page,
        pages: Math.max(moviesRes.pages, tvRes.pages),
        total: moviesRes.total + tvRes.total,
      };
    }
    case 'recently-added': {
      const res = await nowPlayingTmdb(page);
      return { ...res, items: filterByGenre(res.items) };
    }
    case 'recommended': {
      let favoriteGenres = [];
      if (user) {
        favoriteGenres = all('SELECT snapshot FROM favorites WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [user.id])
          .flatMap((row) => parseJson(row.snapshot, {}).genres || []);
      }
      const recGid = gid || tmdbGenreId(favoriteGenres[0]) || null;
      const res = recGid
        ? await discoverTmdb('movie', { with_genres: recGid, sort_by: 'popularity.desc', page })
        : await topRatedTmdb(page);
      return { ...res, items: filterByGenre(res.items) };
    }
    default: {
      const effectiveGenre = genre || record.genre || '';
      const catGid = tmdbGenreId(effectiveGenre);
      if (!catGid) return null;
      const params = { with_genres: catGid, sort_by: 'popularity.desc', page };
      if (record.content_type === 'movie') {
        const res = await discoverTmdb('movie', params);
        return { ...res, items: filterByGenre(res.items) };
      }
      if (record.content_type === 'series') {
        const res = await discoverTmdb('tv', params);
        return { ...res, items: filterByGenre(res.items) };
      }
      const [moviesRes, tvRes] = await Promise.all([discoverTmdb('movie', params), discoverTmdb('tv', params)]);
      return {
        items: filterByGenre(interleave(moviesRes.items, tvRes.items)),
        page,
        pages: Math.max(moviesRes.pages, tvRes.pages),
        total: moviesRes.total + tvRes.total,
      };
    }
  }
}

export async function getHome(user) {
  const status = tmdbStatus();
  const categories = listCategories(true);
  const settings = getSettings();
  const movies = localMovies();
  const series = localSeries();
  let hero = [];
  let rails = [];
  let tmdbError = null;
  let tmdbOk = false;

  if (status.configured) {
    try {
      const [trend, popMovies, popTv, anime, dramaMovies, dramaTv, recent] = await Promise.all([
        trendingTmdb(1),
        popularTmdb('movie', 1),
        popularTmdb('tv', 1),
        discoverTmdb('tv', { with_genres: '16', with_origin_country: 'JP', sort_by: 'popularity.desc', page: 1 }),
        discoverTmdb('movie', { with_genres: '18', sort_by: 'popularity.desc', page: 1 }),
        discoverTmdb('tv', { with_genres: '18', sort_by: 'popularity.desc', page: 1 }),
        nowPlayingTmdb(1),
      ]);
      tmdbOk = true;
      const visMovies = localVisibleMovies(true);
      const visSeries = localVisibleSeries();
      const localFeatured = mergeItems(
        movies.filter((item) => item.free && (item.featured || item.trending)),
        series.filter((item) => item.featured || item.trending),
      );
      const trendingItems = mergeItems(trend.items, localFeatured);
      hero = trendingItems.filter((item) => item.backdrop_url).slice(0, 5);
      if (hero.length < 3) hero = mergeItems(trendingItems, localFeatured).slice(0, 5);

      rails = [
        { key: 'trending', title: 'Trending Now', items: trendingItems.slice(0, 14) },
        { key: 'free', title: 'Free to Watch', items: mergeItems(visMovies.filter((movie) => movie.free)).slice(0, 14) },
        { key: 'popular-movies', title: 'Popular Movies', items: mergeItems(visMovies.filter((movie) => movie.free || movie.source === 'admin'), popMovies.items).slice(0, 14) },
        { key: 'latest-series', title: 'Latest Series', items: mergeItems(visSeries, popTv.items).slice(0, 14) },
        { key: 'anime', title: 'Anime Collection', items: mergeItems(anime.items, [...visMovies, ...visSeries].filter(isAnime)).slice(0, 14) },
        { key: 'drama', title: 'Drama Collection', items: mergeItems(interleave(dramaMovies.items, dramaTv.items), [...visMovies, ...visSeries].filter(isDrama)).slice(0, 14) },
        { key: 'recently-added', title: 'Recently Added', items: mergeItems(recent.items, [...visMovies.filter((movie) => movie.source === 'admin'), ...visSeries]).slice(0, 14) },
      ];
    } catch (error) {
      tmdbError = error.message || 'TMDB request failed';
      tmdbOk = false;
    }
  }

  if (!tmdbOk) {
    const featured = mergeItems(movies.filter((movie) => movie.featured), series.filter((item) => item.featured), movies, series);
    hero = featured.slice(0, 5);
    rails = [
      {
        key: 'trending',
        title: 'Trending Now',
        items: mergeItems(
          movies.filter((movie) => movie.featured || movie.trending),
          series.filter((item) => item.featured || item.trending),
          movies,
          series,
        ).slice(0, 14),
      },
      { key: 'free', title: 'Free to Watch', items: movies.filter((movie) => movie.free).slice(0, 14) },
      { key: 'popular-movies', title: 'Popular Movies', items: movies.slice(0, 14) },
      { key: 'latest-series', title: 'Latest Series', items: series.slice(0, 14) },
      { key: 'anime', title: 'Anime Collection', items: mergeItems([...movies, ...series].filter(isAnime)).slice(0, 14) },
      { key: 'drama', title: 'Drama Collection', items: mergeItems([...movies, ...series].filter(isDrama)).slice(0, 14) },
      {
        key: 'recently-added',
        title: 'Recently Added',
        items: [...movies, ...series]
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
          .slice(0, 14),
      },
    ];
  }

  rails = rails.filter((rail) => rail.items.length > 0);

  if (user) {
    const library = getLibrary(user.id);
    const continueItems = library.continueWatching.map((entry) => ({
      ...entry.snapshot,
      id: entry.snapshot.id || entry.itemId,
      title: entry.title || entry.snapshot.title || entry.episodeTitle || 'Continue watching',
      episodeTitle: entry.episodeTitle || entry.snapshot.title || '',
      progress: entry.percent,
      progressSeconds: entry.seconds,
      progressDuration: entry.duration,
      resumeItemId: entry.itemId,
      resumeSeriesId: entry.seriesId,
      recordType: entry.itemType,
    }));
    if (continueItems.length) {
      rails.unshift({ key: 'continue-watching', title: 'Continue Watching', items: continueItems.slice(0, 14) });
    }
    const favoriteItems = library.favorites.map((entry) => ({ ...entry.snapshot, id: entry.itemId, type: entry.itemType }));
    if (favoriteItems.length) {
      rails.push({ key: 'favorites', title: 'My Favorites', items: favoriteItems.slice(0, 14) });
    }
  }

  const configurationMessage = status.configurationMessage
    || (tmdbError ? `TMDB is configured but the live request failed (${tmdbError}). Showing the bundled catalog until the metadata service recovers.` : '');

  return {
    configured: status.configured,
    tmdbError,
    configurationMessage,
    categories,
    hero,
    rails,
    settings,
    genres: getGenres(),
  };
}

export async function browseCategory(slug, { page, limit, genre, user } = {}) {
  const record = get('SELECT * FROM categories WHERE slug = ? AND active = 1', [slug]);
  if (!record) return null;
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const lim = Math.min(40, Math.max(1, Number.parseInt(limit, 10) || 20));
  const genreFilter = String(genre || '').trim();
  const category = {
    slug: record.slug,
    name: record.name,
    description: record.description || '',
    sortOrder: record.sort_order,
    active: Boolean(record.active),
    genre: record.genre || '',
    contentType: record.content_type || 'mixed',
    core: Boolean(record.core),
  };
  const status = tmdbStatus();

  if (LIBRARY_ONLY_CATEGORIES.includes(slug)) {
    return {
      category,
      libraryOnly: slug,
      items: [],
      page: 1,
      pages: 1,
      total: 0,
      configured: status.configured,
      configurationMessage: status.configurationMessage,
      tmdbError: null,
    };
  }

  let tmdbError = null;
  let result = null;

  if (status.configured) {
    try {
      const api = await tmdbCategory(record, slug, pageNum, user, genreFilter);
      if (api) {
        const localAll = localCategoryItems(record, slug, genreFilter, user, true);
        const additions = pageNum === 1 ? localAll : [];
        const items = mergeItems(additions, api.items).slice(0, lim);
        result = {
          items,
          page: api.page || pageNum,
          pages: Math.max(api.pages || 1, Math.ceil(((api.total || 0) + localAll.length) / lim)),
          total: (api.total || 0) + localAll.length,
        };
      }
    } catch (error) {
      tmdbError = error.message || 'TMDB request failed';
    }
  }

  if (!result) {
    const localAll = localCategoryItems(record, slug, genreFilter, user, false);
    const paged = paginate(localAll, pageNum, lim);
    result = paged;
  }

  return {
    category,
    libraryOnly: null,
    items: result.items,
    page: result.page,
    pages: result.pages,
    total: result.total,
    configured: status.configured,
    configurationMessage: status.configured
      ? (tmdbError ? `TMDB is configured but the live request failed (${tmdbError}). Showing the bundled catalog until the metadata service recovers.` : '')
      : status.configurationMessage,
    tmdbError,
  };
}

function normalizeSearchText(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function scoreLocalItem(item, queryNorm, tokens) {
  const titleNorm = normalizeSearchText(item.title);
  const directorNorm = normalizeSearchText(item.director);
  const castNorm = normalizeSearchText((item.cast || []).join(' '));
  const genreNorm = normalizeSearchText((item.genres || []).join(' '));
  const synopsisNorm = normalizeSearchText(`${item.synopsis || ''} ${item.tagline || ''}`);
  const yearNorm = String(item.year || '');
  const haystack = `${titleNorm} ${directorNorm} ${castNorm} ${genreNorm} ${synopsisNorm} ${yearNorm} ${item.maturity || ''}`;
  if (!tokens.every((token) => haystack.includes(token))) return 0;

  let score = 5;
  if (titleNorm === queryNorm) score += 120;
  else if (titleNorm.startsWith(queryNorm)) score += 90;
  else if (titleNorm.includes(queryNorm)) score += 70;
  if (directorNorm.includes(queryNorm)) score += 60;
  if (castNorm.includes(queryNorm)) score += 55;
  if (genreNorm.includes(queryNorm)) score += 40;
  if (synopsisNorm.includes(queryNorm)) score += 15;
  if (yearNorm === queryNorm) score += 30;
  score += (item.rating || 0) * 0.5;
  if (item.free) score += 2;
  return score;
}

function localSearch(q, tmdbOk) {
  const queryNorm = normalizeSearchText(q);
  const tokens = queryNorm.split(' ').filter(Boolean);
  if (!tokens.length) return { items: [], people: [] };
  const catalog = mergeItems(localVisibleMovies(tmdbOk), localVisibleSeries());
  const items = catalog
    .map((item) => ({ item, score: scoreLocalItem(item, queryNorm, tokens) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.rating - a.item.rating)
    .map((entry) => entry.item);

  const peopleMap = new Map();
  for (const item of catalog) {
    const people = [item.director, ...(item.cast || [])].filter(Boolean);
    for (const person of people) {
      const personNorm = normalizeSearchText(person);
      if (!personNorm || !tokens.every((token) => personNorm.includes(token))) continue;
      if (!peopleMap.has(person)) {
        peopleMap.set(person, {
          kind: 'person',
          id: `local-person-${personNorm.replace(/\s+/g, '-')}`,
          name: person,
          profileUrl: null,
          knownFor: [],
          source: 'local',
        });
      }
      const entry = peopleMap.get(person);
      if (entry.knownFor.length < 3 && !entry.knownFor.includes(item.title)) entry.knownFor.push(item.title);
    }
  }
  return { items, people: [...peopleMap.values()] };
}

export async function searchContent({ q, type, genre, page } = {}) {
  const query = String(q || '').trim();
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const typeFilter = ['movie', 'series'].includes(type) ? type : 'all';
  const genreFilter = String(genre || '').trim();
  const status = tmdbStatus();
  if (!query) {
    return {
      query: '',
      items: [],
      people: [],
      page: 1,
      pages: 0,
      total: 0,
      type: typeFilter,
      genre: genreFilter,
      configured: status.configured,
      configurationMessage: status.configurationMessage,
      tmdbError: null,
      genres: getGenres(),
    };
  }

  let tmdbError = null;
  let tmdbResult = null;
  let tmdbOk = false;
  if (status.configured) {
    try {
      tmdbResult = await multiSearchTmdb(query, pageNum);
      tmdbOk = true;
    } catch (error) {
      tmdbError = error.message || 'TMDB search failed';
    }
  }

  const localResult = localSearch(query, tmdbOk);
  let items;
  let people;
  let pages;
  let total;

  if (tmdbOk) {
    const additions = pageNum === 1 ? localResult.items : [];
    items = mergeItems(additions, tmdbResult.items);
    people = tmdbResult.people;
    if (pageNum === 1) {
      const seen = new Set(people.map((person) => normalizeSearchText(person.name)));
      for (const person of localResult.people) {
        const key = normalizeSearchText(person.name);
        if (!seen.has(key)) {
          seen.add(key);
          people.push(person);
        }
      }
    }
    pages = Math.max(tmdbResult.pages || 1, Math.ceil((tmdbResult.total + localResult.items.length) / 20));
    total = tmdbResult.total + localResult.items.length;
  } else {
    const sliceStart = (pageNum - 1) * 20;
    items = localResult.items.slice(sliceStart, sliceStart + 20);
    people = pageNum === 1 ? localResult.people : [];
    pages = Math.max(1, Math.ceil(localResult.items.length / 20));
    total = localResult.items.length;
  }

  if (typeFilter !== 'all') items = items.filter((item) => item.type === typeFilter);
  if (genreFilter) items = items.filter((item) => matchesGenre(item, genreFilter));
  if (typeFilter !== 'all') people = [];

  return {
    query,
    items: items.slice(0, 20),
    people: people.slice(0, 12),
    page: pageNum,
    pages,
    total,
    type: typeFilter,
    genre: genreFilter,
    configured: status.configured,
    configurationMessage: status.configured
      ? (tmdbError ? `TMDB is configured but search failed (${tmdbError}). Showing matches from the bundled catalog.` : '')
      : status.configurationMessage,
    tmdbError,
    genres: getGenres(),
  };
}

function localSimilar(base, tmdbOk) {
  const pool = base.type === 'series'
    ? localVisibleSeries()
    : localVisibleMovies(tmdbOk);
  const genres = new Set((base.genres || []).map(normGenre));
  return pool
    .filter((item) => item.id !== base.id)
    .map((item) => ({
      item,
      overlap: (item.genres || []).reduce((sum, value) => sum + (genres.has(normGenre(value)) ? 1 : 0), 0),
    }))
    .filter((entry) => entry.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || b.item.rating - a.item.rating)
    .slice(0, 8)
    .map((entry) => entry.item);
}

function trailerSearch(title, year) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${year || ''} official trailer`.trim())}`;
}

export async function localMovieDetail(id) {
  const row = get('SELECT * FROM movies WHERE id = ?', [id]);
  if (!row) throw httpError(404, 'Movie not found');
  const item = movieFromRow(row);
  item.trailerSearchUrl = trailerSearch(item.title, item.year);
  return { type: 'movie', item, similar: localSimilar(item, false) };
}

export async function localSeriesDetail(id, requestedSeason) {
  const row = get('SELECT * FROM series WHERE id = ?', [id]);
  if (!row) throw httpError(404, 'Series not found');
  const item = seriesFromRow(row);
  item.trailerSearchUrl = trailerSearch(item.title, item.year);
  const seasonRows = all('SELECT * FROM seasons WHERE series_id = ? ORDER BY season_number', [id]);
  const seasons = seasonRows.map((season) => ({
    id: season.id,
    seriesId: season.series_id,
    seasonNumber: season.season_number,
    name: season.name || `Season ${season.season_number}`,
    airYear: season.air_year || null,
    overview: season.overview || '',
    poster_url: season.poster_url || null,
    episodeCount: get('SELECT COUNT(*) AS c FROM episodes WHERE season_id = ?', [season.id])?.c || 0,
  }));
  const wanted = Number.parseInt(requestedSeason, 10);
  const activeSeason = seasons.some((season) => season.seasonNumber === wanted)
    ? wanted
    : seasons[0]?.seasonNumber || 1;
  const episodeRows = all(
    `SELECT e.*, s.season_number FROM episodes e JOIN seasons s ON s.id = e.season_id
     WHERE e.series_id = ? AND s.season_number = ? ORDER BY e.episode_number`,
    [id, activeSeason],
  );
  const episodes = episodeRows.map((episode) => episodeFromRow(episode, item.title));
  item.seasonsCount = seasons.length;
  item.episodesCount = seasons.reduce((sum, season) => sum + season.episodeCount, 0);
  return { type: 'series', item, seasons, episodes, activeSeason, similar: localSimilar(item, false) };
}

export async function getTitleDetail(type, id, { season } = {}) {
  const kind = type === 'series' || type === 'tv' ? 'series' : 'movie';

  if (id.startsWith('tmdb-movie-') || id.startsWith('tmdb-tv-')) {
    const status = tmdbStatus();
    if (!status.configured) {
      throw httpError(503, 'TMDB metadata is not configured. Add TMDB_API_KEY or TMDB_BEARER_TOKEN to load this title.');
    }
    const numericId = id.replace(/^tmdb-(movie|tv)-/, '');
    if (!/^\d+$/.test(numericId)) throw httpError(400, 'Invalid title identifier');
    try {
      if (id.startsWith('tmdb-movie-')) {
        const { item, similar } = await tmdbMovieDetail(numericId);
        item.trailerSearchUrl = item.trailerSearchUrl || trailerSearch(item.title, item.year);
        return { type: 'movie', item, similar };
      }
      const detail = await tmdbTvDetail(numericId, season);
      detail.item.trailerSearchUrl = detail.item.trailerSearchUrl || trailerSearch(detail.item.title, detail.item.year);
      return { type: 'series', ...detail };
    } catch (error) {
      if (error.status) throw error;
      throw httpError(502, error.message || 'TMDB detail request failed');
    }
  }

  if (kind === 'series') return localSeriesDetail(id, season);
  return localMovieDetail(id);
}

const SNAPSHOT_KEYS = [
  'id', 'type', 'title', 'year', 'genres', 'rating', 'runtime', 'maturity', 'director', 'cast', 'tagline',
  'synopsis', 'overview', 'poster_url', 'backdrop_url', 'art', 'palette', 'free', 'source', 'tmdbId',
  'videoUrl', 'seriesId', 'seasonId', 'seasonNumber', 'episodeNumber', 'still_url', 'seriesTitle',
  'subtitles', 'airDate', 'trailerKey', 'trending', 'featured',
];

function cleanSnapshot(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out = {};
  for (const key of SNAPSHOT_KEYS) {
    if (input[key] !== undefined) out[key] = input[key];
  }
  if (JSON.stringify(out).length > 20000) return {};
  return out;
}

function parseSnapshotColumn(value) {
  return parseJson(value, {});
}

const LIBRARY_TABLES = { favorites: 'favorites', watchlist: 'watchlist' };

export function updateLibraryItem(userId, kind, { itemType, itemId, snapshot, action } = {}) {
  const table = LIBRARY_TABLES[kind];
  if (!table) return { error: 'Unknown library' };
  const cleanType = String(itemType || '').trim();
  const cleanId = String(itemId || '').trim();
  if (!['movie', 'series'].includes(cleanType) || !/^[A-Za-z0-9_.:-]{1,140}$/.test(cleanId)) {
    return { error: 'Invalid item' };
  }
  const remove = action === 'remove' || action === true || action === 'delete';
  if (remove) {
    run(`DELETE FROM ${table} WHERE user_id = ? AND item_type = ? AND item_id = ?`, [userId, cleanType, cleanId]);
    return { active: false, kind, itemType: cleanType, itemId: cleanId };
  }
  const now = new Date().toISOString();
  const safeSnapshot = cleanSnapshot(snapshot);
  run(
    `INSERT INTO ${table} (user_id, item_type, item_id, snapshot, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, item_type, item_id) DO UPDATE SET snapshot = excluded.snapshot`,
    [userId, cleanType, cleanId, JSON.stringify(safeSnapshot), now],
  );
  return { active: true, kind, itemType: cleanType, itemId: cleanId };
}

export function recordProgress(userId, body = {}) {
  const itemType = String(body.itemType || '').trim();
  const itemId = String(body.itemId || '').trim();
  if (!['movie', 'episode'].includes(itemType) || !/^[A-Za-z0-9_.:-]{1,140}$/.test(itemId)) {
    return { error: 'Invalid progress item' };
  }
  let seconds = Number(body.seconds);
  let duration = Number(body.duration);
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  if (!Number.isFinite(duration) || duration < 0) duration = 0;
  seconds = Math.min(seconds, 1_000_000);
  duration = Math.min(duration, 1_000_000);
  if (duration > 0) seconds = Math.min(seconds, duration);
  const percent = duration > 0 ? Math.min(100, Math.round((seconds / duration) * 100)) : 0;
  const snapshot = cleanSnapshot(body.snapshot);
  const seriesId = body.seriesId ? String(body.seriesId).trim().slice(0, 140) : (snapshot.seriesId || null);
  const episodeId = body.episodeId ? String(body.episodeId).trim().slice(0, 140) : (itemType === 'episode' ? itemId : null);
  const title = String(body.title || snapshot.title || '').trim().slice(0, 200);
  const episodeTitle = String(body.episodeTitle || (itemType === 'episode' ? snapshot.title : '') || '').trim().slice(0, 200);
  const now = new Date().toISOString();

  run(
    `INSERT INTO playback_progress (user_id, item_type, item_id, series_id, title, episode_title, snapshot, seconds, duration, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, item_type, item_id) DO UPDATE SET
       series_id = excluded.series_id, title = excluded.title, episode_title = excluded.episode_title,
       snapshot = excluded.snapshot, seconds = excluded.seconds, duration = excluded.duration, updated_at = excluded.updated_at`,
    [userId, itemType, itemId, seriesId, title, episodeTitle, JSON.stringify(snapshot), seconds, duration, now],
  );

  if (seconds >= 0.5) {
    const existing = get('SELECT id FROM watch_history WHERE user_id = ? AND item_type = ? AND item_id = ?', [userId, itemType, itemId]);
    if (existing) {
      run(
        'UPDATE watch_history SET series_id = ?, episode_id = ?, title = ?, episode_title = ?, snapshot = ?, watched_at = ? WHERE id = ?',
        [seriesId, episodeId, title, episodeTitle, JSON.stringify(snapshot), now, existing.id],
      );
    } else {
      run(
        'INSERT INTO watch_history (user_id, item_type, item_id, series_id, episode_id, title, episode_title, snapshot, watched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [userId, itemType, itemId, seriesId, episodeId, title, episodeTitle, JSON.stringify(snapshot), now],
      );
    }
  }

  return {
    itemType,
    itemId,
    seriesId,
    episodeId,
    seconds,
    duration,
    percent,
    updatedAt: now,
  };
}

export function deleteHistoryEntry(userId, id) {
  const numeric = Number.parseInt(id, 10);
  if (!Number.isFinite(numeric)) return { removed: false };
  const result = run('DELETE FROM watch_history WHERE id = ? AND user_id = ?', [numeric, userId]);
  return { removed: result.changes > 0 };
}

export function clearProgressItem(userId, itemType, itemId) {
  if (!itemType || !itemId) return { removed: false };
  const result = run('DELETE FROM playback_progress WHERE user_id = ? AND item_type = ? AND item_id = ?', [userId, String(itemType), String(itemId)]);
  return { removed: result.changes > 0 };
}

export function getLibrary(userId) {
  const favorites = all('SELECT * FROM favorites WHERE user_id = ? ORDER BY created_at DESC', [userId]).map((row) => ({
    itemType: row.item_type,
    itemId: row.item_id,
    type: row.item_type,
    snapshot: parseSnapshotColumn(row.snapshot),
    createdAt: row.created_at,
  }));
  const watchlist = all('SELECT * FROM watchlist WHERE user_id = ? ORDER BY created_at DESC', [userId]).map((row) => ({
    itemType: row.item_type,
    itemId: row.item_id,
    type: row.item_type,
    snapshot: parseSnapshotColumn(row.snapshot),
    createdAt: row.created_at,
  }));
  const progressRows = all('SELECT * FROM playback_progress WHERE user_id = ? ORDER BY updated_at DESC', [userId]).map((row) => ({
    itemType: row.item_type,
    itemId: row.item_id,
    seriesId: row.series_id || null,
    title: row.title || '',
    episodeTitle: row.episode_title || '',
    snapshot: parseSnapshotColumn(row.snapshot),
    seconds: Number(row.seconds || 0),
    duration: Number(row.duration || 0),
    percent: row.duration > 0 ? Math.min(100, Math.round((Number(row.seconds) / Number(row.duration)) * 100)) : 0,
    updatedAt: row.updated_at,
  }));

  const continueWatching = [];
  const seen = new Set();
  for (const entry of progressRows) {
    if (entry.seconds <= 0.5) continue;
    if (entry.duration > 0 && entry.seconds / entry.duration >= 0.96) continue;
    const key = entry.itemType === 'episode' && entry.seriesId ? `series:${entry.seriesId}` : `${entry.itemType}:${entry.itemId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    continueWatching.push(entry);
  }

  const history = all('SELECT * FROM watch_history WHERE user_id = ? ORDER BY watched_at DESC LIMIT 100', [userId]).map((row) => ({
    id: row.id,
    itemType: row.item_type,
    itemId: row.item_id,
    seriesId: row.series_id || null,
    episodeId: row.episode_id || null,
    title: row.title || '',
    episodeTitle: row.episode_title || '',
    snapshot: parseSnapshotColumn(row.snapshot),
    watchedAt: row.watched_at,
  }));

  return {
    favorites,
    watchlist,
    progress: progressRows,
    continueWatching,
    history,
    counts: {
      favorites: favorites.length,
      watchlist: watchlist.length,
      history: history.length,
      continueWatching: continueWatching.length,
    },
  };
}

export function profileStats(userId) {
  const library = getLibrary(userId);
  return {
    favorites: library.counts.favorites,
    watchlist: library.counts.watchlist,
    history: library.counts.history,
    continueWatching: library.counts.continueWatching,
  };
}

export function categoriesWithCounts() {
  return listCategories(false).map((category) => ({
    ...category,
    itemCount: get('SELECT COUNT(*) AS c FROM movies WHERE source = ?', ['local'])?.c || 0,
  }));
}
