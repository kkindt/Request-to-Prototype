/** Moves focus to an element by id and makes sure it is in view. Returns false if not found. */
export function focusById(id: string): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  el.focus();
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center' });
  return true;
}

/** Joins ids for aria-describedby, skipping empty ones. Returns undefined when none are left. */
export function describedBy(...ids: unknown[]): string | undefined {
  const joined = ids.filter((id): id is string => typeof id === 'string' && id.length > 0).join(' ');
  return joined || undefined;
}
