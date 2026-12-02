import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

/** Native modal dialog: focus trap, Escape and backdrop close come from the platform. */
export function Dialog({ open, onClose, title, description, children, footer, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={clsx('dialog', wide && 'dialog--wide')}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      {open && (
        <div className="flex flex-col">
          <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
            <div className="grid gap-1">
              <h2 id="dialog-title">{title}</h2>
              {description && <p className="muted text-sm">{description}</p>}
            </div>
            <button type="button" className="btn btn--quiet btn--icon btn--sm" onClick={onClose} aria-label="Close dialog">
              <X />
            </button>
          </header>
          <div className="dialog__body px-6 pb-4">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 px-6 py-4 rule-t">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
