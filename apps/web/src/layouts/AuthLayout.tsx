import { ArrowLeft } from 'lucide-react';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from './Shell';

/** The panel capture is the largest element on first paint at desktop widths: fetch it first. React 18 has no typed fetchPriority prop, so the attribute is passed as written in HTML. */
const LCP_HINT = { fetchpriority: 'high' } as Record<string, string>;

export interface AuthPanel {
  heading: string;
  facts: { icon: ComponentType<SVGProps<SVGSVGElement>>; text: string }[];
  image?: { src: string; width: number; height: number; alt: string };
}

/**
 * Auth pages (ux-ui-agent-skills Auth Template, split variant): from 60rem a brand panel with
 * real content sits beside the form; on phones the panel folds to the wordmark so the heading
 * and primary action are on the first screen. The form is left-aligned, never a card floating
 * in an empty field.
 */
export function AuthLayout({ title, description, children, footer, panel }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; panel?: AuthPanel }) {
  return (
    <div className="auth">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="auth__panel desk" aria-label="About HireFlow">
        <div className="auth__panel-top">
          <Wordmark />
          <Link to="/" className="auth__home link">
            <ArrowLeft aria-hidden /> Home
          </Link>
        </div>
        {panel && (
          <div className="auth__panel-body">
            <p className="auth__statement">{panel.heading}</p>
            <ul className="auth__facts">
              {panel.facts.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <Icon aria-hidden />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            {panel.image && (
              <figure className="auth__capture" style={{ aspectRatio: `${panel.image.width} / ${panel.image.height}` }}>
                <img src={panel.image.src} width={panel.image.width} height={panel.image.height} alt={panel.image.alt} loading="eager" decoding="async" {...LCP_HINT} />
              </figure>
            )}
          </div>
        )}
      </aside>
      <main id="main" className="auth__main">
        <div className="auth__form page-enter">
          <header className="auth__header">
            <h1 id="auth-title">{title}</h1>
            {description && <p className="auth__lead">{description}</p>}
          </header>
          {children}
          {footer && <div className="auth__footer">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
