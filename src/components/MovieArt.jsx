import { useEffect, useMemo, useState } from 'react';
import { safePosterUrl } from '../lib.js';

const FALLBACK_PALETTES = [
  { bg1: '#190509', bg2: '#5c0912', bg3: '#ff5a5f', accent: '#ff2d3f', ink: '#fff4f2' },
  { bg1: '#0d0718', bg2: '#3b0d45', bg3: '#ff7a90', accent: '#ff3b5c', ink: '#fff4f8' },
  { bg1: '#071016', bg2: '#0c3440', bg3: '#ffb07a', accent: '#ff4b3e', ink: '#fff7ef' },
  { bg1: '#140b06', bg2: '#53300b', bg3: '#ffd08a', accent: '#ff5722', ink: '#fff8ee' },
  { bg1: '#0a1020', bg2: '#1e3160', bg3: '#ff8e8e', accent: '#ff335c', ink: '#f5f7ff' },
];

function motifFor(item) {
  const text = `${item.art || ''}${item.title || ''}`;
  let total = 0;
  for (let i = 0; i < text.length; i += 1) total = (total + text.charCodeAt(i) * (i + 3)) % 9973;
  return total % 5;
}

function paletteFor(item, seed = 0) {
  const base = FALLBACK_PALETTES[seed % FALLBACK_PALETTES.length];
  const p = item.palette && typeof item.palette === 'object' ? item.palette : {};
  const pick = (key) => (/^#[0-9a-fA-F]{3,8}$/.test(String(p[key] || '')) ? p[key] : base[key]);
  return {
    '--art-bg1': pick('bg1'),
    '--art-bg2': pick('bg2'),
    '--art-bg3': pick('bg3'),
    '--art-accent': pick('accent'),
    '--art-ink': pick('ink'),
  };
}

export default function MovieArt({ movie, variant = 'poster', className = '', label = '' }) {
  const seed = useMemo(() => {
    const text = String(movie?.id || movie?.title || '');
    let n = 0;
    for (let i = 0; i < text.length; i += 1) n = (n * 31 + text.charCodeAt(i)) % 9973;
    return n;
  }, [movie?.id, movie?.title]);

  const url = safePosterUrl(
    variant === 'backdrop' ? (movie?.backdrop_url || movie?.poster_url) : variant === 'still' ? (movie?.still_url || movie?.backdrop_url) : movie?.poster_url,
  );
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);

  const style = paletteFor(movie || {}, seed);
  const isImage = Boolean(url) && !broken;
  const kindLabel = movie?.type === 'series' ? 'SERIES' : movie?.type === 'episode' ? 'EPISODE' : movie?.free ? 'FREE OPEN FILM' : 'FEATURE FILM';
  const sub = variant === 'still' && label ? label : (movie?.year ? `${movie.year}` : '');

  return (
    <div className={`art art--${variant} art--motif-${motifFor(movie || {})} ${className}`.trim()} style={style} aria-hidden="true">
      {isImage ? (
        <img
          className="art__img"
          src={url}
          alt=""
          loading={variant === 'backdrop' ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setBroken(true)}
        />
      ) : (
        <>
          <span className="art__glow" />
          <span className="art__shape art__shape--one" />
          <span className="art__shape art__shape--two" />
          <span className="art__shape art__shape--three" />
          <span className="art__lines" />
          <span className="art__noise" />
          {variant === 'poster' && (
            <span className="art__type">
              <span className="art__kicker">{kindLabel}</span>
              <span className="art__title">{movie?.title || 'FOX MOVIE'}</span>
              <span className="art__meta">
                {movie?.genres?.[0] || (movie?.type === 'series' ? 'Series' : 'Movie')}
                {sub ? ` · ${sub}` : ''}
              </span>
              <span className="art__mark">FOX MOVIE</span>
            </span>
          )}
          {variant === 'still' && (
            <span className="art__still-label">
              <span>{movie?.episodeNumber ? `EP ${movie.episodeNumber}` : 'SCENE'}</span>
              <strong>{label || movie?.title || 'FOX MOVIE'}</strong>
            </span>
          )}
        </>
      )}
      {variant === 'still' && isImage && (label || movie?.episodeNumber) && (
        <span className="art__still-label art__still-label--over-image">
          {movie?.episodeNumber ? <span>{`EP ${movie.episodeNumber}`}</span> : null}
          <strong>{label || movie?.title}</strong>
        </span>
      )}
    </div>
  );
}
