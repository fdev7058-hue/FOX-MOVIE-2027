import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import { apiDelete, apiGet, apiPatch, apiPost, formatDate, formatRuntime, safePosterUrl } from '../lib.js';

const ART_OPTIONS = [
  { value: 'signal', label: 'Signal (electric red)' },
  { value: 'ember', label: 'Ember (deep crimson)' },
  { value: 'eclipse', label: 'Eclipse (violet)' },
  { value: 'prism', label: 'Prism (cyan/magenta)' },
  { value: 'horizon', label: 'Horizon (amber/blue)' },
  { value: 'meadow', label: 'Meadow (emerald)' },
];

const CATEGORY_TYPES = [
  { value: 'mixed', label: 'Movies & Series' },
  { value: 'movie', label: 'Movies' },
  { value: 'series', label: 'Series' },
];

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'sparkle' },
  { id: 'movies', label: 'Movies', icon: 'film' },
  { id: 'series', label: 'Series & Episodes', icon: 'tv' },
  { id: 'categories', label: 'Categories', icon: 'list' },
  { id: 'users', label: 'Users', icon: 'users' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

function pick(obj, ...keys) {
  if (!obj) return '';
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null) return value;
  }
  return '';
}

function splitCsv(text) {
  return String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function subtitlesToText(list) {
  if (!Array.isArray(list)) return '';
  return list
    .map((entry) => `${entry?.label || 'Subtitles'} | ${entry?.src || ''}`)
    .join('\n');
}

function textToSubtitles(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const index = line.indexOf('|');
      if (index === -1) return { label: 'Subtitles', src: line.trim() };
      const label = line.slice(0, index).trim() || 'Subtitles';
      const src = line.slice(index + 1).trim();
      return { label, src };
    })
    .filter((entry) => entry.src);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that image file.'));
    reader.readAsDataURL(file);
  });
}

function movieVideo(item) {
  return String(pick(item, 'videoUrl', 'video_url') || '');
}

function moviePoster(item) {
  return String(pick(item, 'poster_url', 'posterUrl') || '');
}

function movieBackdrop(item) {
  return String(pick(item, 'backdrop_url', 'backdropUrl') || '');
}

function movieSynopsis(item) {
  return String(pick(item, 'synopsis', 'overview') || '');
}

function episodeVideo(item) {
  return String(pick(item, 'videoUrl', 'video_url') || '');
}

function movieToForm(item) {
  return {
    editingId: item?.id || null,
    title: String(pick(item, 'title') || ''),
    year: String(pick(item, 'year') || ''),
    genres: Array.isArray(item?.genres) ? item.genres.join(', ') : '',
    rating: item?.rating === undefined || item?.rating === null || item?.rating === 0 ? '' : String(item.rating),
    maturity: String(pick(item, 'maturity') || ''),
    runtime: String(pick(item, 'runtime') || ''),
    director: String(pick(item, 'director') || ''),
    cast: Array.isArray(item?.cast) ? item.cast.join(', ') : '',
    tagline: String(pick(item, 'tagline') || ''),
    synopsis: movieSynopsis(item),
    posterUrl: moviePoster(item),
    backdropUrl: movieBackdrop(item),
    videoUrl: movieVideo(item),
    art: ART_OPTIONS.some((o) => o.value === item?.art) ? item.art : 'signal',
    featured: Boolean(item?.featured),
    trending: Boolean(item?.trending),
    free: Boolean(item?.free),
    subtitles: subtitlesToText(item?.subtitles),
  };
}

function emptyMovieForm() {
  return movieToForm(null);
}

function moviePayload(form) {
  return {
    title: String(form.title || '').trim(),
    year: form.year === '' ? 0 : Number(form.year),
    genres: splitCsv(form.genres),
    rating: form.rating === '' ? 0 : Number(form.rating),
    maturity: String(form.maturity || '').trim(),
    runtime: form.runtime === '' ? 0 : Number(form.runtime),
    director: String(form.director || '').trim(),
    cast: splitCsv(form.cast),
    tagline: String(form.tagline || '').trim(),
    synopsis: String(form.synopsis || '').trim(),
    posterUrl: String(form.posterUrl || '').trim(),
    backdropUrl: String(form.backdropUrl || '').trim(),
    videoUrl: String(form.videoUrl || '').trim(),
    art: form.art,
    featured: Boolean(form.featured),
    trending: Boolean(form.trending),
    free: Boolean(form.free),
    subtitles: textToSubtitles(form.subtitles),
  };
}

function seriesToForm(item) {
  return {
    editingId: item?.id || null,
    title: String(pick(item, 'title') || ''),
    year: String(pick(item, 'year') || ''),
    genres: Array.isArray(item?.genres) ? item.genres.join(', ') : '',
    rating: item?.rating === undefined || item?.rating === null || item?.rating === 0 ? '' : String(item.rating),
    maturity: String(pick(item, 'maturity') || ''),
    overview: String(pick(item, 'overview', 'synopsis') || ''),
    tagline: String(pick(item, 'tagline') || ''),
    director: String(pick(item, 'director') || ''),
    cast: Array.isArray(item?.cast) ? item.cast.join(', ') : '',
    posterUrl: String(pick(item, 'poster_url', 'posterUrl') || ''),
    backdropUrl: String(pick(item, 'backdrop_url', 'backdropUrl') || ''),
    art: ART_OPTIONS.some((o) => o.value === item?.art) ? item.art : 'signal',
    featured: Boolean(item?.featured),
    trending: Boolean(item?.trending),
    free: Boolean(item?.free),
  };
}

function emptySeriesForm() {
  return seriesToForm(null);
}

function seriesPayload(form) {
  return {
    title: String(form.title || '').trim(),
    year: form.year === '' ? 0 : Number(form.year),
    genres: splitCsv(form.genres),
    rating: form.rating === '' ? 0 : Number(form.rating),
    maturity: String(form.maturity || '').trim(),
    overview: String(form.overview || '').trim(),
    tagline: String(form.tagline || '').trim(),
    director: String(form.director || '').trim(),
    cast: splitCsv(form.cast),
    posterUrl: String(form.posterUrl || '').trim(),
    backdropUrl: String(form.backdropUrl || '').trim(),
    art: form.art,
    featured: Boolean(form.featured),
    trending: Boolean(form.trending),
    free: Boolean(form.free),
  };
}

function TextField({ label, value, onChange, type = 'text', placeholder = '', textarea = false, rows = 3, span2 = false, min, max, step, readOnly = false }) {
  return (
    <label className={`field${span2 ? ' form-span-2' : ''}`}>
      <span className="filter-label">{label}</span>
      {textarea ? (
        <textarea className="input" rows={rows} value={value} placeholder={placeholder} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="input" type={type} value={value} placeholder={placeholder} min={min} max={max} step={step} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function SelectField({ label, value, onChange, options }) {
  return (
    <label className="field">
      <span className="filter-label">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function CheckField({ label, checked, onChange }) {
  return (
    <label className="checkbox-field checkbox-row">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function UploadField({ label, value, onChange, wide = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError('Upload a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be 4 MB or smaller.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const result = await apiPost('/api/admin/uploads', { dataUrl });
      if (result?.url) onChange(result.url);
      else setError('Upload failed.');
    } catch (err) {
      setError(err?.message || 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const preview = value ? safePosterUrl(value) : '';
  return (
    <div className="field">
      <span className="filter-label">{label}</span>
      <div className="upload-row">
        {preview ? (
          <span className={`thumb-preview${wide ? ' thumb-preview--wide' : ''}`}>
            <img src={preview} alt="" loading="lazy" />
          </span>
        ) : null}
        <input className="input" type="text" value={value} placeholder="https://… or upload an image" onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="file-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Icon name="upload" size={14} /> {busy ? 'Uploading…' : 'Upload'}
        </button>
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleFile} />
      </div>
      {error ? <span className="form-error">{error}</span> : null}
    </div>
  );
}

function DangerButton({ label, onConfirm }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(timer);
  }, [armed]);

  if (armed) {
    return (
      <button type="button" className="btn btn--danger btn--tiny" onClick={() => { setArmed(false); onConfirm?.(); }}>
        Confirm delete
      </button>
    );
  }
  return (
    <button type="button" className="btn btn--ghost btn--tiny" onClick={() => setArmed(true)}>
      <Icon name="trash" size={14} /> {label}
    </button>
  );
}

export default function AdminDashboard({ user, onRequireAuth, onNavigate, onToast }) {
  const isAdmin = user?.role === 'admin';
  const [tab, setTab] = useState('overview');
  const [refreshKey, setRefreshKey] = useState(0);
  const [stats, setStats] = useState(null);
  const [movies, setMovies] = useState([]);
  const [seriesList, setSeriesList] = useState([]);
  const [categories, setCategories] = useState([]);
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [movieForm, setMovieForm] = useState(null);
  const [seriesForm, setSeriesForm] = useState(null);
  const [seriesDetail, setSeriesDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [seasonForm, setSeasonForm] = useState(null);
  const [episodeForm, setEpisodeForm] = useState(null);
  const [catForm, setCatForm] = useState(null);
  const [settingsForm, setSettingsForm] = useState({ siteNotice: '', featuredLimit: '10' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const bump = useCallback(() => setRefreshKey((key) => key + 1), []);
  const notify = useCallback((message, tone = 'success') => {
    onToast?.(message, tone);
  }, [onToast]);

  const run = useCallback(async (task, message) => {
    setBusy(true);
    setFormError('');
    try {
      await task();
      if (message) notify(message, 'success');
      bump();
      return true;
    } catch (err) {
      const messageText = err?.message || 'Request failed.';
      setFormError(messageText);
      notify(messageText, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }, [bump, notify]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    apiGet('/api/admin/stats')
      .then((data) => { if (!cancelled) setStats(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAdmin, refreshKey]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    const load = async () => {
      try {
        if (tab === 'movies') {
          const data = await apiGet('/api/admin/movies');
          if (!cancelled) setMovies(data?.items || []);
        } else if (tab === 'series') {
          const data = await apiGet('/api/admin/series');
          if (!cancelled) setSeriesList(data?.items || []);
        } else if (tab === 'categories') {
          const data = await apiGet('/api/admin/categories');
          if (!cancelled) setCategories(data?.items || []);
        } else if (tab === 'users') {
          const data = await apiGet('/api/admin/users');
          if (!cancelled) setUsers(data?.items || []);
        } else if (tab === 'settings') {
          const data = await apiGet('/api/admin/settings');
          if (!cancelled) {
            setSettings(data || null);
            setSettingsForm({
              siteNotice: String(data?.siteNotice || ''),
              featuredLimit: String(data?.featuredLimit ?? 10),
            });
          }
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Could not load admin data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [tab, isAdmin, refreshKey]);

  const openSeriesDetail = useCallback(async (seriesId) => {
    setDetailLoading(true);
    setError('');
    try {
      const data = await apiGet(`/api/admin/series/${encodeURIComponent(seriesId)}`);
      setSeriesDetail(data || null);
    } catch (err) {
      setError(err?.message || 'Could not load this series.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  /* ---------- Movies ---------- */

  const submitMovie = async (event) => {
    event.preventDefault();
    if (!movieForm) return;
    if (!String(movieForm.title || '').trim()) {
      setFormError('Title is required.');
      notify('Title is required.', 'error');
      return;
    }
    const payload = moviePayload(movieForm);
    const editingId = movieForm.editingId;
    const ok = await run(
      () => (editingId
        ? apiPatch(`/api/admin/movies/${encodeURIComponent(editingId)}`, payload)
        : apiPost('/api/admin/movies', payload)),
      editingId ? 'Movie updated.' : 'Movie added.',
    );
    if (ok) setMovieForm(null);
  };

  const toggleMovieFlag = (item, key) => {
    const payload = { ...moviePayload(movieToForm(item)), [key]: !item?.[key] };
    run(() => apiPatch(`/api/admin/movies/${encodeURIComponent(item.id)}`, payload), `${key === 'featured' ? 'Featured' : key === 'trending' ? 'Trending' : 'Free'} updated.`);
  };

  const deleteMovie = (item) => {
    run(() => apiDelete(`/api/admin/movies/${encodeURIComponent(item.id)}`), 'Movie deleted.');
  };

  /* ---------- Series ---------- */

  const submitSeries = async (event) => {
    event.preventDefault();
    if (!seriesForm) return;
    if (!String(seriesForm.title || '').trim()) {
      setFormError('Series title is required.');
      notify('Series title is required.', 'error');
      return;
    }
    const payload = seriesPayload(seriesForm);
    const editingId = seriesForm.editingId;
    const ok = await run(
      () => (editingId
        ? apiPatch(`/api/admin/series/${encodeURIComponent(editingId)}`, payload)
        : apiPost('/api/admin/series', payload)),
      editingId ? 'Series updated.' : 'Series added.',
    );
    if (ok) setSeriesForm(null);
  };

  const toggleSeriesFlag = (item, key) => {
    const payload = { ...seriesPayload(seriesToForm(item)), [key]: !item?.[key] };
    run(() => apiPatch(`/api/admin/series/${encodeURIComponent(item.id)}`, payload), `${key === 'featured' ? 'Featured' : key === 'trending' ? 'Trending' : 'Free'} updated.`);
  };

  const deleteSeries = async (item) => {
    const ok = await run(() => apiDelete(`/api/admin/series/${encodeURIComponent(item.id)}`), 'Series deleted.');
    if (ok && seriesDetail?.item?.id === item.id) {
      setSeriesDetail(null);
      setSeasonForm(null);
      setEpisodeForm(null);
    }
  };

  /* ---------- Seasons & Episodes ---------- */

  const startAddSeason = (detail) => {
    const nextNumber = (detail?.seasons || []).reduce((max, season) => Math.max(max, Number(season.seasonNumber) || 0), 0) + 1;
    setSeasonForm({ editingId: null, seriesId: detail.item.id, seasonNumber: String(nextNumber), name: '', airYear: '', overview: '', posterUrl: '' });
    setEpisodeForm(null);
    setFormError('');
  };

  const startEditSeason = (season, seriesId) => {
    setSeasonForm({
      editingId: season.id,
      seriesId,
      seasonNumber: String(season.seasonNumber ?? 0),
      name: String(season.name || ''),
      airYear: String(season.airYear ?? ''),
      overview: String(season.overview || ''),
      posterUrl: String(pick(season, 'poster_url', 'posterUrl') || ''),
    });
    setEpisodeForm(null);
    setFormError('');
  };

  const submitSeason = async (event) => {
    event.preventDefault();
    if (!seasonForm) return;
    const seriesId = seasonForm.seriesId;
    const payload = {
      seasonNumber: seasonForm.seasonNumber === '' ? 0 : Number(seasonForm.seasonNumber),
      name: String(seasonForm.name || '').trim() || `Season ${seasonForm.seasonNumber || 0}`,
      airYear: seasonForm.airYear === '' ? null : Number(seasonForm.airYear),
      overview: String(seasonForm.overview || '').trim(),
      posterUrl: String(seasonForm.posterUrl || '').trim(),
    };
    const editingId = seasonForm.editingId;
    const ok = await run(
      () => (editingId
        ? apiPatch(`/api/admin/seasons/${encodeURIComponent(editingId)}`, payload)
        : apiPost(`/api/admin/series/${encodeURIComponent(seriesId)}/seasons`, payload)),
      editingId ? 'Season updated.' : 'Season created.',
    );
    if (ok) {
      setSeasonForm(null);
      if (seriesId) await openSeriesDetail(seriesId);
    }
  };

  const deleteSeason = async (seasonId, seriesId) => {
    const ok = await run(() => apiDelete(`/api/admin/seasons/${encodeURIComponent(seasonId)}`), 'Season deleted.');
    if (ok && seriesId) await openSeriesDetail(seriesId);
  };

  const startAddEpisode = (seriesId, season) => {
    const nextNumber = (season?.episodes || []).reduce((max, ep) => Math.max(max, Number(ep.episodeNumber) || 0), 0) + 1;
    setEpisodeForm({
      editingId: null,
      seriesId,
      seasonId: season.id,
      episodeNumber: String(nextNumber),
      title: '',
      overview: '',
      runtime: '',
      airDate: '',
      stillUrl: '',
      videoUrl: '',
      free: false,
      subtitles: '',
    });
    setSeasonForm(null);
    setFormError('');
  };

  const startEditEpisode = (seriesId, season, ep) => {
    setEpisodeForm({
      editingId: ep.id,
      seriesId,
      seasonId: season.id,
      episodeNumber: String(ep.episodeNumber ?? 0),
      title: String(ep.title || ''),
      overview: String(pick(ep, 'overview', 'synopsis') || ''),
      runtime: String(pick(ep, 'runtime') || ''),
      airDate: String(pick(ep, 'airDate', 'air_date') || ''),
      stillUrl: String(pick(ep, 'still_url', 'stillUrl') || ''),
      videoUrl: episodeVideo(ep),
      free: Boolean(ep.free),
      subtitles: subtitlesToText(ep.subtitles),
    });
    setSeasonForm(null);
    setFormError('');
  };

  const submitEpisode = async (event) => {
    event.preventDefault();
    if (!episodeForm) return;
    if (!String(episodeForm.title || '').trim()) {
      setFormError('Episode title is required.');
      notify('Episode title is required.', 'error');
      return;
    }
    const payload = {
      episodeNumber: episodeForm.episodeNumber === '' ? 0 : Number(episodeForm.episodeNumber),
      title: String(episodeForm.title || '').trim(),
      overview: String(episodeForm.overview || '').trim(),
      runtime: episodeForm.runtime === '' ? 0 : Number(episodeForm.runtime),
      airDate: String(episodeForm.airDate || '').trim(),
      stillUrl: String(episodeForm.stillUrl || '').trim(),
      videoUrl: String(episodeForm.videoUrl || '').trim(),
      free: Boolean(episodeForm.free),
      subtitles: textToSubtitles(episodeForm.subtitles),
    };
    const editingId = episodeForm.editingId;
    const seriesId = episodeForm.seriesId;
    const seasonId = episodeForm.seasonId;
    const ok = await run(
      () => (editingId
        ? apiPatch(`/api/admin/episodes/${encodeURIComponent(editingId)}`, payload)
        : apiPost(`/api/admin/seasons/${encodeURIComponent(seasonId)}/episodes`, payload)),
      editingId ? 'Episode updated.' : 'Episode added.',
    );
    if (ok) {
      setEpisodeForm(null);
      if (seriesId) await openSeriesDetail(seriesId);
    }
  };

  const deleteEpisode = async (episodeId, seriesId) => {
    const ok = await run(() => apiDelete(`/api/admin/episodes/${encodeURIComponent(episodeId)}`), 'Episode deleted.');
    if (ok && seriesId) await openSeriesDetail(seriesId);
  };

  /* ---------- Categories ---------- */

  const openCategoryForm = (category) => {
    setFormError('');
    if (!category) {
      setCatForm({ editingSlug: null, core: false, slug: '', name: '', description: '', genre: '', contentType: 'mixed', sortOrder: '0', active: true });
      return;
    }
    setCatForm({
      editingSlug: category.slug,
      core: Boolean(category.core || category.isCore || category.is_core),
      slug: category.slug,
      name: String(category.name || ''),
      description: String(category.description || ''),
      genre: String(category.genre || ''),
      contentType: String(category.contentType || category.content_type || 'mixed'),
      sortOrder: String(pick(category, 'sortOrder', 'sort_order') ?? 0),
      active: category.active !== false && category.active !== 0,
    });
  };

  const submitCategory = async (event) => {
    event.preventDefault();
    if (!catForm) return;
    if (!catForm.editingSlug && !/^[a-z0-9-]+$/.test(String(catForm.slug || '').trim())) {
      setFormError('Slug must be lowercase letters, numbers and hyphens.');
      notify('Slug must be lowercase letters, numbers and hyphens.', 'error');
      return;
    }
    const payload = {
      name: String(catForm.name || '').trim(),
      description: String(catForm.description || '').trim(),
      genre: String(catForm.genre || '').trim(),
      contentType: catForm.contentType,
      sortOrder: catForm.sortOrder === '' ? 0 : Number(catForm.sortOrder),
      active: Boolean(catForm.active),
    };
    const editingSlug = catForm.editingSlug;
    const ok = await run(
      () => (editingSlug
        ? apiPatch(`/api/admin/categories/${encodeURIComponent(editingSlug)}`, payload)
        : apiPost('/api/admin/categories', { ...payload, slug: String(catForm.slug || '').trim() })),
      editingSlug ? 'Category updated.' : 'Category created.',
    );
    if (ok) setCatForm(null);
  };

  const deleteCategory = (category) => {
    run(() => apiDelete(`/api/admin/categories/${encodeURIComponent(category.slug)}`), 'Category deleted.');
  };

  /* ---------- Users ---------- */

  const changeRole = (target, nextRole) => {
    run(() => apiPatch(`/api/admin/users/${encodeURIComponent(target.id)}`, { role: nextRole }), nextRole === 'admin' ? 'User promoted to administrator.' : 'Administrator changed to user.');
  };

  const deleteUser = (target) => {
    run(() => apiDelete(`/api/admin/users/${encodeURIComponent(target.id)}`), 'User account deleted.');
  };

  /* ---------- Settings ---------- */

  const submitSettings = async (event) => {
    event.preventDefault();
    const featuredLimit = Math.min(20, Math.max(3, Number(settingsForm.featuredLimit) || 10));
    const payload = { siteNotice: String(settingsForm.siteNotice || '').trim(), featuredLimit };
    const ok = await run(() => apiPatch('/api/admin/settings', payload), 'Settings saved.');
    if (ok) {
      const fresh = await apiGet('/api/admin/settings').catch(() => null);
      if (fresh) setSettings(fresh);
    }
  };

  /* ---------- Access gates ---------- */

  if (!user) {
    return (
      <section className="page page-enter">
        <div className="empty-state">
          <span className="empty-state__icon"><Icon name="shield" size={28} /></span>
          <h3>Administrator access required</h3>
          <p>Sign in with an administrator account to open the FOX MOVIE dashboard.</p>
          <button type="button" className="btn btn--primary" onClick={() => onRequireAuth?.('login')}>Sign In</button>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="page page-enter">
        <div className="empty-state">
          <span className="empty-state__icon"><Icon name="lock" size={28} /></span>
          <h3>Access denied</h3>
          <p>Your account does not have administrator permissions. The dashboard is limited to administrators.</p>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate?.('/')}>Back to FOX MOVIE</button>
        </div>
      </section>
    );
  }

  const statCards = [
    { label: 'Movies', value: Number(stats?.movies ?? 0) },
    { label: 'Series', value: Number(stats?.series ?? 0) },
    { label: 'Seasons', value: Number(stats?.seasons ?? 0) },
    { label: 'Episodes', value: Number(stats?.episodes ?? 0) },
    { label: 'Categories', value: Number(stats?.categories ?? 0) },
    { label: 'Users', value: Number(stats?.users ?? 0) },
    { label: 'Administrators', value: Number(stats?.admins ?? 0) },
    { label: 'Favorites', value: Number(stats?.favorites ?? 0) },
    { label: 'Watchlist saves', value: Number(stats?.watchlist ?? 0) },
    { label: 'Playback progress', value: Number(stats?.progress ?? 0) },
    { label: 'History entries', value: Number(stats?.history ?? 0) },
    { label: 'Playable movies', value: Number(stats?.playableMovies ?? 0) },
    { label: 'Playable episodes', value: Number(stats?.playableEpisodes ?? 0) },
  ];

  const tmdb = settings?.tmdb || null;

  return (
    <div className="admin-shell page-enter">
      <aside className="admin-side">
        <span className="admin-side__label">Dashboard</span>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`admin-nav-item${tab === item.id ? ' is-active' : ''}`}
            onClick={() => { setTab(item.id); setFormError(''); }}
          >
            <Icon name={item.icon} size={16} /> {item.label}
          </button>
        ))}
        <button type="button" className="admin-nav-item" onClick={() => onNavigate?.('/')}>
          <Icon name="arrowLeft" size={16} /> Back to site
        </button>
      </aside>

      <div className="admin-main">
        <div className="admin-head">
          <div>
            <span className="eyebrow">FOX MOVIE Admin</span>
            <h1 className="page-title">{TABS.find((item) => item.id === tab)?.label || 'Dashboard'}</h1>
            <p className="page-desc">Signed in as {user.displayName || user.username || user.email}.</p>
          </div>
        </div>

        {error ? (
          <div className="notice notice--error" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn--ghost btn--tiny" onClick={bump}>Retry</button>
          </div>
        ) : null}

        {tab === 'overview' && (
          <div className="admin-panel">
            <div className="admin-panel__head">
              <h3 className="admin-panel__title">Library statistics</h3>
              <button type="button" className="btn btn--ghost btn--tiny" onClick={bump}><Icon name="refresh" size={14} /> Refresh</button>
            </div>
            <div className="stat-grid">
              {statCards.map((card) => (
                <div className="stat-card" key={card.label}>
                  <span className="stat-card__label">{card.label}</span>
                  <strong className="stat-card__value">{card.value}</strong>
                </div>
              ))}
            </div>
            <div className="notice" style={{ marginTop: 16 }}>
              <span>
                {stats?.tmdbConfigured
                  ? 'Metadata provider: TMDB is configured.'
                  : 'Metadata provider: TMDB is not configured. Add TMDB_API_KEY or TMDB_BEARER_TOKEN in Settings → Environment variables to enable live metadata.'}
              </span>
            </div>
          </div>
        )}

        {tab === 'movies' && (
          <>
            {movieForm && (
              <div className="admin-panel">
                <div className="admin-panel__head">
                  <h3 className="admin-panel__title">{movieForm.editingId ? 'Edit movie' : 'Add movie'}</h3>
                  <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setMovieForm(null); setFormError(''); }}>
                    <Icon name="x" size={14} /> Cancel
                  </button>
                </div>
                <form className="admin-form" onSubmit={submitMovie}>
                  <div className="form-grid">
                    <TextField label="Title *" value={movieForm.title} onChange={(v) => setMovieForm((f) => ({ ...f, title: v }))} placeholder="Official title" />
                    <TextField label="Release year" type="number" min={1900} max={2100} value={movieForm.year} onChange={(v) => setMovieForm((f) => ({ ...f, year: v }))} />
                    <TextField label="Genres (comma separated)" value={movieForm.genres} onChange={(v) => setMovieForm((f) => ({ ...f, genres: v }))} placeholder="Action, Drama" />
                    <TextField label="Rating (0–10)" type="number" step="0.1" min={0} max={10} value={movieForm.rating} onChange={(v) => setMovieForm((f) => ({ ...f, rating: v }))} />
                    <TextField label="Maturity rating" value={movieForm.maturity} onChange={(v) => setMovieForm((f) => ({ ...f, maturity: v }))} placeholder="PG-13" />
                    <TextField label="Duration (minutes)" type="number" min={0} value={movieForm.runtime} onChange={(v) => setMovieForm((f) => ({ ...f, runtime: v }))} />
                    <TextField label="Director" value={movieForm.director} onChange={(v) => setMovieForm((f) => ({ ...f, director: v }))} />
                    <TextField label="Cast (comma separated)" value={movieForm.cast} onChange={(v) => setMovieForm((f) => ({ ...f, cast: v }))} placeholder="Actor One, Actor Two" />
                    <TextField label="Tagline" span2 value={movieForm.tagline} onChange={(v) => setMovieForm((f) => ({ ...f, tagline: v }))} />
                    <TextField label="Synopsis" textarea rows={4} span2 value={movieForm.synopsis} onChange={(v) => setMovieForm((f) => ({ ...f, synopsis: v }))} />
                    <SelectField label="Artwork style" value={movieForm.art} options={ART_OPTIONS} onChange={(v) => setMovieForm((f) => ({ ...f, art: v }))} />
                    <UploadField label="Poster" value={movieForm.posterUrl} onChange={(v) => setMovieForm((f) => ({ ...f, posterUrl: v }))} />
                    <UploadField label="Backdrop" wide value={movieForm.backdropUrl} onChange={(v) => setMovieForm((f) => ({ ...f, backdropUrl: v }))} />
                    <TextField label="Authorized video URL (MP4/WebM, HLS .m3u8 or official YouTube embed)" span2 value={movieForm.videoUrl} onChange={(v) => setMovieForm((f) => ({ ...f, videoUrl: v }))} placeholder="https://… or /uploads/…" />
                    <TextField label="Subtitles (one per line: Label | URL)" textarea rows={2} span2 value={movieForm.subtitles} onChange={(v) => setMovieForm((f) => ({ ...f, subtitles: v }))} placeholder="English | https://…/en.vtt" />
                  </div>
                  <div className="checkbox-row">
                    <CheckField label="Featured on homepage" checked={movieForm.featured} onChange={(v) => setMovieForm((f) => ({ ...f, featured: v }))} />
                    <CheckField label="Trending" checked={movieForm.trending} onChange={(v) => setMovieForm((f) => ({ ...f, trending: v }))} />
                    <CheckField label="Free" checked={movieForm.free} onChange={(v) => setMovieForm((f) => ({ ...f, free: v }))} />
                  </div>
                  {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                  <div className="form-actions">
                    <button type="submit" className="btn btn--primary" disabled={busy}>
                      {busy ? 'Saving…' : movieForm.editingId ? 'Save changes' : 'Add movie'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="admin-panel">
              <div className="admin-panel__head">
                <h3 className="admin-panel__title">Movies ({movies.length})</h3>
                <div className="row-actions">
                  <button type="button" className="btn btn--primary btn--tiny" onClick={() => { setMovieForm(emptyMovieForm()); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                    <Icon name="plus" size={14} /> Add movie
                  </button>
                </div>
              </div>
              {loading ? (
                <div className="loading-block"><span className="spinner" aria-hidden="true" /><p className="muted-text">Loading movies…</p></div>
              ) : movies.length === 0 ? (
                <p className="muted-text">No movies in the library yet. Add the first one above, or connect TMDB metadata.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>Title</th><th>Genres</th><th>Rating</th><th>Stream</th><th>Flags</th><th aria-label="Actions" /></tr>
                    </thead>
                    <tbody>
                      {movies.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="data-table__title">{item.title}</div>
                            <div className="data-table__sub">{[pick(item, 'year'), pick(item, 'runtime') ? formatRuntime(Number(item.runtime)) : null].filter(Boolean).join(' · ') || '—'}</div>
                          </td>
                          <td>{(item.genres || []).slice(0, 3).join(', ') || '—'}</td>
                          <td>{item.rating ? `${Number(item.rating).toFixed(1)}/10` : '—'}</td>
                          <td>
                            {movieVideo(item)
                              ? <span className="status-pill status-pill--ok">Ready</span>
                              : <span className="status-pill status-pill--warn">No stream</span>}
                          </td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className={`chip${item.featured ? ' is-active' : ''}`} onClick={() => toggleMovieFlag(item, 'featured')}>Featured</button>
                              <button type="button" className={`chip${item.trending ? ' is-active' : ''}`} onClick={() => toggleMovieFlag(item, 'trending')}>Trending</button>
                            </div>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setMovieForm(movieToForm(item)); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                                <Icon name="edit" size={14} /> Edit
                              </button>
                              <DangerButton label="Delete" onConfirm={() => deleteMovie(item)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'series' && (
          <>
            {seriesForm && (
              <div className="admin-panel">
                <div className="admin-panel__head">
                  <h3 className="admin-panel__title">{seriesForm.editingId ? 'Edit series' : 'Add series'}</h3>
                  <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setSeriesForm(null); setFormError(''); }}>
                    <Icon name="x" size={14} /> Cancel
                  </button>
                </div>
                <form className="admin-form" onSubmit={submitSeries}>
                  <div className="form-grid">
                    <TextField label="Series title *" value={seriesForm.title} onChange={(v) => setSeriesForm((f) => ({ ...f, title: v }))} placeholder="Official series title" />
                    <TextField label="First air year" type="number" min={1900} max={2100} value={seriesForm.year} onChange={(v) => setSeriesForm((f) => ({ ...f, year: v }))} />
                    <TextField label="Genres (comma separated)" value={seriesForm.genres} onChange={(v) => setSeriesForm((f) => ({ ...f, genres: v }))} placeholder="Drama, Anime" />
                    <TextField label="Rating (0–10)" type="number" step="0.1" min={0} max={10} value={seriesForm.rating} onChange={(v) => setSeriesForm((f) => ({ ...f, rating: v }))} />
                    <TextField label="Maturity rating" value={seriesForm.maturity} onChange={(v) => setSeriesForm((f) => ({ ...f, maturity: v }))} placeholder="TV-14" />
                    <TextField label="Director / Creator" value={seriesForm.director} onChange={(v) => setSeriesForm((f) => ({ ...f, director: v }))} />
                    <TextField label="Cast (comma separated)" value={seriesForm.cast} onChange={(v) => setSeriesForm((f) => ({ ...f, cast: v }))} />
                    <TextField label="Tagline" value={seriesForm.tagline} onChange={(v) => setSeriesForm((f) => ({ ...f, tagline: v }))} />
                    <TextField label="Overview" textarea rows={4} span2 value={seriesForm.overview} onChange={(v) => setSeriesForm((f) => ({ ...f, overview: v }))} />
                    <SelectField label="Artwork style" value={seriesForm.art} options={ART_OPTIONS} onChange={(v) => setSeriesForm((f) => ({ ...f, art: v }))} />
                    <UploadField label="Poster" value={seriesForm.posterUrl} onChange={(v) => setSeriesForm((f) => ({ ...f, posterUrl: v }))} />
                    <UploadField label="Backdrop" wide value={seriesForm.backdropUrl} onChange={(v) => setSeriesForm((f) => ({ ...f, backdropUrl: v }))} />
                  </div>
                  <div className="checkbox-row">
                    <CheckField label="Featured on homepage" checked={seriesForm.featured} onChange={(v) => setSeriesForm((f) => ({ ...f, featured: v }))} />
                    <CheckField label="Trending" checked={seriesForm.trending} onChange={(v) => setSeriesForm((f) => ({ ...f, trending: v }))} />
                    <CheckField label="Free" checked={seriesForm.free} onChange={(v) => setSeriesForm((f) => ({ ...f, free: v }))} />
                  </div>
                  {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                  <div className="form-actions">
                    <button type="submit" className="btn btn--primary" disabled={busy}>
                      {busy ? 'Saving…' : seriesForm.editingId ? 'Save changes' : 'Add series'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="admin-panel">
              <div className="admin-panel__head">
                <h3 className="admin-panel__title">Series ({seriesList.length})</h3>
                <div className="row-actions">
                  <button type="button" className="btn btn--primary btn--tiny" onClick={() => { setSeriesForm(emptySeriesForm()); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                    <Icon name="plus" size={14} /> Add series
                  </button>
                </div>
              </div>
              {loading ? (
                <div className="loading-block"><span className="spinner" aria-hidden="true" /><p className="muted-text">Loading series…</p></div>
              ) : seriesList.length === 0 ? (
                <p className="muted-text">No series yet. Add a series, then create seasons and episodes.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>Series</th><th>Genres</th><th>Seasons</th><th>Flags</th><th aria-label="Actions" /></tr>
                    </thead>
                    <tbody>
                      {seriesList.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="data-table__title">{item.title}</div>
                            <div className="data-table__sub">{pick(item, 'year') || '—'}</div>
                          </td>
                          <td>{(item.genres || []).slice(0, 3).join(', ') || '—'}</td>
                          <td>{Number(pick(item, 'seasonCount', 'season_count') || 0)}</td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className={`chip${item.featured ? ' is-active' : ''}`} onClick={() => toggleSeriesFlag(item, 'featured')}>Featured</button>
                              <button type="button" className={`chip${item.trending ? ' is-active' : ''}`} onClick={() => toggleSeriesFlag(item, 'trending')}>Trending</button>
                            </div>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className="btn btn--primary btn--tiny" onClick={() => openSeriesDetail(item.id)}>
                                <Icon name="tv" size={14} /> Seasons
                              </button>
                              <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setSeriesForm(seriesToForm(item)); setFormError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                                <Icon name="edit" size={14} /> Edit
                              </button>
                              <DangerButton label="Delete" onConfirm={() => deleteSeries(item)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {detailLoading ? (
              <div className="admin-panel"><div className="loading-block"><span className="spinner" aria-hidden="true" /><p className="muted-text">Loading seasons…</p></div></div>
            ) : null}

            {seriesDetail && !detailLoading && (
              <div className="admin-panel">
                <div className="admin-panel__head">
                  <div>
                    <h3 className="admin-panel__title">{seriesDetail.item?.title} · Seasons</h3>
                    <p className="muted-text">{(seriesDetail.seasons || []).length} season(s) · manage episodes and authorized sources</p>
                  </div>
                  <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setSeriesDetail(null); setSeasonForm(null); setEpisodeForm(null); }}>
                    <Icon name="x" size={14} /> Close
                  </button>
                </div>

                {seasonForm && (
                  <form className="admin-form" onSubmit={submitSeason}>
                    <h4 className="admin-panel__title">{seasonForm.editingId ? 'Edit season' : 'Create season'}</h4>
                    <div className="form-grid form-grid--3">
                      <TextField label="Season number *" type="number" min={0} value={seasonForm.seasonNumber} onChange={(v) => setSeasonForm((f) => ({ ...f, seasonNumber: v }))} />
                      <TextField label="Season name" value={seasonForm.name} onChange={(v) => setSeasonForm((f) => ({ ...f, name: v }))} placeholder="Season 1" />
                      <TextField label="Air year" type="number" min={1900} max={2100} value={seasonForm.airYear} onChange={(v) => setSeasonForm((f) => ({ ...f, airYear: v }))} />
                      <TextField label="Overview" textarea rows={2} span2 value={seasonForm.overview} onChange={(v) => setSeasonForm((f) => ({ ...f, overview: v }))} />
                      <UploadField label="Season poster" value={seasonForm.posterUrl} onChange={(v) => setSeasonForm((f) => ({ ...f, posterUrl: v }))} />
                    </div>
                    {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                    <div className="form-actions">
                      <button type="submit" className="btn btn--primary btn--tiny" disabled={busy}>{busy ? 'Saving…' : seasonForm.editingId ? 'Save season' : 'Create season'}</button>
                      <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setSeasonForm(null); setFormError(''); }}>Cancel</button>
                    </div>
                  </form>
                )}

                {episodeForm && (
                  <form className="admin-form" onSubmit={submitEpisode}>
                    <h4 className="admin-panel__title">{episodeForm.editingId ? 'Edit episode' : 'Add episode'}</h4>
                    <div className="form-grid form-grid--3">
                      <TextField label="Episode number *" type="number" min={0} value={episodeForm.episodeNumber} onChange={(v) => setEpisodeForm((f) => ({ ...f, episodeNumber: v }))} />
                      <TextField label="Episode title *" span2 value={episodeForm.title} onChange={(v) => setEpisodeForm((f) => ({ ...f, title: v }))} placeholder="Episode title" />
                      <TextField label="Overview" textarea rows={3} span2 value={episodeForm.overview} onChange={(v) => setEpisodeForm((f) => ({ ...f, overview: v }))} />
                      <TextField label="Duration (minutes)" type="number" min={0} value={episodeForm.runtime} onChange={(v) => setEpisodeForm((f) => ({ ...f, runtime: v }))} />
                      <TextField label="Air date" value={episodeForm.airDate} onChange={(v) => setEpisodeForm((f) => ({ ...f, airDate: v }))} placeholder="YYYY-MM-DD" />
                      <UploadField label="Episode thumbnail" wide value={episodeForm.stillUrl} onChange={(v) => setEpisodeForm((f) => ({ ...f, stillUrl: v }))} />
                      <TextField label="Authorized video URL (MP4/WebM, HLS .m3u8 or official YouTube embed)" span2 value={episodeForm.videoUrl} onChange={(v) => setEpisodeForm((f) => ({ ...f, videoUrl: v }))} placeholder="https://… or /uploads/…" />
                      <TextField label="Subtitles (one per line: Label | URL)" textarea rows={2} span2 value={episodeForm.subtitles} onChange={(v) => setEpisodeForm((f) => ({ ...f, subtitles: v }))} placeholder="English | https://…/en.vtt" />
                    </div>
                    <div className="checkbox-row">
                      <CheckField label="Free episode" checked={episodeForm.free} onChange={(v) => setEpisodeForm((f) => ({ ...f, free: v }))} />
                    </div>
                    {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                    <div className="form-actions">
                      <button type="submit" className="btn btn--primary btn--tiny" disabled={busy}>{busy ? 'Saving…' : episodeForm.editingId ? 'Save episode' : 'Add episode'}</button>
                      <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setEpisodeForm(null); setFormError(''); }}>Cancel</button>
                    </div>
                  </form>
                )}

                <div className="row-actions" style={{ marginBottom: 12 }}>
                  <button type="button" className="btn btn--primary btn--tiny" onClick={() => startAddSeason(seriesDetail)}>
                    <Icon name="plus" size={14} /> Add season
                  </button>
                </div>

                {(seriesDetail.seasons || []).length === 0 ? (
                  <p className="muted-text">This series has no seasons yet. Create a season to add episodes.</p>
                ) : (seriesDetail.seasons || []).map((season) => (
                  <div className="admin-panel" key={season.id} style={{ marginTop: 14 }}>
                    <div className="admin-panel__head">
                      <div>
                        <h4 className="admin-panel__title">{season.name || `Season ${season.seasonNumber}`}</h4>
                        <p className="muted-text">Season {season.seasonNumber} · {(season.episodes || []).length} episode(s){season.airYear ? ` · ${season.airYear}` : ''}</p>
                      </div>
                      <div className="row-actions">
                        <button type="button" className="btn btn--primary btn--tiny" onClick={() => startAddEpisode(seriesDetail.item.id, season)}>
                          <Icon name="plus" size={14} /> Add episode
                        </button>
                        <button type="button" className="btn btn--ghost btn--tiny" onClick={() => startEditSeason(season, seriesDetail.item.id)}>
                          <Icon name="edit" size={14} /> Edit season
                        </button>
                        <DangerButton label="Delete season" onConfirm={() => deleteSeason(season.id, seriesDetail.item.id)} />
                      </div>
                    </div>
                    {(season.episodes || []).length === 0 ? (
                      <p className="muted-text">No episodes in this season yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr><th>#</th><th>Episode</th><th>Duration</th><th>Stream</th><th aria-label="Actions" /></tr>
                          </thead>
                          <tbody>
                            {(season.episodes || []).map((ep) => (
                              <tr key={ep.id}>
                                <td>{ep.episodeNumber}</td>
                                <td>
                                  <div className="data-table__title">{ep.title}</div>
                                  <div className="data-table__sub">{String(pick(ep, 'overview', 'synopsis') || '').slice(0, 90) || '—'}</div>
                                </td>
                                <td>{ep.runtime ? formatRuntime(Number(ep.runtime)) : '—'}</td>
                                <td>
                                  {episodeVideo(ep)
                                    ? <span className="status-pill status-pill--ok">Ready</span>
                                    : <span className="status-pill status-pill--warn">No stream</span>}
                                </td>
                                <td>
                                  <div className="row-actions">
                                    <button type="button" className="btn btn--ghost btn--tiny" onClick={() => startEditEpisode(seriesDetail.item.id, season, ep)}>
                                      <Icon name="edit" size={14} /> Edit
                                    </button>
                                    <DangerButton label="Delete" onConfirm={() => deleteEpisode(ep.id, seriesDetail.item.id)} />
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'categories' && (
          <>
            {catForm && (
              <div className="admin-panel">
                <div className="admin-panel__head">
                  <h3 className="admin-panel__title">{catForm.editingSlug ? 'Edit category' : 'Add category'}</h3>
                  <button type="button" className="btn btn--ghost btn--tiny" onClick={() => { setCatForm(null); setFormError(''); }}>
                    <Icon name="x" size={14} /> Cancel
                  </button>
                </div>
                <form className="admin-form" onSubmit={submitCategory}>
                  <div className="form-grid">
                    <TextField label="Slug *" value={catForm.slug} readOnly={Boolean(catForm.editingSlug)} onChange={(v) => setCatForm((f) => ({ ...f, slug: v }))} placeholder="e.g. action" />
                    <TextField label="Name *" value={catForm.name} onChange={(v) => setCatForm((f) => ({ ...f, name: v }))} placeholder="Action" />
                    <TextField label="Description" span2 value={catForm.description} onChange={(v) => setCatForm((f) => ({ ...f, description: v }))} />
                    <TextField label="Genre filter" value={catForm.genre} onChange={(v) => setCatForm((f) => ({ ...f, genre: v }))} placeholder="Action" />
                    <SelectField label="Content type" value={catForm.contentType} options={CATEGORY_TYPES} onChange={(v) => setCatForm((f) => ({ ...f, contentType: v }))} />
                    <TextField label="Sort order" type="number" value={catForm.sortOrder} onChange={(v) => setCatForm((f) => ({ ...f, sortOrder: v }))} />
                  </div>
                  <div className="checkbox-row">
                    <CheckField label="Active (visible on the site)" checked={catForm.active} onChange={(v) => setCatForm((f) => ({ ...f, active: v }))} />
                  </div>
                  {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                  <div className="form-actions">
                    <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving…' : catForm.editingSlug ? 'Save category' : 'Create category'}</button>
                  </div>
                </form>
              </div>
            )}

            <div className="admin-panel">
              <div className="admin-panel__head">
                <h3 className="admin-panel__title">Categories ({categories.length})</h3>
                <div className="row-actions">
                  <button type="button" className="btn btn--primary btn--tiny" onClick={() => openCategoryForm(null)}>
                    <Icon name="plus" size={14} /> Add category
                  </button>
                </div>
              </div>
              {loading ? (
                <div className="loading-block"><span className="spinner" aria-hidden="true" /><p className="muted-text">Loading categories…</p></div>
              ) : categories.length === 0 ? (
                <p className="muted-text">No categories yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>Name</th><th>Filter</th><th>Order</th><th>Status</th><th aria-label="Actions" /></tr>
                    </thead>
                    <tbody>
                      {categories.map((cat) => {
                        const core = Boolean(cat.core || cat.isCore || cat.is_core);
                        return (
                          <tr key={cat.slug}>
                            <td>
                              <div className="data-table__title">
                                {cat.name} {core ? <span className="badge">Core</span> : null}
                              </div>
                              <div className="data-table__sub">/{cat.slug}{cat.description ? ` · ${cat.description}` : ''}</div>
                            </td>
                            <td>{[cat.contentType || cat.content_type || 'mixed', cat.genre].filter(Boolean).join(' · ')}</td>
                            <td>{Number(pick(cat, 'sortOrder', 'sort_order') ?? 0)}</td>
                            <td>
                              {cat.active !== false && cat.active !== 0
                                ? <span className="status-pill status-pill--ok">Active</span>
                                : <span className="status-pill status-pill--warn">Hidden</span>}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button type="button" className="btn btn--ghost btn--tiny" onClick={() => openCategoryForm(cat)}>
                                  <Icon name="edit" size={14} /> Edit
                                </button>
                                {!core ? <DangerButton label="Delete" onConfirm={() => deleteCategory(cat)} /> : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'users' && (
          <div className="admin-panel">
            <div className="admin-panel__head">
              <h3 className="admin-panel__title">Registered users ({users.length})</h3>
              <button type="button" className="btn btn--ghost btn--tiny" onClick={bump}><Icon name="refresh" size={14} /> Refresh</button>
            </div>
            {loading ? (
              <div className="loading-block"><span className="spinner" aria-hidden="true" /><p className="muted-text">Loading users…</p></div>
            ) : users.length === 0 ? (
              <p className="muted-text">No registered users yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr><th>User</th><th>Role</th><th>Joined</th><th aria-label="Actions" /></tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isSelf = String(u.id) === String(user.id);
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="data-table__title">{u.displayName || u.username || u.email}</div>
                            <div className="data-table__sub">{[u.username, u.email].filter(Boolean).join(' · ')}</div>
                          </td>
                          <td>
                            {u.role === 'admin'
                              ? <span className="status-pill status-pill--ok">Administrator</span>
                              : <span className="badge">User</span>}
                          </td>
                          <td>{u.createdAt ? formatDate(u.createdAt) : '—'}</td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className="btn btn--ghost btn--tiny" disabled={busy} onClick={() => changeRole(u, u.role === 'admin' ? 'user' : 'admin')}>
                                <Icon name="shield" size={14} /> {u.role === 'admin' ? 'Make user' : 'Make admin'}
                              </button>
                              {!isSelf ? <DangerButton label="Delete" onConfirm={() => deleteUser(u)} /> : <span className="badge">You</span>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'settings' && (
          <>
            <div className="admin-panel">
              <div className="admin-panel__head">
                <h3 className="admin-panel__title">Site settings</h3>
              </div>
              <form className="admin-form" onSubmit={submitSettings}>
                <div className="form-grid">
                  <TextField label="Homepage announcement (optional)" textarea rows={3} span2 value={settingsForm.siteNotice} onChange={(v) => setSettingsForm((f) => ({ ...f, siteNotice: v }))} placeholder="Shown as a notice above the homepage rails" />
                  <TextField label="Featured titles on homepage (3–20)" type="number" min={3} max={20} value={settingsForm.featuredLimit} onChange={(v) => setSettingsForm((f) => ({ ...f, featuredLimit: v }))} />
                </div>
                {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
                </div>
              </form>
            </div>

            <div className="admin-panel">
              <div className="admin-panel__head">
                <h3 className="admin-panel__title">Metadata provider</h3>
                {tmdb?.configured
                  ? <span className="status-pill status-pill--ok">TMDB connected</span>
                  : <span className="status-pill status-pill--warn">Not configured</span>}
              </div>
              <p className="muted-text">
                {tmdb?.configured
                  ? 'TMDB metadata is enabled. Movies and series marked as TMDB items pull genuine posters, backdrops and cast data.'
                  : (tmdb?.configurationMessage || 'Set TMDB_API_KEY or TMDB_BEARER_TOKEN in Settings → Environment variables to enable TMDB metadata. Until then, only titles stored in the FOX MOVIE database are shown.')}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
