import { Check, Eye, EyeOff, X } from 'lucide-react';
import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react';
import { Field } from './Field';

export const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 10, label: 'At least 10 characters' },
  { test: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v), label: 'Upper and lower case letters' },
  { test: (v: string) => /\d/.test(v), label: 'At least one number' },
];

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  /** Show the live requirement checklist (for choosing a new password). */
  rules?: boolean;
  value?: string;
};

/**
 * Password input with a show/hide toggle (WCAG 3.3.8: no memory test, password managers work via
 * autocomplete) and, for new passwords, a live checklist that names every rule up front instead
 * of revealing them one failure at a time. Each rule is an icon plus text, never colour alone.
 */
export const PasswordField = forwardRef<HTMLInputElement, Props>(function PasswordField({ label, error, rules = false, value = '', required, className, ...rest }, ref) {
  const [visible, setVisible] = useState(false);
  const checklistId = useId();
  return (
    <Field label={label} error={error} required={required} className={className} help={rules ? undefined : ''}>
      {({ id, describedBy, invalid }) => (
        <>
          <div className="pw">
            <input
              ref={ref}
              id={id}
              className="input pw__input"
              type={visible ? 'text' : 'password'}
              aria-describedby={rules ? `${describedBy} ${checklistId}` : describedBy}
              aria-invalid={invalid || undefined}
              aria-required={required || undefined}
              spellCheck={false}
              autoCapitalize="none"
              {...rest}
            />
            <button type="button" className="pw__toggle" aria-pressed={visible} aria-label={visible ? 'Hide password' : 'Show password'} aria-controls={id} onClick={() => setVisible((v) => !v)}>
              {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </button>
          </div>
          {rules && (
            <ul className="pw__rules" id={checklistId} aria-label="Password requirements" aria-live="polite">
              {PASSWORD_RULES.map((r) => {
                const met = r.test(value);
                return (
                  <li key={r.label} data-met={met}>
                    {met ? <Check aria-hidden /> : <X aria-hidden />}
                    <span>{r.label}</span>
                    <span className="visually-hidden">{met ? ' (done)' : ' (not yet)'}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Field>
  );
});
