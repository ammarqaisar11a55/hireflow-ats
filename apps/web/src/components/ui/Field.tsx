import clsx from 'clsx';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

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

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; help?: ReactNode; options: { value: string; label: string }[] };
export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField({ label, error, help, required, className, options, ...rest }, ref) {
  return (
    <Field label={label} error={error} help={help} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <select ref={ref} id={id} className="select" aria-describedby={describedBy} aria-invalid={invalid || undefined} aria-required={required || undefined} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
});
