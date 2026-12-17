/**
 * A small helper for screen reader announcements (WCAG 4.1.3).
 *
 * Two visually hidden live regions are added to <body> once, before anything
 * is announced, because a live region that is inserted together with its
 * message is often not read. Each call clears the region, then sets the text
 * on the next tick so repeated messages are read again.
 */
type Politeness = 'polite' | 'assertive';

const regions: Partial<Record<Politeness, HTMLElement>> = {};

function region(politeness: Politeness): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined;
  const existing = regions[politeness];
  if (existing && document.body.contains(existing)) return existing;
  const el = document.createElement('div');
  el.setAttribute('aria-live', politeness);
  el.setAttribute('aria-atomic', 'true');
  el.setAttribute('data-announcer', politeness);
  el.className = 'visually-hidden';
  document.body.appendChild(el);
  regions[politeness] = el;
  return el;
}

/** Create both regions early, ideally when the app starts. */
export function prepareAnnouncer(): void {
  region('polite');
  region('assertive');
}

export function announce(message: string, politeness: Politeness = 'polite'): void {
  const el = region(politeness);
  if (!el) return;
  el.textContent = '';
  window.setTimeout(() => {
    el.textContent = message;
  }, 60);
}
