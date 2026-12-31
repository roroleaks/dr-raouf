import { createFileRoute } from "@tanstack/react-router";
import {
  BookOpen,
  BrainCircuit,
  GraduationCap,
  HeartPulse,
  Microscope,
  Presentation,
} from "lucide-react";
import { PORTRAIT_URL } from "@/components/SiteHero";

const description =
  "Dr. Raouf Roshdy, Obstetrician-Gynecologist, medical AI researcher and reproductive health consultant in Cairo, Egypt.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD" },
      { name: "description", content: description },
      { property: "og:title", content: "Raouf Roshdy, MD" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const OrcidIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zM7.369 4.378c.525 0 .947.431.947.947s-.422.947-.947.947a.95.95 0 0 1-.947-.947c0-.525.422-.947.947-.947zm-.722 3.038h1.444v10.041H6.647V7.416zm3.562 0h3.9c3.712 0 5.344 2.653 5.344 5.025 0 2.578-2.016 5.025-5.325 5.025h-3.919V7.416zm1.444 1.303v7.444h2.297c3.272 0 4.022-2.484 4.022-3.722 0-2.016-1.284-3.722-4.097-3.722h-2.222z" />
  </svg>
);

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z" />
  </svg>
);

const links = [
  { label: "Publications", href: "/publications", Icon: BookOpen },
  { label: "AI Medical Projects", href: "/ai-projects", Icon: BrainCircuit },
  { label: "Conferences 2026", href: "/conferences", Icon: Presentation },
  { label: "ORCID", href: "https://orcid.org/0009-0001-4841-1656", Icon: OrcidIcon },
  {
    label: "Google Scholar",
    href: "https://scholar.google.com/citations?user=oyjPJq8AAAAJ&hl=en",
    Icon: GraduationCap,
  },
  {
    label: "ResearchGate",
    href: "https://www.researchgate.net/profile/Raouf-Roshdy",
    Icon: Microscope,
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/raouf-roshdy-a6a49284/",
    Icon: LinkedInIcon,
  },
  {
    label: "Egypt Health Foundation",
    href: "https://egypthealth.net/en/%D8%A7%D9%86%D8%B6%D9%85%D8%A7%D9%85-%D8%AF%D9%83%D8%AA%D9%88%D8%B1-%D8%B1%D8%A4%D9%88%D9%81-%D8%B1%D8%B4%D8%AF%D9%8A-%D8%A7%D9%84%D9%8A-%D9%85%D8%AC%D9%84%D8%B3-%D8%A7%D9%85%D9%86%D8%A7%D8%A1-%D9%85/",
    Icon: HeartPulse,
  },
];

function Home() {
  return (
    <main className="home-page">
      <img src={PORTRAIT_URL} alt="Dr. Raouf Roshdy" width={200} height={200} />
      <h1>Raouf Roshdy, MD</h1>
      <p>Obstetrician-Gynecologist · Medical AI Researcher · Reproductive Health Consultant</p>
      <nav aria-label="Main links">
        {links.map(({ label, href, Icon }) => {
          const external = href.startsWith("https:");
          return (
            <a
              key={href}
              href={href}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              <Icon />
              <span>
                {label}
                {external && " ↗"}
              </span>
            </a>
          );
        })}
      </nav>
      <footer>
        Contact Me: <a href="mailto:rroshdy@egypthealth.net">rroshdy@egypthealth.net</a>
      </footer>
    </main>
  );
}
