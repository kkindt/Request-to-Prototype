/** A polite loading message. role="status" on a <p>, as in Project 2: <output> is a form element. */
export function Loading({ children }: { children: string }) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
    <p className="loading" role="status">
      {children}
    </p>
  );
}
