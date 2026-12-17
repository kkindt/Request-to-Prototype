import { useId, type ReactNode } from 'react';
import { ErrorIcon } from '../../lib/icons';
import { describedBy } from '../../lib/focus';
import './choice.css';

export interface ChoiceOption {
  value: string;
  label: ReactNode;
  hint?: ReactNode;
}

export interface CheckboxGroupProps {
  legend: ReactNode;
  options: ChoiceOption[];
  value: string[];
  onChange: (value: string[]) => void;
  /** Id of the first checkbox. Error summary links point here. */
  id?: string;
  name?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  inline?: boolean;
}

/** Grouped checkboxes in a fieldset with a legend. Tab moves between boxes, Space toggles. */
export function CheckboxGroup({ legend, options, value, onChange, id, name, hint, error, required, inline }: CheckboxGroupProps) {
  const generated = useId();
  const baseId = id ?? `checkbox-${generated}`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;

  function toggle(optionValue: string, checked: boolean) {
    onChange(checked ? [...value, optionValue] : value.filter((v) => v !== optionValue));
  }

  return (
    <fieldset
      className={['ui-group', inline && 'ui-group--inline', error && 'ui-group--invalid'].filter(Boolean).join(' ')}
      aria-describedby={describedBy(hint && hintId, error && errorId)}
    >
      <legend className="ui-group__legend">
        {legend}
        {required && <> <span className="ui-field__mark">(required)</span></>}
      </legend>
      {hint && <p id={hintId} className="ui-field__hint">{hint}</p>}
      {error && (
        <p id={errorId} className="ui-field__error">
          <ErrorIcon size={18} />
          <span><span className="visually-hidden">Error:</span>{' '}{error}</span>
        </p>
      )}
      <div className="ui-group__options">
        {options.map((option, index) => {
          const optionId = index === 0 ? baseId : `${baseId}-${index}`;
          const optionHintId = option.hint ? `${optionId}-hint` : undefined;
          return (
            <label key={option.value} className="ui-choice" htmlFor={optionId}>
              <input
                type="checkbox"
                id={optionId}
                name={name ?? baseId}
                value={option.value}
                checked={value.includes(option.value)}
                onChange={(event) => toggle(option.value, event.target.checked)}
                aria-invalid={error ? true : undefined}
                aria-describedby={optionHintId}
              />
              <span>
                {option.label}
                {option.hint && <span id={optionHintId} className="ui-choice__hint">{option.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
