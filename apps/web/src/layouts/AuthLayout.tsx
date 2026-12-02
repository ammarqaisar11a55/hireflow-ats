import type { ReactNode } from 'react';
import { Wordmark } from './Shell';

/** Sign-in surfaces: one sheet of cotton stock on the desk. */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="desk min-h-dvh grid place-items-center px-4 py-10">
      <a href="#main" className="skip-link">Skip to content</a>
      <main id="main" className="w-full max-w-[420px] grid gap-6">
        <div className="justify-self-center"><Wordmark /></div>
        <section className="stock p-6 md:p-8 grid gap-5 page-enter" aria-labelledby="auth-title">
          <div className="grid gap-1.5">
            <h1 id="auth-title" className="!text-[1.5rem]">{title}</h1>
            {description && <p className="muted text-sm">{description}</p>}
          </div>
          {children}
        </section>
        {footer && <div className="text-sm text-center muted">{footer}</div>}
      </main>
    </div>
  );
}
