import { useEffect, useState } from 'react';
import Icon from './Icons.jsx';
import { apiPost } from '../lib.js';

export default function AuthModal({ initialMode = 'login', onClose, onSuccess }) {
  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login');
  const [values, setValues] = useState({
    identifier: '',
    username: '',
    email: '',
    displayName: '',
    password: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const field = (key) => (event) => setValues((prev) => ({ ...prev, [key]: event.target.value }));

  function switchMode(next) {
    setError('');
    setMode(next);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      let data;
      if (mode === 'register') {
        data = await apiPost('/api/auth/register', {
          username: values.username.trim(),
          email: values.email.trim(),
          displayName: values.displayName.trim(),
          password: values.password,
        });
      } else {
        data = await apiPost('/api/auth/login', {
          identifier: values.identifier.trim(),
          password: values.password,
        });
      }
      onSuccess?.(data.user);
    } catch (err) {
      setError(err.message || 'Unable to complete the request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-label={mode === 'register' ? 'Create free account' : 'Sign in'}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">
          <Icon name="x" size={20} />
        </button>
        <div className="auth-head">
          <p className="eyebrow">FOX MOVIE ACCOUNT</p>
          <h2>{mode === 'register' ? 'Create your free account' : 'Welcome back'}</h2>
          <p className="muted-text">
            {mode === 'register'
              ? 'Free forever. Browsing stays open to everyone — an account saves favorites, watch history and playback progress.'
              : 'Sign in to sync favorites, watch history, Continue Watching and your watchlist.'}
          </p>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Account action">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'is-active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Register free
          </button>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate={false}>
          {mode === 'register' ? (
            <>
              <label className="field">
                <span>Username</span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={32}
                  value={values.username}
                  onChange={field('username')}
                  placeholder="cinephile"
                />
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={values.email}
                  onChange={field('email')}
                  placeholder="you@example.com"
                />
              </label>
              <label className="field">
                <span>Display name <em>(optional)</em></span>
                <input
                  type="text"
                  name="displayName"
                  autoComplete="name"
                  maxLength={60}
                  value={values.displayName}
                  onChange={field('displayName')}
                  placeholder="How we greet you"
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={values.password}
                  onChange={field('password')}
                  placeholder="At least 8 characters"
                />
              </label>
            </>
          ) : (
            <>
              <label className="field">
                <span>Username or email</span>
                <input
                  type="text"
                  name="identifier"
                  autoComplete="username"
                  required
                  maxLength={120}
                  value={values.identifier}
                  onChange={field('identifier')}
                  placeholder="Username or email"
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  value={values.password}
                  onChange={field('password')}
                  placeholder="Your password"
                />
              </label>
            </>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'register' ? 'Create free account' : 'Sign in'}
          </button>
          <p className="auth-note">
            No subscription, no payment details. FOX MOVIE accounts are 100% free.
          </p>
        </form>
      </div>
    </div>
  );
}
