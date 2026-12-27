import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import MovieArt from './MovieArt.jsx';
import MovieCard from './MovieCard.jsx';
import { apiGet, formatRuntime, formatTime, hasPlayableVideo, qs, ratingText, trailerUrl } from '../lib.js';

function castList(item) {
  const raw = Array.isArray(item?.cast) ? item.cast : Array.isArray(item?.credits) ? item.credits : [];
  return raw
    .map((person) => (typeof person === 'string' ? person : person?.name || ''))
    .filter(Boolean)
    .slice(0, 12);
}

function genreList(item) {
  return (Array.isArray(item?.genres) ? item.genres : []).filter(Boolean);
}

function isPlayable(item) {
  return hasPlayableVideo(item);
}

function episodeResumeSeconds(progressList, episodeId) {
  const entry = (progressList || []).find(
    (row) => row.itemType === 'episode' && String(row.itemId) === String(episodeId),
  );
  if (!entry || !(entry.seconds > 1)) return 0;
  if (entry.duration > 0 && entry.seconds / entry.duration >= 0.96) return 0;
  return entry.seconds;
}

function movieResumeSeconds(progressList, movieId) {
  const entry = (progressList || []).find(
    (row) => row.itemType === 'movie' && String(row.itemId) === String(movieId),
  );
  if (!entry || !(entry.seconds > 1)) return 0;
  if (entry.duration > 0 && entry.seconds / entry.duration >= 0.96) return 0;
  return entry.seconds;
}

export default function DetailsModal({
  target,
  library,
  signedIn = false,
  onClose,
  onOpen,
  onPlayMovie,
  onPlaySeries,
  onRequireAuth,
  onToggleFavorite,
  onToggleWatchlist,
}) {
  const type = target?.type === 'series' ? 'series' : 'movie';
  const id = target?.id ? String(target.id) : '';

  const [data, setData] = useState(null);
  const [season, setSeason] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [error, setError] = useState('');
  const [seasonError, setSeasonError] = useState('');
  const [trailerOpen, setTrailerOpen] = useState(false);
  const seqRef = useRef(0);

  const load = useCallback(
    async (seasonParam = null, { silent = false } = {}) => {
      if (!id) return;
      const seq = ++seqRef.current;
      if (silent) {
        setSeasonLoading(true);
        setSeasonError('');
      } else {
        setLoading(true);
        setError('');
      }
      try {
        const res = await apiGet(
          `/api/titles/${type}/${encodeURIComponent(id)}${seasonParam != null ? qs({ season: seasonParam }) : ''}`,
        );
        if (seqRef.current !== seq) return;
        setData(res);
        setEpisodes(Array.isArray(res?.episodes) ? res.episodes : []);
        if (res?.type === 'series' && res.activeSeason != null) setSeason(res.activeSeason);
      } catch (err) {
        if (seqRef.current !== seq) return;
        if (silent) setSeasonError(err?.message || 'Could not load this season. Please try again.');
        else {
          setData(null);
          setEpisodes([]);
          setError(err?.message || 'Could not load this title. Please try again.');
        }
      } finally {
        if (seqRef.current === seq) {
          setLoading(false);
          setSeasonLoading(false);
        }
      }
    },
    [id, type],
  );

  useEffect(() => {
    if (!id) return;
    setData(null);
    setSeason(null);
    setEpisodes([]);
    setSeasonError('');
    setError('');
    setTrailerOpen(false);
    load(null);
  }, [id, type, load]);

  useEffect(() => {
    if (!id || !data || data.type !== 'series' || season == null) return;
    if (data.activeSeason === season) return;
    load(season, { silent: true });
  }, [id, data, season, load]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (trailerOpen) {
        setTrailerOpen(false);
        return;
      }
      onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, trailerOpen]);

  useEffect(() => {
    document.body.classList.add('modal-open');
    return () => document.body.classList.remove('modal-open');
  }, []);

  const favorites = library?.favorites || [];
  const watchlist = library?.watchlist || [];
  const progressList = library?.progress || [];

  const isFavorite = useCallback(
    (entry) => {
      if (!entry) return false;
      const entryType = entry.type === 'series' ? 'series' : 'movie';
      return favorites.some(
        (row) => row.itemType === entryType && String(row.itemId) === String(entry.id),
      );
    },
    [favorites],
  );

  const isInWatchlist = useCallback(
    (entry) => {
      if (!entry) return false;
      const entryType = entry.type === 'series' ? 'series' : 'movie';
      return watchlist.some(
        (row) => row.itemType === entryType && String(row.itemId) === String(entry.id),
      );
    },
    [watchlist],
  );

  const item = data?.item || null;
  const isSeries = data?.type === 'series' || item?.type === 'series';
  const seededTitleKey = `${type}:${id}`;

  const similar = useMemo(() => (Array.isArray(data?.similar) ? data.similar : []), [data]);
  const seasons = useMemo(() => (Array.isArray(data?.seasons) ? data.seasons : []), [data]);
  const genres = useMemo(() => genreList(item), [item]);
  const cast = useMemo(() => castList(item), [item]);
  const overview = item?.overview || item?.synopsis || '';

  const seriesResumeEntry = useMemo(() => {
    if (!isSeries || !item) return null;
    return (
      progressList.find(
        (row) => row.itemType === 'episode' && String(row.seriesId ?? '') === String(item.id),
      ) || null
    );
  }, [isSeries, item, progressList]);

  const movieResume = useMemo(() => {
    if (!item || isSeries) return 0;
    return movieResumeSeconds(progressList, item.id);
  }, [item, isSeries, progressList]);

  const playableIndexes = useMemo(
    () => episodes.map((episode, index) => (isPlayable(episode) ? index : -1)).filter((i) => i >= 0),
    [episodes],
  );
  const hasSeriesVideo = playableIndexes.length > 0 || Boolean(seriesResumeEntry);

  const watchTrailer = useCallback(() => {
    if (!item) return;
    const url = trailerUrl(item);
    if (!url) return;
    if (url.includes('/embed/')) setTrailerOpen(true);
    else window.open(url, '_blank', 'noopener,noreferrer');
  }, [item]);

  const playMovie = useCallback(() => {
    if (!item) return;
    onPlayMovie?.(item, movieResume);
  }, [item, movieResume, onPlayMovie]);

  const playSeriesFrom = useCallback(
    (index, startAt = 0) => {
      if (!item || index == null || index < 0 || !episodes[index]) return;
      onPlaySeries?.(item, episodes, index, startAt);
    },
    [item, episodes, onPlaySeries],
  );

  const watchSeries = useCallback(() => {
    if (!episodes.length) return;
    const resumeIndex = seriesResumeEntry
      ? episodes.findIndex((episode) => String(episode.id) === String(seriesResumeEntry.itemId))
      : -1;
    if (resumeIndex >= 0 && isPlayable(episodes[resumeIndex])) {
      playSeriesFrom(resumeIndex, episodeResumeSeconds(progressList, episodes[resumeIndex].id));
      return;
    }
    const firstPlayable = playableIndexes[0];
    if (firstPlayable != null) {
      playSeriesFrom(firstPlayable, episodeResumeSeconds(progressList, episodes[firstPlayable].id));
    }
  }, [episodes, seriesResumeEntry, playableIndexes, progressList, playSeriesFrom]);

  const gatedFavorite = useCallback(
    (entry) => {
      if (!signedIn) {
        onRequireAuth?.('login');
        return;
      }
      onToggleFavorite?.(entry);
    },
    [signedIn, onRequireAuth, onToggleFavorite],
  );

  const gatedWatchlist = useCallback(
    (entry) => {
      if (!signedIn) {
        onRequireAuth?.('login');
        return;
      }
      onToggleWatchlist?.(entry);
    },
    [signedIn, onRequireAuth, onToggleWatchlist],
  );

  const fav = item ? isFavorite(item) : false;
  const listed = item ? isInWatchlist(item) : false;
  const trailerEmbeddable = item ? trailerUrl(item).includes('/embed/') : false;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className="detail-modal"
        role="dialog"
        aria-modal="true"
        aria-label={item?.title ? `${item.title} — details` : 'Title details'}
        key={seededTitleKey}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close details" title="Close">
          <Icon name="x" size={18} />
        </button>

        {loading && !data && (
          <div className="loading-block" style={{ padding: '120px 20px' }}>
            <span className="spinner" />
            <span>Loading title details…</span>
          </div>
        )}

        {!loading && !data && (
          <div className="loading-block" style={{ padding: '110px 36px 56px' }}>
            <span className="empty-state__icon">
              <Icon name="info" size={28} />
            </span>
            <h3>We couldn’t load this title</h3>
            <p>{error || 'Please try again in a moment.'}</p>
            <div className="row-actions" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn--primary btn--tiny" onClick={() => load(season)}>
                <Icon name="refresh" size={14} /> Try again
              </button>
              <button type="button" className="btn btn--ghost btn--tiny" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )}

        {data && item && (
          <>
            <div className="detail-hero">
              <MovieArt movie={item} variant="backdrop" />
            </div>

            <div className="detail-body">
              <div className="detail-top">
                <div className="detail-poster">
                  <MovieArt movie={item} variant="poster" />
                </div>

                <div className="detail-info">
                  <h2 className="detail-title">{item.title}</h2>
                  {item.tagline ? <p className="detail-tagline">{item.tagline}</p> : null}

                  <div className="detail-meta">
                    <span className="badge badge--free">FREE</span>
                    {item.year ? <span>{item.year}</span> : null}
                    {Number(item.rating) > 0 ? (
                      <span className="rating">
                        <Icon name="star" size={14} className="icon--filled" />
                        {ratingText(item)}
                      </span>
                    ) : null}
                    {isSeries ? (
                      <>
                        {item.seasonsCount ? (
                          <span>
                            {item.seasonsCount} season{item.seasonsCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                        {item.episodesCount ? (
                          <span>
                            {item.episodesCount} episode{item.episodesCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </>
                    ) : item.runtime ? (
                      <span>{formatRuntime(item.runtime)}</span>
                    ) : null}
                    {item.maturity ? <span className="mature">{item.maturity}</span> : null}
                  </div>

                  <div className="detail-actions">
                    {!isSeries && isPlayable(item) && (
                      <button type="button" className="btn btn--primary" onClick={playMovie}>
                        <Icon name="play" size={17} className="icon--filled" />
                        {movieResume > 1 ? `Resume · ${formatTime(movieResume)}` : 'Watch Now'}
                      </button>
                    )}
                    {isSeries && hasSeriesVideo && (
                      <button type="button" className="btn btn--primary" onClick={watchSeries}>
                        <Icon name="play" size={17} className="icon--filled" />
                        {seriesResumeEntry ? 'Resume' : 'Watch Now'}
                      </button>
                    )}
                    <button type="button" className="btn btn--ghost" onClick={watchTrailer}>
                      <Icon name="film" size={17} /> Trailer
                    </button>
                    <button
                      type="button"
                      className={`btn btn--ghost ${fav ? 'is-active' : ''}`}
                      onClick={() => gatedFavorite(item)}
                      aria-pressed={fav}
                    >
                      <Icon name="heart" size={17} className={fav ? 'icon--filled' : ''} />
                      {fav ? 'In Favorites' : 'Add to Favorites'}
                    </button>
                    <button
                      type="button"
                      className={`btn btn--ghost ${listed ? 'is-active' : ''}`}
                      onClick={() => gatedWatchlist(item)}
                      aria-pressed={listed}
                    >
                      <Icon name={listed ? 'check' : 'plus'} size={17} />
                      {listed ? 'In My List' : 'Add to My List'}
                    </button>
                  </div>

                  {!isSeries && !isPlayable(item) && (
                    <p className="notice" style={{ marginTop: 14 }}>
                      <Icon name="info" size={16} />
                      No authorized streaming source is configured for this title yet. Watch the trailer and explore
                      similar titles — the rest of the catalog stays free.
                    </p>
                  )}
                  {isSeries && !hasSeriesVideo && (
                    <p className="notice" style={{ marginTop: 14 }}>
                      <Icon name="info" size={16} />
                      {episodes.length === 0
                        ? 'Episodes for this series have not been published yet.'
                        : 'This season has no authorized streaming source configured yet. Watch the trailer or switch seasons.'}
                    </p>
                  )}

                  {overview ? <p className="detail-overview">{overview}</p> : null}

                  <div className="detail-credits">
                    {item.director || item.creator ? (
                      <span>
                        <strong>Director:</strong> {item.director || item.creator}
                      </span>
                    ) : null}
                    {item.status ? (
                      <span>
                        <strong>Status:</strong> {item.status}
                      </span>
                    ) : null}
                    {genres.length > 0 ? (
                      <span>
                        <strong>Genres:</strong> {genres.join(', ')}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {cast.length > 0 && (
                <div className="detail-section">
                  <div className="detail-section__head">
                    <h3 className="detail-section__title">Top Cast</h3>
                  </div>
                  <div className="chip-row">
                    {cast.map((name) => (
                      <span className="chip" key={name}>
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {isSeries && (
                <div className="detail-section">
                  <div className="detail-section__head">
                    <h3 className="detail-section__title">Episodes</h3>
                    {seasons.length > 0 && (
                      <label className="season-select-label">
                        <span>Season</span>
                        <select
                          className="season-select"
                          value={season ?? ''}
                          onChange={(event) => {
                            const next = Number(event.target.value);
                            if (!Number.isNaN(next) && next !== season) setSeason(next);
                          }}
                          aria-label="Select season"
                        >
                          {seasons.map((entry) => (
                            <option key={entry.id || entry.seasonNumber} value={entry.seasonNumber}>
                              {entry.name || `Season ${entry.seasonNumber}`}
                              {entry.episodeCount ? ` · ${entry.episodeCount} ep` : ''}
                              {entry.airYear ? ` · ${entry.airYear}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  {seasonLoading ? (
                    <div className="loading-block" style={{ padding: '26px 12px' }}>
                      <span className="spinner" />
                      <span>Loading episodes…</span>
                    </div>
                  ) : seasonError && episodes.length === 0 ? (
                    <div className="empty-state">
                      <span className="empty-state__icon">
                        <Icon name="info" size={24} />
                      </span>
                      <h3>Couldn’t load this season</h3>
                      <p>{seasonError}</p>
                      <button type="button" className="btn btn--ghost btn--tiny" onClick={() => load(season, { silent: true })}>
                        <Icon name="refresh" size={14} /> Try again
                      </button>
                    </div>
                  ) : episodes.length === 0 ? (
                    <div className="empty-state" style={{ padding: '30px 16px' }}>
                      <span className="empty-state__icon">
                        <Icon name="film" size={24} />
                      </span>
                      <h3>No episodes published yet</h3>
                      <p>Episodes for this season will appear here as soon as they are added to the catalog.</p>
                    </div>
                  ) : (
                    <div className="episode-list">
                      {episodes.map((episode, index) => {
                        const playable = isPlayable(episode);
                        const resume = episodeResumeSeconds(progressList, episode.id);
                        const isResumeEpisode =
                          seriesResumeEntry && String(seriesResumeEntry.itemId) === String(episode.id);
                        const number = episode.episodeNumber ?? index + 1;
                        return (
                          <article
                            key={episode.id || `${season}-${number}`}
                            className={`episode ${isResumeEpisode ? 'is-active' : ''}`}
                          >
                            <div className="episode__still">
                              <MovieArt
                                movie={{
                                  ...episode,
                                  type: 'episode',
                                  title: item.title,
                                  year: item.year,
                                  still_url: episode.still_url || item.backdrop_url || episode.poster_url,
                                  backdrop_url: episode.backdrop_url || item.backdrop_url,
                                  art: episode.art || item.art,
                                  palette: episode.palette || item.palette,
                                }}
                                variant="still"
                                label={episode.title || ''}
                              />
                              <span className="episode__num">EP {number}</span>
                            </div>

                            <div className="episode__body">
                              <h4 className="episode__title">
                                {episode.title || `Episode ${number}`}
                              </h4>
                              <div className="episode__meta">
                                {episode.runtime ? <span>{formatRuntime(episode.runtime)}</span> : null}
                                {episode.airDate ? (
                                  <span>
                                    <Icon name="calendar" size={12} /> {episode.airDate}
                                  </span>
                                ) : null}
                                {playable ? (
                                  <span className="playable-tag">Authorized source ready</span>
                                ) : (
                                  <span>No streaming source yet</span>
                                )}
                                {resume > 1 ? <span>Resume at {formatTime(resume)}</span> : null}
                              </div>
                              {episode.overview ? (
                                <p className="episode__overview">{episode.overview}</p>
                              ) : null}
                            </div>

                            <div className="episode__actions">
                              {playable ? (
                                <button
                                  type="button"
                                  className="btn btn--primary episode__play"
                                  onClick={() => playSeriesFrom(index, resume)}
                                >
                                  <Icon name="play" size={14} className="icon--filled" />
                                  {resume > 1 ? 'Resume' : 'Play'}
                                </button>
                              ) : (
                                <span className="badge">Trailer only</span>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {similar.length > 0 && (
                <div className="detail-section">
                  <div className="detail-section__head">
                    <h3 className="detail-section__title">More Like This</h3>
                  </div>
                  <div className="results-grid">
                    {similar.map((entry) => (
                      <MovieCard
                        key={`${entry.type || 'movie'}:${entry.id}`}
                        movie={entry}
                        onOpen={(movie) =>
                          onOpen?.({
                            type: movie?.type || entry.type || 'movie',
                            id: movie?.id ?? entry.id,
                          })
                        }
                        isFavorite={isFavorite(entry)}
                        inWatchlist={isInWatchlist(entry)}
                        onToggleFavorite={gatedFavorite}
                        onToggleWatchlist={gatedWatchlist}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {trailerOpen && item && trailerEmbeddable && (
        <div
          className="trailer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${item.title} trailer`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTrailerOpen(false);
          }}
        >
          <div className="trailer-box">
            <div className="trailer-head">
              <span className="eyebrow">Official Trailer</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTrailerOpen(false)}
                aria-label="Close trailer"
                title="Close trailer"
              >
                <Icon name="x" size={16} />
              </button>
            </div>
            <iframe
              className="trailer-frame"
              src={trailerUrl(item)}
              title={`${item.title} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
}
