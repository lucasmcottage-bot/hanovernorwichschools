import { useEffect, useRef, useState } from 'react';

export function useLocalState<T>(key: string, initial: T | (() => T)) {
  const [state, setState] = useState<T>(() => {
    const init = typeof initial === 'function' ? (initial as () => T)() : initial;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : init;
    } catch {
      return init;
    }
  });
  const keyRef = useRef(key);
  useEffect(() => {
    try {
      localStorage.setItem(keyRef.current, JSON.stringify(state));
    } catch {
      // storage full or unavailable — non-fatal
    }
  }, [state]);
  return [state, setState] as const;
}
