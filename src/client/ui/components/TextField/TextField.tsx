import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { FormField } from '../FormField/FormField';
import './TextField.css';

interface SharedFieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
}

export type TextFieldProps = SharedFieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>;

export function TextField({ label, hint, error, optional, id, required, className, ...input }: TextFieldProps) {
  return (
    <FormField label={label} hint={hint} error={error} optional={optional} id={id} required={required} className={className}>
      {(control) => <input {...input} {...control} className="ui-input" />}
    </FormField>
  );
}

export type TextAreaProps = SharedFieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'children'>;

export function TextArea({ label, hint, error, optional, id, required, className, rows = 4, ...textarea }: TextAreaProps) {
  return (
    <FormField label={label} hint={hint} error={error} optional={optional} id={id} required={required} className={className}>
      {(control) => <textarea {...textarea} {...control} rows={rows} className="ui-input ui-input--multiline" />}
    </FormField>
  );
}
