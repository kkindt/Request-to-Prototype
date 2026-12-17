import type { ReactNode } from 'react';
import { ClockIcon, DraftIcon, ErrorIcon, InfoIcon, SuccessIcon, WarningIcon } from '../../lib/icons';
import './StatusBadge.css';

export type BadgeTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

export type BadgeIcon = 'draft' | 'clock' | 'info' | 'warning' | 'success' | 'error';

const icons: Record<BadgeIcon, (props: { size?: number }) => ReactNode> = {
  draft: DraftIcon,
  clock: ClockIcon,
  info: InfoIcon,
  warning: WarningIcon,
  success: SuccessIcon,
  error: ErrorIcon,
};

const defaultIcon: Record<BadgeTone, BadgeIcon> = {
  neutral: 'draft',
  info: 'info',
  warning: 'clock',
  success: 'success',
  danger: 'error',
};

export interface StatusBadgeProps {
  /** Visible label. Always present, so status never depends on color. */
  children: ReactNode;
  tone?: BadgeTone;
  icon?: BadgeIcon;
}

/** A status label with an icon and text. Not interactive. */
export function StatusBadge({ children, tone = 'neutral', icon }: StatusBadgeProps) {
  const Icon = icons[icon ?? defaultIcon[tone]];
  return (
    <span className={`ui-badge ui-badge--${tone}`}>
      <Icon size={16} />
      <span>{children}</span>
    </span>
  );
}
