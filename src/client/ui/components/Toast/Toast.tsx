import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CloseIcon } from '../../lib/icons';
import { toneIcons, toneLabels, type Tone } from '../Alert/Alert';
import './Toast.css';

export interface ToastMessage {
  id: number;
  tone: Tone;
  message: string;
  action?: ToastAction;
}

/** One button in the toast, such as Undo. Offer the same action somewhere that doesn't time out. */
export interface ToastAction {
  label: ReactNode;
  onClick: () => void;
}

interface ToastContextValue {
  /** Shows a toast. Errors stay until dismissed; others leave after `duration` ms, or twice that with an action. */
  show: (message: string, options?: { tone?: Tone; action?: ToastAction }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}

/**
 * Holds one polite live region that is always in the page, so messages
 * added to it are read (WCAG 4.1.3). Error toasts never dismiss themselves
 * (WCAG 2.2.1), and timers pause while the pointer or focus is inside.
 */
export function ToastProvider({ children, duration = 6000 }: { children: ReactNode; duration?: number }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback<ToastContextValue['show']>(
    (message, options = {}) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, message, tone: options.tone ?? 'success', action: options.action }]);
    },
    [],
  );

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} duration={duration} />
    </ToastContext.Provider>
  );
}

export function ToastRegion({
  toasts,
  onDismiss,
  duration = 6000,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
  duration?: number;
}) {
  const [paused, setPaused] = useState(false);
  return (
    <div
      className="ui-toast-region"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* role="status" on a div, not <output>: output is a form element and reads oddly outside a form. */}
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
      <div role="status" aria-live="polite" aria-label="Notifications">
        <ul className="ui-toast-list">
          {toasts.map((toast) => (
            <Toast key={toast.id} toast={toast} onDismiss={onDismiss} duration={duration} paused={paused} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function Toast({
  toast,
  onDismiss,
  duration,
  paused,
}: {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
  duration: number;
  paused: boolean;
}) {
  const Icon = toneIcons[toast.tone];
  const sticky = toast.tone === 'error';

  useEffect(() => {
    if (sticky || paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.action ? duration * 2 : duration);
    return () => window.clearTimeout(timer);
  }, [sticky, paused, duration, onDismiss, toast.id, toast.action]);

  return (
    <li className={`ui-toast ui-toast--${toast.tone}`}>
      <span className="ui-toast__icon"><Icon /></span>
      <p className="ui-toast__message">
        <span className="visually-hidden">{toneLabels[toast.tone]}:</span>{' '}
        {toast.message}
      </p>
      {toast.action && (
        <button
          type="button"
          className="ui-toast__action"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="ui-toast__dismiss" onClick={() => onDismiss(toast.id)}>
        <CloseIcon size={18} />
        <span className="visually-hidden">Dismiss notification</span>
      </button>
    </li>
  );
}
