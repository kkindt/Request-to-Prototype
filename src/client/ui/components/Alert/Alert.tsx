import type { ReactNode } from 'react';
import { CloseIcon, ErrorIcon, InfoIcon, SuccessIcon, WarningIcon } from '../../lib/icons';
import './Alert.css';

export type Tone = 'info' | 'success' | 'warning' | 'error';

export const toneIcons: Record<Tone, (props: { size?: number }) => ReactNode> = {
  info: InfoIcon,
  success: SuccessIcon,
  warning: WarningIcon,
  error: ErrorIcon,
};

/** Spoken prefix, so the tone never depends on color or icon alone. */
export const toneLabels: Record<Tone, string> = {
  info: 'Information',
  success: 'Success',
  warning: 'Warning',
  error: 'Error',
};

export interface AlertProps {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  /** Adds a dismiss button. Leave it out for errors the user still has to fix. */
  onDismiss?: () => void;
  /** Extra content after the message, such as a retry button. */
  action?: ReactNode;
}

/**
 * A banner inside the page. Only errors use role="alert", because an
 * interrupting announcement for routine information is noise.
 */
export function Alert({ tone = 'info', title, children, onDismiss, action }: AlertProps) {
  const Icon = toneIcons[tone];
  return (
    <div className={`ui-alert ui-alert--${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <span className="ui-alert__icon"><Icon /></span>
      <div className="ui-alert__body">
        {title ? (
          <p className="ui-alert__title">
            <span className="visually-hidden">{toneLabels[tone]}:</span>{' '}
            {title}
          </p>
        ) : (
          <span className="visually-hidden">{toneLabels[tone]}: </span>
        )}
        {children && <div className="ui-alert__message">{children}</div>}
        {action && <div className="ui-alert__action">{action}</div>}
      </div>
      {onDismiss && (
        <button type="button" className="ui-alert__dismiss" onClick={onDismiss}>
          <CloseIcon size={18} />
          <span className="visually-hidden">Dismiss</span>
        </button>
      )}
    </div>
  );
}
