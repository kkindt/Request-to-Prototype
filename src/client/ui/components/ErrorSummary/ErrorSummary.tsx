import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { ErrorIcon } from '../../lib/icons';
import { focusById } from '../../lib/focus';
import './ErrorSummary.css';

export interface FieldError {
  /** Id of the field the error belongs to. The link moves focus there. */
  fieldId: string;
  message: string;
}

export interface ErrorSummaryProps {
  errors: FieldError[];
  title?: string;
  /**
   * Focus the summary when it appears. Remount it (change its key) after
   * each failed submit so focus moves again.
   */
  focusOnMount?: boolean;
}

/**
 * Listed at the top of a form after a failed submit. Takes focus so a
 * keyboard or screen reader user lands on it, and each item links to its
 * field (WCAG 3.3.1, 3.3.3).
 */
export function ErrorSummary({ errors, title = 'There is a problem', focusOnMount = true }: ErrorSummaryProps) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (focusOnMount && errors.length > 0) ref.current?.focus();
    // Focus only when the summary first appears; remount it to focus again.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps
  }, []);

  if (errors.length === 0) return null;

  function handleClick(event: MouseEvent<HTMLAnchorElement>, fieldId: string) {
    if (focusById(fieldId)) event.preventDefault();
  }

  return (
    <section ref={ref} className="ui-error-summary" tabIndex={-1} aria-labelledby={titleId}>
      <h2 id={titleId} className="ui-error-summary__title">
        <ErrorIcon />
        {title}
      </h2>
      <p className="ui-error-summary__count">
        {errors.length === 1 ? '1 field needs a fix.' : `${errors.length} fields need a fix.`}
      </p>
      <ul className="ui-error-summary__list">
        {errors.map((error) => (
          <li key={error.fieldId}>
            <a href={`#${error.fieldId}`} onClick={(event) => handleClick(event, error.fieldId)}>
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
