import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { CloseIcon } from '../../lib/icons';
import './Dialog.css';

export interface DialogProps {
  open: boolean;
  /** Called on Esc, the close button, or a footer action that closes. */
  onClose: () => void;
  title: ReactNode;
  /** Short text under the title, read when the dialog opens. */
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons along the bottom. Put the main action last. */
  footer?: ReactNode;
  /** Element to focus on open. Defaults to the first focusable element. */
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Built on the native <dialog> with showModal(), which gives a real modal:
 * the rest of the page is inert, Esc closes, and focus stays inside. Focus
 * returns to the element that opened it.
 */
export function Dialog({ open, onClose, title, description, children, footer, initialFocusRef }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      initialFocusRef?.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialFocusRef]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    function handleCancel(event: Event) {
      // Keep React in charge of the open state.
      event.preventDefault();
      onCloseRef.current();
    }
    function handleClose() {
      const target = opener.current;
      opener.current = null;
      if (target && document.contains(target)) target.focus();
    }
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div className="ui-dialog__header">
        <h2 id={titleId} className="ui-dialog__title">{title}</h2>
        <button type="button" className="ui-dialog__close" onClick={onClose}>
          <CloseIcon />
          <span className="visually-hidden">Close</span>
        </button>
      </div>
      {description && <p id={descriptionId} className="ui-dialog__description">{description}</p>}
      {open && children && <div className="ui-dialog__body">{children}</div>}
      {footer && <div className="ui-dialog__footer">{footer}</div>}
    </dialog>
  );
}
