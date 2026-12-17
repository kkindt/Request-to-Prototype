import type { ReactNode, SelectHTMLAttributes } from 'react';
import { FormField } from '../FormField/FormField';
import './Select.css';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: ReactNode;
  options: SelectOption[];
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  /** Text for an empty first option, such as "Choose a branch". */
  placeholder?: string;
}

/**
 * A native <select> styled with tokens. The native element is kept on
 * purpose: its keyboard and screen reader behavior is better than a
 * hand-built listbox (see docs/decisions.md).
 */
export function Select({ label, options, hint, error, optional, placeholder, id, required, className, ...select }: SelectProps) {
  return (
    <FormField label={label} hint={hint} error={error} optional={optional} id={id} required={required} className={className}>
      {(control) => (
        <span className="ui-select">
          <select {...select} {...control} className="ui-input ui-select__control">
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </span>
      )}
    </FormField>
  );
}
