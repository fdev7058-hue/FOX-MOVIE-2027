import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import { formatTime } from '../lib.js';

function youtubeEmbed(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (!/^(www\.|m\.)?(youtube\.com|youtube-nocookie\.com)$/i.test(parsed.hostname)) return null;
    let id = '';
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v') || '';
    else if (parsed.pathname.startsWith('/embed/')) id = parsed.pathname.split('/')[2] || '';
    return /^[A-Za-z0-9_-]{6,15}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export default function Player({ session, onClose, onNext, onPrev, onSaveProgress, signedIn, onRequestSignIn }) {
  const { playable, item = {}, title = '', episodeTitle = '', seriesId = null, startAt = 0 } = session || {};
  const videoRef = useRef(null);
  const shellRef = useRef(null);
  const lastSavedRef = useRef(0);
  const latestRef = useRef({ time: 0, duration: 0 });
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [subtitlesOn, setSubtitlesOn] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(false);
  const [showSignInHint, setShowSignInHint] = useState(false);

  const ytId = youtubeEmbed(playable?.videoUrl);
  const subtitles = Array.isArray(playable?.subtitles) ? playable.subtitles.filter((entry) => entry?.src) : [];
  const hasPrev = Boolean(session?.prev);
  const hasNext = Boolean(session?.next);

  const persist = useCallback((force = false) => {
    if (!playable || ytId) return;
    const seconds = latestRef.current.time;
    const total = latestRef.current.duration;
    if (!Number.isFinite(seconds) || seconds <= 0.4) return;
    const now = Date.now();
    if (!force && now - lastSavedRef.current < 5000) return;
    lastSavedRef.current = now;
    onSaveProgress?.({
      itemType: playable.type === 'episode' ? 'episode' : 'movie',
      itemId: playable.id,
      seriesId: playable.type === 'episode' ? seriesId : null,
      episodeId: playable.type === 'episode' ? playable.id : null,
      title: playable.type === 'episode' ? (title || item.title || playable.seriesTitle || '') : (item.title || playable.title || ''),
      episodeTitle: playable.type === 'episode' ? (episodeTitle || playable.title || '') : '',
      seconds,
      duration: Number.isFinite(total) ? total : 0,
      snapshot: {
        id: playable.id,
        type: playable.type === 'episode' ? 'episode' : 'movie',
        title: playable.title || episodeTitle || item.title || '',
        year: item.year || 0,
        genres: Array.isArray(item.genres) ? item.genres : [],
        rating: item.rating || 0,
        runtime: playable.runtime || item.runtime || 0,
        poster_url: item.poster_url || '',
        backdrop_url: item.backdrop_url || item.still_url || '',
        still_url: playable.still_url || item.still_url || item.poster_url || '',
        art: item.art || playable.art || 'signal',
        palette: item.palette || playable.palette || undefined,
        videoUrl: playable.videoUrl || '',
        subtitles: playable.subtitles || [],
        seriesId: playable.type === 'episode' ? seriesId : undefined,
        seasonId: playable.seasonId || undefined,
        seasonNumber: playable.seasonNumber || undefined,
        episodeNumber: playable.episodeNumber || undefined,
        seriesTitle: playable.type === 'episode' ? (title || item.title || '') : undefined,
        airDate: playable.airDate || undefined,
        free: Boolean(playable.videoUrl),
        source: item.source || 'local',
      },
    });
  }, [episodeTitle, item, onSaveProgress, playable, seriesId, title, ytId]);

  // Reset state when the active video changes.
  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setRate(1);
    setError('');
    setEnded(false);
    setShowSignInHint(false);
    lastSavedRef.current = 0;
    latestRef.current = { time: 0, duration: 0 };
    setSubtitlesOn(true);
    const video = videoRef.current;
    if (video && !ytId) {
      video.load();
    }
  }, [playable?.id, playable?.videoUrl, ytId]);

  useEffect(() => {
    const video = videoRef.current;
    if (video && !ytId) {
      video.volume = volume;
      video.muted = muted;
      video.playbackRate = rate;
    }
  }, [volume, muted, rate, ytId, playable?.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || ytId) return;
    for (const track of video.textTracks || []) {
      track.mode = subtitlesOn ? 'showing' : 'disabled';
    }
  }, [subtitlesOn, ytId, playable?.id]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement && shellRef.current?.contains(document.fullscreenElement)));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !document.fullscreenElement) onClose?.();
      if (event.target && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(event.target.tagName)) return;
      if (event.key === ' ' && videoRef.current && !ytId) {
        event.preventDefault();
        if (videoRef.current.paused) videoRef.current.play().catch(() => {});
        else videoRef.current.pause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, ytId]);

  // Save final progress when the player unmounts or the page is hidden.
  useEffect(() => () => {
    persist(true);
  }, [persist]);

  useEffect(() => {
    const onHide = () => persist(true);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
    };
  }, [persist]);

  if (!playable) return null;

  const startSeconds = Math.max(0, Number(startAt) || 0);

  const onLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const total = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(total);
    if (startSeconds > 1 && (!total || startSeconds < total * 0.96)) {
      try {
        video.currentTime = startSeconds;
        latestRef.current.time = startSeconds;
        setCurrent(startSeconds);
      } catch {
        // Ignore seek failures on odd streams.
      }
    }
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = rate;
    for (const track of video.textTracks || []) track.mode = subtitlesOn ? 'showing' : 'disabled';
    video.play().catch(() => {});
  };

  const onTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const t = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    latestRef.current.time = t;
    if (Number.isFinite(video.duration)) latestRef.current.duration = video.duration;
    setCurrent(t);
    if (!video.paused) {
      persist(false);
      if (!signedIn && !showSignInHint && t > 8) setShowSignInHint(true);
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      setEnded(false);
      video.play().catch(() => setError('Playback was blocked by the browser. Press play to try again.'));
    } else {
      video.pause();
    }
  };

  const seek = (event) => {
    const value = Number(event.target.value);
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    setEnded(false);
    try {
      video.currentTime = value;
      latestRef.current.time = value;
      setCurrent(value);
    } catch {
      // Seek not available yet.
    }
  };

  const toggleFullscreen = async () => {
    const target = shellRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target.requestFullscreen?.();
    } catch {
      // Fullscreen can be denied on embedded frames or some mobile browsers.
    }
  };

  const onError = () => {
    const video = videoRef.current;
    const code = video?.error?.code;
    const message = code === 1 ? 'Playback was aborted.'
      : code === 2 ? 'The video source could not be reached (network error).'
        : code === 3 ? 'The video source could not be decoded.'
          : code === 4 ? 'This video format or source is not available in your browser.'
            : 'The video source could not be loaded.';
    setError(`${message} You can try another authorized source or come back later.`);
    setPlaying(false);
  };

  const onEnded = () => {
    const t = latestRef.current.time;
    latestRef.current.time = latestRef.current.duration || t;
    setPlaying(false);
    setEnded(true);
    persist(true);
  };

  const replay = () => {
    const video = videoRef.current;
    if (!video) return;
    setEnded(false);
    try { video.currentTime = 0; } catch { /* ignore */ }
    video.play().catch(() => {});
  };

  const changeVolume = (next) => {
    const value = Math.min(1, Math.max(0, Number(next) || 0));
    setVolume(value);
    if (value > 0) setMuted(false);
  };

  const pct = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className="player-shell" ref={shellRef} role="dialog" aria-modal="true" aria-label={`Video player: ${title || playable.title}`}>
      <div className="player-shell__top">
        <button type="button" className="player-close" onClick={() => { persist(true); onClose?.(); }} aria-label="Close player">
          <Icon name="arrowLeft" size={20} />
        </button>
        <div className="player-shell__heading">
          <span className="eyebrow">{playable.type === 'episode' ? `SEASON ${playable.seasonNumber ?? '—'} · EPISODE ${playable.episodeNumber ?? '—'}` : 'NOW PLAYING'}</span>
          <h2>{title || playable.title}</h2>
          {playable.type === 'episode' && <p>{episodeTitle || playable.title}</p>}
        </div>
      </div>

      <div className="player-stage">
        {ytId ? (
          <iframe
            className="player-embed"
            src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`}
            title={title || playable.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : error ? (
          <div className="player-error" role="alert">
            <span className="player-error__icon"><Icon name="film" size={34} /></span>
            <h3>Unable to play this source</h3>
            <p>{error}</p>
            <div className="player-error__actions">
              <button type="button" className="btn btn--ghost" onClick={() => { setError(''); videoRef.current?.load(); }}>Retry source</button>
              {hasNext && <button type="button" className="btn btn--primary" onClick={onNext}>Next episode</button>}
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              className="player-video"
              src={playable.videoUrl}
              playsInline
              preload="metadata"
              poster={playable.still_url || item.backdrop_url || undefined}
              onClick={togglePlay}
              onLoadedMetadata={onLoadedMetadata}
              onTimeUpdate={onTimeUpdate}
              onPlay={() => { setPlaying(true); setEnded(false); }}
              onPause={() => { setPlaying(false); persist(true); }}
              onEnded={onEnded}
              onError={onError}
              onDoubleClick={toggleFullscreen}
            >
              {subtitles.map((track, i) => (
                <track
                  key={`${track.src}-${i}`}
                  kind="subtitles"
                  src={track.src}
                  srcLang={track.lang || track.language || 'und'}
                  label={track.label || `Subtitles ${i + 1}`}
                  default={i === 0 && subtitlesOn}
                />
              ))}
            </video>

            {!playing && !ended && (
              <button type="button" className="player-center-play" onClick={togglePlay} aria-label="Play video">
                <Icon name="play" size={38} />
              </button>
            )}

            {ended && (
              <div className="player-ended">
                <span className="eyebrow">PLAYBACK COMPLETE</span>
                <h3>{title || playable.title}</h3>
                <div className="player-ended__actions">
                  <button type="button" className="btn btn--ghost" onClick={replay}>
                    <Icon name="refresh" size={16} /> Watch again
                  </button>
                  {hasNext && (
                    <button type="button" className="btn btn--primary" onClick={() => { persist(true); onNext(); }}>
                      <Icon name="play" size={16} /> Next episode
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="player-controls">
              <div className="player-progress-row">
                <span className="player-time">{formatTime(current)}</span>
                <input
                  type="range"
                  className="player-range player-range--seek"
                  min="0"
                  max={duration || 0}
                  step="0.1"
                  value={Math.min(current, duration || 0)}
                  onChange={seek}
                  aria-label="Playback timeline"
                  style={{ '--fill': `${Math.min(100, Math.max(0, pct))}%` }}
                />
                <span className="player-time">{formatTime(duration)}</span>
              </div>
              <div className="player-controls__main">
                <div className="player-controls__group">
                  <button type="button" className="player-btn" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
                    <Icon name={playing ? 'pause' : 'play'} size={20} className={playing ? '' : 'icon--filled'} />
                  </button>
                  {hasPrev && (
                    <button type="button" className="player-btn" onClick={() => { persist(true); onPrev(); }} aria-label="Previous episode" title="Previous episode">
                      <Icon name="chevronLeft" size={20} />
                    </button>
                  )}
                  {hasNext && (
                    <button type="button" className="player-btn" onClick={() => { persist(true); onNext(); }} aria-label="Next episode" title="Next episode">
                      <Icon name="chevronRight" size={20} />
                    </button>
                  )}
                  <button type="button" className="player-btn" onClick={() => setMuted((v) => !v)} aria-label={muted ? 'Unmute' : 'Mute'}>
                    <Icon name={muted || volume === 0 ? 'volumeMute' : 'volume'} size={20} />
                  </button>
                  <input
                    type="range"
                    className="player-range player-range--volume"
                    min="0"
                    max="1"
                    step="0.05"
                    value={muted ? 0 : volume}
                    onChange={(e) => changeVolume(e.target.value)}
                    aria-label="Volume"
                    style={{ '--fill': `${(muted ? 0 : volume) * 100}%` }}
                  />
                </div>
                <div className="player-controls__group">
                  {subtitles.length > 0 && (
                    <button
                      type="button"
                      className={`player-btn player-btn--text ${subtitlesOn ? 'is-active' : ''}`}
                      onClick={() => setSubtitlesOn((v) => !v)}
                      aria-label={subtitlesOn ? 'Turn subtitles off' : 'Turn subtitles on'}
                      title="Subtitles"
                    >
                      <Icon name="subtitles" size={18} />
                    </button>
                  )}
                  <select
                    className="player-speed"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    aria-label="Playback speed"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                      <option key={value} value={value}>{value === 1 ? '1x' : `${value}x`}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="player-btn"
                    onClick={toggleFullscreen}
                    aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    title="Fullscreen"
                  >
                    <Icon name={fullscreen ? 'fullscreenExit' : 'fullscreen'} size={19} />
                  </button>
                </div>
              </div>
            </div>

            {showSignInHint && !signedIn && (
              <div className="player-signin-hint">
                <span>Sign in to save your watch history and continue on any device.</span>
                <button type="button" className="btn btn--tiny" onClick={() => { persist(true); onRequestSignIn?.(); }}>Sign in</button>
                <button type="button" className="icon-btn" onClick={() => setShowSignInHint(false)} aria-label="Dismiss sign-in hint">
                  <Icon name="x" size={15} />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="player-footer">
        <div className="player-footer__meta">
          {playable.type === 'episode' ? (
            <p><strong>{title}</strong> · {playable.title}</p>
          ) : (
            <p><strong>{playable.title}</strong>{item.year ? ` · ${item.year}` : ''}{item.runtime ? ` · ${item.runtime} min` : ''}</p>
          )}
          {playable.overview && <p className="player-footer__overview">{playable.overview}</p>}
        </div>
        <div className="player-footer__actions">
          {hasPrev && <button type="button" className="btn btn--ghost" onClick={() => { persist(true); onPrev(); }}><Icon name="chevronLeft" size={16} /> Previous</button>}
          {hasNext && <button type="button" className="btn btn--primary" onClick={() => { persist(true); onNext(); }}>Next episode <Icon name="chevronRight" size={16} /></button>}
        </div>
      </div>
    </div>
  );
}
