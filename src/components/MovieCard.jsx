import Icon from './Icons.jsx';
import MovieArt from './MovieArt.jsx';
import { formatRuntime, ratingText } from '../lib.js';

export default function MovieCard({
  movie,
  onOpen,
  onToggleWatchlist,
  onToggleFavorite,
  onPlay,
  inWatchlist = false,
  isFavorite = false,
  progressPercent = 0,
  showRemove = false,
  onRemove,
  removeLabel = 'Remove',
}) {
  if (!movie) return null;
  const type = movie.type === 'series' ? 'series' : 'movie';
  const genres = Array.isArray(movie.genres) ? movie.genres : [];
  const subParts = [];
  if (movie.year) subParts.push(movie.year);
  if (movie.type === 'series') subParts.push(movie.seasonsCount ? `${movie.seasonsCount} season${movie.seasonsCount === 1 ? '' : 's'}` : 'Series');
  else if (genres[0]) subParts.push(genres[0]);
  if (movie.episodeTitle) subParts.push(movie.episodeTitle);
  else if (type === 'movie' && movie.free) subParts.push('Free to watch');
  else if (type === 'movie' && movie.runtime) subParts.push(formatRuntime(movie.runtime));

  const title = movie.title || movie.episodeTitle || 'Untitled';
  const listLabel = inWatchlist ? `Remove ${title} from My List` : `Add ${title} to My List`;
  const favLabel = isFavorite ? `Remove ${title} from Favorites` : `Add ${title} to Favorites`;
  const clickableProgress = movie.recordType && progressPercent > 0 && onPlay;

  return (
    <article className={`card ${progressPercent > 0 ? 'card--in-progress' : ''}`}>
      <div className="card__visual">
        <button
          type="button"
          className="card__poster"
          onClick={() => (clickableProgress ? onPlay(movie) : onOpen(movie))}
          aria-label={clickableProgress ? `Resume ${title}` : `View details for ${title}`}
        >
          <MovieArt movie={movie} />
          <span className="card__hover" aria-hidden="true">
            <span className="card__hover-icon">
              <Icon name={clickableProgress ? 'play' : movie.free || movie.type === 'series' ? 'play' : 'info'} size={22} />
            </span>
            <span className="card__hover-text">
              {clickableProgress ? `Resume ${progressPercent}%` : movie.type === 'series' ? 'View episodes' : movie.free ? 'Details & play' : 'View details'}
            </span>
          </span>
          {progressPercent > 0 && (
            <span className="card__progress" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(2, progressPercent))}%` }} />
            </span>
          )}
        </button>

        <div className="card__badges">
          {Number(movie.rating) > 0 && (
            <span className="badge badge--rating">
              <Icon name="star" size={11} className="icon--filled" />
              {ratingText(movie)}
            </span>
          )}
          {movie.free && type === 'movie' && <span className="badge badge--free">FREE</span>}
          {movie.type === 'series' && <span className="badge badge--type">SERIES</span>}
        </div>

        {onToggleWatchlist && !showRemove && (
          <button
            type="button"
            className={`icon-btn card__list-btn ${inWatchlist ? 'is-active' : ''}`}
            onClick={() => onToggleWatchlist(movie)}
            aria-label={listLabel}
            aria-pressed={inWatchlist}
            title={listLabel}
          >
            <Icon name={inWatchlist ? 'check' : 'plus'} size={17} />
          </button>
        )}
        {showRemove && onRemove && (
          <button
            type="button"
            className="icon-btn card__list-btn card__remove-btn"
            onClick={() => onRemove(movie)}
            aria-label={`${removeLabel} ${title}`}
            title={removeLabel}
          >
            <Icon name="x" size={16} />
          </button>
        )}
      </div>

      <div className="card__body">
        <div className="card__title-row">
          <button type="button" className="card__title" onClick={() => onOpen(movie)} title={title}>
            {title}
          </button>
          {onToggleFavorite && !showRemove && (
            <button
              type="button"
              className={`card__fav ${isFavorite ? 'is-active' : ''}`}
              onClick={() => onToggleFavorite(movie)}
              aria-label={favLabel}
              aria-pressed={isFavorite}
              title={favLabel}
            >
              <Icon name="heart" size={15} className={isFavorite ? 'icon--filled' : ''} />
            </button>
          )}
        </div>
        <p className="card__sub">{subParts.filter(Boolean).join(' · ') || 'FOX MOVIE'}</p>
      </div>
    </article>
  );
}
