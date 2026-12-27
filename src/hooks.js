import { useEffect, useState } from 'react';

function readStored(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) !== Array.isArray(parsed)) return fallback;
    if (!Array.isArray(fallback) && (typeof parsed !== 'object' || parsed === null)) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

export function usePersistentState(key, initialValue) {
  const [value, setValue] = useState(() => readStored(key, initialValue));

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage may be unavailable (private mode / quota); the app still works in memory.
    }
  }, [key, value]);

  return [value, setValue];
}
