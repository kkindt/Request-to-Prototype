import { useId, type ReactNode } from 'react';
import { ErrorIcon } from '../../lib/icons';
import { describedBy } from '../../lib/focus';
import './FormField.css';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  required?: boolean;
}

export interface FormFieldProps {
  label: ReactNode;
  /** Id for the control. Error summary links point here. Generated if left out. */
  id?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Shows "(optional)" after the label. Use it when most fields on a form are required. */
  optional?: boolean;
  /** Renders the control with the ids and ARIA it needs. */
  children: (control: FieldControlProps) => ReactNode;
  className?: string;
}

/**
 * Lays out one labelled control with its hint and error, and ties them
 * together. TextField, TextArea and Select are built on it.
 */
export function FormField({ label, id, hint, error, required, optional, children, className }: FormFieldProps) {
  const generated = useId();
  const controlId = id ?? `field-${generated}`;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;

  return (
    <div className={['ui-field', error ? 'ui-field--invalid' : null, className].filter(Boolean).join(' ')}>
      <label className="ui-field__label" htmlFor={controlId}>
        {label}
        {required && <> <span className="ui-field__mark">(required)</span></>}
        {optional && !required && <> <span className="ui-field__mark">(optional)</span></>}
      </label>
      {hint && (
        <p id={hintId} className="ui-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="ui-field__error">
          <ErrorIcon size={18} />
          <span>
            <span className="visually-hidden">Error:</span>{' '}
            {error}
          </span>
        </p>
      )}
      {children({
        id: controlId,
        'aria-describedby': describedBy(hint && hintId, error && errorId),
        'aria-invalid': error ? true : undefined,
        required,
      })}
    </div>
  );
}
