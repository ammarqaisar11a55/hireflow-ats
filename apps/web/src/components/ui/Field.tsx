import clsx from 'clsx';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Listbox, type ListboxOption } from './Listbox';

interface FieldProps {
  label: string;
  error?: string;
  help?: ReactNode;
  required?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string; invalid: boolean }) => ReactNode;
}

export function Field({ label, error, help, required, className, children }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  return (
    <div className={clsx('field', className)}>
      <label className="field__label" htmlFor={id}>
        {label}
        {required ? <span className="req"> (required)</span> : null}
      </label>
      {children({ id, describedBy: helpId, invalid: Boolean(error) })}
      <p className="field__help" id={helpId} data-error={Boolean(error) || undefined} role={error ? 'alert' : undefined}>
        {error ?? help ?? ''}
      </p>
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; help?: ReactNode };
export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField({ label, error, help, required, className, ...rest }, ref) {
  return (
    <Field label={label} error={error} help={help} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <input ref={ref} id={id} className="input" aria-describedby={describedBy} aria-invalid={invalid || undefined} aria-required={required || undefined} {...rest} />
      )}
    </Field>
  );
});

type AreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; help?: ReactNode };
export const TextAreaField = forwardRef<HTMLTextAreaElement, AreaProps>(function TextAreaField({ label, error, help, required, className, ...rest }, ref) {
  return (
    <Field label={label} error={error} help={help} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea ref={ref} id={id} className="textarea" aria-describedby={describedBy} aria-invalid={invalid || undefined} aria-required={required || undefined} {...rest} />
      )}
    </Field>
  );
});

type SelectFieldProps = {
  label: string;
  error?: string;
  help?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: ListboxOption[];
  name?: string;
};

/** A labelled Listbox (select-only combobox pattern). The kit's house rule: never a native <select>. */
export function SelectField({ label, error, help, required, className, ...rest }: SelectFieldProps) {
  const labelId = useId();
  return (
    <div className={clsx('field', className)}>
      <span className="field__label" id={labelId}>
        {label}
        {required ? <span className="req"> (required)</span> : null}
      </span>
      <Listbox {...rest} labelledBy={labelId} describedBy={`${labelId}-help`} invalid={Boolean(error)} required={required} />
      <p className="field__help" id={`${labelId}-help`} data-error={Boolean(error) || undefined} role={error ? 'alert' : undefined}>
        {error ?? help ?? ''}
      </p>
    </div>
  );
}
