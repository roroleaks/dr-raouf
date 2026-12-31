import type { ReactNode } from "react";

export const PORTRAIT_URL =
  "/__l5e/assets-v1/beb362df-b11c-4922-a8c6-d6418a1e3f06/raouf-roshdy-portrait.jpg";

const pages = [
  { href: "/", label: "Home" },
  { href: "/publications", label: "Publications" },
  { href: "/ai-projects", label: "AI Medical Projects" },
  { href: "/conferences", label: "Conferences 2026" },
];

/** The header of every inner page. public/publications.html carries a static copy of it. */
export function SiteHero({
  title,
  current,
  children,
}: {
  title: string;
  current: string;
  children: ReactNode;
}) {
  return (
    <header className="site-hero">
      <div className="site-hero-inner">
        <img src={PORTRAIT_URL} alt="Dr. Raouf Roshdy" width={120} height={120} />
        <div>
          <h1>{title}</h1>
          <p>{children}</p>
          <nav aria-label="Site pages">
            {pages.map(({ href, label }) => (
              <a key={href} href={href} aria-current={href === current ? "page" : undefined}>
                {label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
