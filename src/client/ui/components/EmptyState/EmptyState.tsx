import type { ReactNode } from 'react';
import { ErrorIcon, InfoIcon, LockIcon } from '../../lib/icons';
import './EmptyState.css';

export type EmptyKind = 'empty' | 'no-results' | 'no-permission' | 'error';

const icons: Record<EmptyKind, (props: { size?: number }) => ReactNode> = {
  empty: InfoIcon,
  'no-results': InfoIcon,
  'no-permission': LockIcon,
  error: ErrorIcon,
};

export interface EmptyStateProps {
  kind?: EmptyKind;
  /** What happened, in plain words. */
  title: ReactNode;
  /** What to do next. */
  children?: ReactNode;
  /** A button or link that does the next thing. */
  action?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}

/** Says what happened and what to do next, for nothing yet, no results, or no permission. */
export function EmptyState({ kind = 'empty', title, children, action, headingLevel = 3 }: EmptyStateProps) {
  const Icon = icons[kind];
  const Heading = `h${headingLevel}` as const;
  return (
    <div className={`ui-empty ui-empty--${kind}`}>
      <span className="ui-empty__icon"><Icon size={28} /></span>
      <Heading className="ui-empty__title">{title}</Heading>
      {children && <div className="ui-empty__body">{children}</div>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}
