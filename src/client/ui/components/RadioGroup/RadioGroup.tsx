import { useId, type ReactNode } from 'react';
import { ErrorIcon } from '../../lib/icons';
import { describedBy } from '../../lib/focus';
import type { ChoiceOption } from '../CheckboxGroup/CheckboxGroup';
import '../CheckboxGroup/choice.css';

export interface RadioGroupProps {
  legend: ReactNode;
  options: ChoiceOption[];
  value: string | undefined;
  onChange: (value: string) => void;
  /** Id of the first radio. Error summary links point here. */
  id?: string;
  name?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  inline?: boolean;
}

/**
 * Native radios in a fieldset. The browser already gives one tab stop for
 * the group and arrow keys to move and select, so no roving tabindex is
 * added by hand.
 */
export function RadioGroup({ legend, options, value, onChange, id, name, hint, error, required, inline }: RadioGroupProps) {
  const generated = useId();
  const baseId = id ?? `radio-${generated}`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;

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
                type="radio"
                id={optionId}
                name={name ?? baseId}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                aria-describedby={optionHintId}
                required={required}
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
