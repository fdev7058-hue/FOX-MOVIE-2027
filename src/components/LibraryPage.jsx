import { useMemo, useState } from 'react';
import Icon from './Icons.jsx';
import MovieArt from './MovieArt.jsx';
import MovieCard from './MovieCard.jsx';
import {
  apiRequest,
  deriveLibraryCounts,
  emptyLibrary,
  formatRelative,
  formatTime,
  initials,
  libraryEntryToItem,
} from '../lib.js';

const TABS = [
  { id: 'continue', label: 'Continue Watching', icon: 'play' },
  { id: 'favorites', label: 'Favorites', icon: 'heart' },
  { id: 'watchlist', label: 'My List', icon: 'bookmark' },
  { id: 'history', label: 'History', icon: 'clock' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];

function EmptyPanel({ icon, title, text, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        <Icon name={icon} size={28} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {actionLabel && onAction ? (
        <button type="button" className="btn btn--primary btn--tiny" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

function displayUserName(user) {
  return user?.displayName ?? user?.display_name ?? user?.username ?? '';
}

function ProfilePanel({ user, stats, onProfileUpdated }) {
  const currentName = displayUserName(user);
  const [name, setName] = useState(currentName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Display name cannot be empty.');
      return;
    }
    const payload = {};
    if (trimmed !== currentName) payload.displayName = trimmed;
    if (newPassword) {
      if (!currentPassword) {
        setError('Enter your current password to set a new one.');
        return;
      }
      payload.currentPassword = currentPassword;
      payload.newPassword = newPassword;
    }
    if (Object.keys(payload).length === 0) {
      setSuccess('Everything is already up to date.');
      return;
    }
    setBusy(true);
    try {
      const data = await apiRequest('/api/auth/profile', { method: 'PATCH', body: payload });
      onProfileUpdated?.(data?.user);
      setCurrentPassword('');
      setNewPassword('');
      setSuccess(payload.newPassword ? 'Profile and password updated.' : 'Profile updated.');
    } catch (err) {
      setError(err?.message || 'Could not update your profile. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const shownName = currentName || user?.username || 'FOX MOVIE member';

  return (
    <>
      <div className="profile-card">
        <span className="avatar avatar--lg" aria-hidden="true">
          {initials(shownName)}
        </span>
        <div className="profile-card__info">
          <h3 className="profile-card__name">{shownName}</h3>
          <p className="profile-card__sub">
            @{user?.username}
            {user?.email ? ` · ${user.email}` : ''}
          </p>
          <p className="profile-card__sub">Free member — every title and feature is 100% free.</p>
        </div>
        {user?.role === 'admin' ? <span className="badge badge--free">Administrator</span> : null}
      </div>

      <div className="profile-stats">
        <div className="profile-stat">
          <div className="profile-stat__value">{stats.favorites ?? 0}</div>
          <div className="profile-stat__label">Favorites</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat__value">{stats.watchlist ?? 0}</div>
          <div className="profile-stat__label">My List</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat__value">{stats.continueWatching ?? 0}</div>
          <div className="profile-stat__label">In Progress</div>
        </div>
        <div className="profile-stat">
          <div className="profile-stat__value">{stats.history ?? 0}</div>
          <div className="profile-stat__label">Watched</div>
        </div>
      </div>

      <form className="settings-form" onSubmit={submit} noValidate>
        <div className="detail-section__head" style={{ marginBottom: 0 }}>
          <h3 className="detail-section__title">Account settings</h3>
        </div>

        <label className="field">
          <span className="field__label">Display name</span>
          <input
            className="input"
            type="text"
            name="displayName"
            value={name}
            maxLength={60}
            autoComplete="name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Your display name"
          />
        </label>

        <div className="form-row">
          <label className="field">
            <span className="field__label">Current password</span>
            <input
              className="input"
              type="password"
              name="currentPassword"
              value={currentPassword}
              autoComplete="current-password"
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Only needed to change password"
            />
          </label>
          <label className="field">
            <span className="field__label">New password</span>
            <input
              className="input"
              type="password"
              name="newPassword"
              value={newPassword}
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="At least 8 characters"
            />
          </label>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            <Icon name="info" size={15} /> {error}
          </p>
        ) : null}
        {success ? (
          <p className="form-success" role="status">
            <Icon name="check" size={15} /> {success}
          </p>
        ) : null}

        <div className="row-actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
        <p className="profile-card__sub">
          Password changes require your current password. Sessions stay signed in on this device after saving.
        </p>
      </form>
    </>
  );
}

export default function LibraryPage({
  signedIn = false,
  user,
  library,
  stats: statsProp,
  tab = 'continue',
  onTab,
  onOpen,
  onResumeEntry,
  onRemoveFavorite,
  onRemoveWatchlist,
  onRemoveProgress,
  onRemoveHistory,
  onProfileUpdated,
  onNavigate,
  onRequireAuth,
}) {
  const lib = useMemo(() => {
    const base = emptyLibrary ? emptyLibrary() : {};
    const source = library || {};
    return {
      favorites: Array.isArray(source.favorites) ? source.favorites : base.favorites || [],
      watchlist: Array.isArray(source.watchlist) ? source.watchlist : base.watchlist || [],
      progress: Array.isArray(source.progress) ? source.progress : base.progress || [],
      continueWatching: Array.isArray(source.continueWatching)
        ? source.continueWatching
        : base.continueWatching || [],
      history: Array.isArray(source.history) ? source.history : base.history || [],
    };
  }, [library]);

  const counts = useMemo(() => {
    const derived = deriveLibraryCounts ? deriveLibraryCounts(lib) : null;
    return {
      favorites: derived?.favorites ?? lib.favorites.length,
      watchlist: derived?.watchlist ?? lib.watchlist.length,
      continueWatching: derived?.continueWatching ?? lib.continueWatching.length,
      history: derived?.history ?? lib.history.length,
    };
  }, [lib]);

  const stats = {
    favorites: statsProp?.favorites ?? counts.favorites,
    watchlist: statsProp?.watchlist ?? counts.watchlist,
    continueWatching: statsProp?.continueWatching ?? counts.continueWatching,
    history: statsProp?.history ?? counts.history,
  };

  const active = TABS.some((entry) => entry.id === tab) ? tab : 'continue';

  if (!signedIn) {
    return (
      <div className="page page-enter">
        <div className="page-head">
          <div>
            <span className="eyebrow">Your Space</span>
            <h1 className="page-title">My Library</h1>
            <p className="page-desc">
              Favorites, My List, Continue Watching and watch history — synced securely to your free account.
            </p>
          </div>
        </div>
        <div className="empty-state">
          <span className="empty-state__icon">
            <Icon name="lock" size={30} />
          </span>
          <h3>Sign in to open your library</h3>
          <p>
            Browsing, streaming and trailers are always free. Sign in with a free account to save favorites,
            build a watchlist and resume playback on any device.
          </p>
          <div className="row-actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn--primary" onClick={() => onRequireAuth?.('login')}>
              Sign in
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onRequireAuth?.('register')}>
              Create free account
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderGrid(entries, kind) {
    if (!entries.length) {
      return kind === 'favorites' ? (
        <EmptyPanel
          icon="heart"
          title="No favorites yet"
          text="Tap the heart on any movie or series to keep it here for movie night."
          actionLabel="Browse movies"
          onAction={() => onNavigate?.('/movies')}
        />
      ) : (
        <EmptyPanel
          icon="bookmark"
          title="Your watchlist is empty"
          text="Add movies and series to My List so you always know what to watch next."
          actionLabel="Discover titles"
          onAction={() => onNavigate?.('/popular')}
        />
      );
    }

    return (
      <div className="results-grid">
        {entries.map((entry) => {
          const movie = libraryEntryToItem ? libraryEntryToItem(entry) : entry?.snapshot || null;
          if (!movie) return null;
          const entryType = entry.itemType === 'series' ? 'series' : 'movie';
          const entryId = entry.resumeItemId || entry.itemId || movie.id;
          const isFav = kind === 'favorites';
          return (
            <MovieCard
              key={`${entry.itemType}:${entry.itemId}`}
              movie={{ ...movie, type: entryType, id: entryId }}
              onOpen={() => onOpen?.({ type: entryType, id: entryId })}
              showRemove
              removeLabel={isFav ? 'Remove from favorites' : 'Remove from My List'}
              onRemove={() => {
                if (isFav) onRemoveFavorite?.(entry.itemType, entry.itemId);
                else onRemoveWatchlist?.(entry.itemType, entry.itemId);
              }}
              isFavorite={isFav}
              inWatchlist={!isFav}
            />
          );
        })}
      </div>
    );
  }

  function renderContinue() {
    if (!lib.continueWatching.length) {
      return (
        <EmptyPanel
          icon="play"
          title="Nothing in progress yet"
          text="Start watching any movie or episode and FOX MOVIE will remember exactly where you paused."
          actionLabel="Find something to watch"
          onAction={() => onNavigate?.('/trending')}
        />
      );
    }

    return (
      <div className="history-list">
        {lib.continueWatching.map((entry) => {
          const snapshot = entry.snapshot || {};
          const isEpisode = entry.itemType === 'episode';
          const displayTitle = entry.title || snapshot.seriesTitle || snapshot.title || 'Untitled';
          const percent = Math.max(0, Math.min(100, Math.round(entry.percent || 0)));
          const episodeLabel = isEpisode ? entry.episodeTitle || snapshot.title || '' : '';
          return (
            <article className="history-item" key={`${entry.itemType}:${entry.itemId}`}>
              <div className="history-item__art">
                <MovieArt
                  movie={{
                    ...snapshot,
                    id: entry.itemId,
                    title: displayTitle,
                    type: isEpisode ? 'episode' : 'movie',
                    still_url: snapshot.still_url || snapshot.backdrop_url || snapshot.poster_url,
                    backdrop_url: snapshot.backdrop_url || snapshot.still_url || snapshot.poster_url,
                  }}
                  variant="still"
                  label={episodeLabel}
                />
              </div>
              <div className="history-item__body">
                <h3 className="history-item__title">{displayTitle}</h3>
                <p className="history-item__sub">
                  {episodeLabel ? `${episodeLabel} · ` : ''}
                  {formatTime(entry.seconds) || '00:00'}
                  {entry.duration ? ` / ${formatTime(entry.duration)}` : ''} · {percent}% watched
                </p>
                <div className="progress-line">
                  <span style={{ width: `${Math.max(3, percent)}%` }} />
                </div>
              </div>
              <div className="history-item__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--tiny"
                  onClick={() => onResumeEntry?.(entry)}
                >
                  <Icon name="play" size={14} className="icon--filled" /> Resume
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onRemoveProgress?.(entry)}
                  aria-label={`Remove ${displayTitle} from Continue Watching`}
                  title="Remove from Continue Watching"
                >
                  <Icon name="x" size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  function renderHistory() {
    if (!lib.history.length) {
      return (
        <EmptyPanel
          icon="clock"
          title="No watch history yet"
          text="Titles you watch will show up here with the time you last tuned in."
          actionLabel="Browse the catalog"
          onAction={() => onNavigate?.('/movies')}
        />
      );
    }

    return (
      <div className="history-list">
        {lib.history.map((entry) => {
          const snapshot = entry.snapshot || {};
          const isEpisode = entry.itemType === 'episode';
          const displayTitle = isEpisode
            ? entry.title || snapshot.seriesTitle || snapshot.title || 'Untitled'
            : entry.title || snapshot.title || 'Untitled';
          const episodeLabel = isEpisode ? entry.episodeTitle || snapshot.title || '' : '';
          const target = {
            type: entry.seriesId ? 'series' : entry.itemType === 'series' ? 'series' : 'movie',
            id: entry.seriesId || entry.itemId,
          };
          return (
            <article className="history-item" key={entry.id || `${entry.itemType}:${entry.itemId}`}>
              <div className="history-item__art">
                <MovieArt
                  movie={{
                    ...snapshot,
                    id: entry.itemId,
                    title: displayTitle,
                    type: isEpisode ? 'episode' : 'movie',
                    still_url: snapshot.still_url || snapshot.backdrop_url || snapshot.poster_url,
                    backdrop_url: snapshot.backdrop_url || snapshot.still_url || snapshot.poster_url,
                  }}
                  variant="still"
                  label={episodeLabel}
                />
              </div>
              <div className="history-item__body">
                <h3 className="history-item__title">{displayTitle}</h3>
                <p className="history-item__sub">
                  {episodeLabel ? `${episodeLabel} · ` : ''}
                  {entry.watchedAt ? formatRelative(entry.watchedAt) : 'Recently'}
                </p>
              </div>
              <div className="history-item__actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--tiny"
                  onClick={() => onOpen?.(target)}
                >
                  <Icon name="info" size={14} /> Details
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onRemoveHistory?.(entry.id)}
                  aria-label={`Remove ${displayTitle} from history`}
                  title="Remove from history"
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="page page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow">Your Space</span>
          <h1 className="page-title">My Library</h1>
          <p className="page-desc">
            Favorites, watchlist, history and playback progress sync securely to your free FOX MOVIE account.
          </p>
        </div>
      </div>

      <div className="library-tabs" role="tablist" aria-label="Library sections">
        {TABS.map((entry) => {
          const count = entry.id === 'profile' ? null : counts[entry.id];
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active === entry.id}
              className={`library-tab ${active === entry.id ? 'is-active' : ''}`}
              onClick={() => onTab?.(entry.id)}
            >
              <Icon name={entry.icon} size={16} />
              <span>{entry.label}</span>
              {count != null ? <span className="library-tab__count">{count}</span> : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" key={active} className="page-enter">
        {active === 'continue' && renderContinue()}
        {active === 'favorites' && renderGrid(lib.favorites, 'favorites')}
        {active === 'watchlist' && renderGrid(lib.watchlist, 'watchlist')}
        {active === 'history' && renderHistory()}
        {active === 'profile' && (
          <ProfilePanel user={user} stats={stats} onProfileUpdated={onProfileUpdated} />
        )}
      </div>
    </div>
  );
}
