import { useId, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { LockIcon } from '../../lib/icons';
import { describedBy } from '../../lib/focus';
import './Button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** Shows a spinner, keeps the label, and blocks clicks until the work is done. */
  loading?: boolean;
  /**
   * Why the action is unavailable. The button stays focusable, gets
   * aria-disabled, shows the reason next to it, and links it with
   * aria-describedby. Clicks are blocked in code.
   */
  disabledReason?: string;
  /** Decorative icon shown before the label. */
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabledReason,
  icon,
  type = 'button',
  className,
  children,
  onClick,
  'aria-describedby': ariaDescribedBy,
  'aria-disabled': ariaDisabled,
  ...rest
}: ButtonProps) {
  const reasonId = useId();
  const blocked = Boolean(disabledReason) || loading || ariaDisabled === true || ariaDisabled === 'true';

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (blocked) {
      // aria-disabled does nothing on its own, so activation is stopped here.
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  }

  const button = (
    <button
      {...rest}
      type={type}
      className={['ui-button', `ui-button--${variant}`, `ui-button--${size}`, className].filter(Boolean).join(' ')}
      aria-disabled={blocked ? true : undefined}
      aria-busy={loading || undefined}
      aria-describedby={describedBy(ariaDescribedBy, disabledReason && reasonId)}
      onClick={handleClick}
    >
      {loading ? <span className="ui-button__spinner" aria-hidden="true" /> : icon}
      <span className="ui-button__label">{children}</span>
      {loading && <> <span className="visually-hidden">(working)</span></>}
    </button>
  );

  if (!disabledReason) return button;

  return (
    <span className="ui-button-with-reason">
      {button}
      <span id={reasonId} className="ui-button__reason">
        <LockIcon size={16} />
        {disabledReason}
      </span>
    </span>
  );
}
