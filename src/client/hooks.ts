import { useEffect, useRef, useState } from 'react';
import { isRole } from '../shared/permissions.ts';
import type { Role } from '../shared/types.ts';

export type Load<T> =
  | { state: 'loading'; data?: T }
  | { state: 'error'; error: string; data?: T }
  | { state: 'ready'; data: T };

/** One entry per mounted useLoad, so a change made outside a page can refresh whatever is showing. */
const mounted = new Set<() => Promise<void>>();

/** Reloads everything on the page. Undo uses it: by then the person may have moved to another page. */
export async function refreshAll(): Promise<void> {
  await Promise.all([...mounted].map((reload) => reload()));
}

/**
 * Loads data and keeps the last good result while reloading, so a refresh
 * after an action doesn't flash the whole page empty.
 */
export function useLoad<T>(load: () => Promise<T>, key: string): Load<T> & { reload: () => Promise<void> } {
  const [result, setResult] = useState<{ key: string; value: Load<T> } | null>(null);

  const settle = (forKey: string, promise: Promise<T>, isLive: () => boolean) =>
    promise.then(
      (data) => {
        if (isLive()) setResult({ key: forKey, value: { state: 'ready', data } });
      },
      (err: unknown) => {
        if (!isLive()) return;
        const error = err instanceof Error ? err.message : 'Something went wrong.';
        setResult((prev) => ({ key: forKey, value: { state: 'error', error, data: prev?.value.data } }));
      },
    );

  useEffect(() => {
    let live = true;
    void settle(key, load(), () => live);
    return () => {
      live = false;
    };
    // `key` names everything the loader depends on; `load` is a new function on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [key]);

  // The newest key and loader, for reloads that start after this render.
  const reload = () => settle(key, load(), () => newest.current.key === key);
  const newest = useRef({ key, reload });
  useEffect(() => {
    newest.current = { key, reload };
  });
  useEffect(() => {
    const run = () => newest.current.reload();
    mounted.add(run);
    return () => {
      mounted.delete(run);
    };
  }, []);

  const current: Load<T> =
    result && result.key === key ? result.value : { state: 'loading', data: result?.value.data };
  return { ...current, reload };
}

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or storage full: the choice just won't be remembered.
  }
}

export function useStoredRole(): [Role, (role: Role) => void] {
  const [role, setRole] = useState<Role>(() => {
    const saved = stored('rtp-role');
    return isRole(saved) ? saved : 'receiving';
  });
  return [
    role,
    (next) => {
      setRole(next);
      store('rtp-role', next);
    },
  ];
}

export function useStoredString(key: string, fallback: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => stored(key) ?? fallback);
  return [
    value,
    (next) => {
      setValue(next);
      store(key, next);
    },
  ];
}

export type Theme = 'light' | 'dark';

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
  );
  return [
    theme,
    () => {
      const next = theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      store('rtp-theme', next);
      setTheme(next);
    },
  ];
}

export type Route = { page: 'today' } | { page: 'delivery'; id: string } | { page: 'scorecard' };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, '');
  const delivery = /^\/delivery\/([\w-]+)$/.exec(path);
  if (delivery) return { page: 'delivery', id: delivery[1] };
  if (path === '/scorecard') return { page: 'scorecard' };
  return { page: 'today' };
}

export function href(route: Route): string {
  if (route.page === 'delivery') return `#/delivery/${route.id}`;
  if (route.page === 'scorecard') return '#/scorecard';
  return '#/';
}

/** Hash routing: enough for three pages, and it works on static hosting with no server rules. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
