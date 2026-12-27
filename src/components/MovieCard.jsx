import Icon from './Icons.jsx';
import MovieArt from './MovieArt.jsx';

export default function MovieCard({
  movie,
  onOpen,
  onToggleWatchlist,
  onToggleFavorite,
  inWatchlist = false,
  isFavorite = false,
  progressPercent = 0,
}) {
  const listLabel = inWatchlist ? `Remove ${movie.title} from My List` : `Add ${movie.title} to My List`;
  const favLabel = isFavorite ? `Remove ${movie.title} from Favorites` : `Add ${movie.title} to Favorites`;

  return (
    <article className="card">
      <div className="card__visual">
        <button
          type="button"
          className="card__poster"
          onClick={() => onOpen(movie.id)}
          aria-label={`View details for ${movie.title}`}
        >
          <MovieArt movie={movie} />
          <span className="card__hover" aria-hidden="true">
            <span className="card__hover-icon">
              <Icon name={movie.free ? 'play' : 'info'} size={22} />
            </span>
            <span className="card__hover-text">{movie.free ? 'Details & play' : 'View details'}</span>
          </span>
          {progressPercent > 0 && (
            <span className="card__progress" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
            </span>
          )}
        </button>

        <div className="card__badges">
          <span className="badge badge--rating">
            <Icon name="star" size={12} className="icon--filled" />
            {movie.rating.toFixed(1)}
          </span>
          {movie.free && <span className="badge badge--free">FREE</span>}
        </div>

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
      </div>

      <div className="card__body">
        <div className="card__title-row">
          <button type="button" className="card__title" onClick={() => onOpen(movie.id)}>
            {movie.title}
          </button>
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
        </div>
        <p className="card__sub">
          {movie.year} · {movie.genres[0]} · {movie.free ? 'Free to watch' : `${movie.runtime}m`}
        </p>
      </div>
    </article>
  );
}
