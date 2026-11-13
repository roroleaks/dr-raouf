import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import suiteScreenshot from "@/assets/roshdy-med-suite-screenshot.png.asset.json";

export const Route = createFileRoute("/ai-projects")({
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — AI Medical Projects" },
      { name: "description", content: "AI medical projects by Dr. Raouf Roshdy, including the Roshdy Med Suite of clinical AI tools." },
      { property: "og:title", content: "Raouf Roshdy, MD — AI Medical Projects" },
      { property: "og:description", content: "AI medical projects by Dr. Raouf Roshdy, including the Roshdy Med Suite of clinical AI tools." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AiProjects,
});

const zenodoSoftware = [
  { title: "AIPICO — Clinical Question App", date: "Aug 2026", doi: "10.5281/zenodo.22170007" },
  { title: "AIPICO App", date: "Oct 2026", doi: "10.5281/zenodo.23346957" },
  { title: "AIMED", date: "Oct 2026", doi: "10.5281/zenodo.23346934" },
  { title: "AIFV v2.1", date: "Oct 2026", doi: "10.5281/zenodo.23346889" },
  { title: "Limitless AI Clinical Assistant", date: "Sep 2026", doi: "10.5281/zenodo.22774420" },
  { title: "AMS Egypt", date: "Sep 2026", doi: "10.5281/zenodo.22898480" },
  { title: "EHC Obstetric & Gynecology Guidelines Search", date: "Sep 2026", doi: "10.5281/zenodo.22898505" },
  { title: "Free AI Tracker", date: "Sep 2026", doi: "10.5281/zenodo.22898411" },
  { title: "RoroGPT", date: "Oct 2026", doi: "10.5281/zenodo.23346975" },
];

const zenodoPublications = [
  { title: "Critical Scientific Appraisal of the GULF Law Proposal", date: "2026", doi: "10.5281/zenodo.22998263" },
  { title: "Precision Endometriosis Diagnostics", date: "2026", doi: "10.5281/zenodo.19008487" },
];

function AiProjects() {
  return (
    <div className="medical-projects min-h-screen bg-background text-foreground">
      <header className="bg-primary px-6 py-10 text-center text-primary-foreground">
        <h1 className="text-3xl font-bold">AI Medical Projects</h1>
        <p className="mt-2 text-sm text-primary-foreground/80">
          Raouf Roshdy, MD · Clinical AI & Biomedical Research
        </p>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <section aria-labelledby="suite-title">
          <p className="mb-2 text-sm font-semibold text-accent-foreground">RESEARCH · EVIDENCE · CLINICAL SUPPORT</p>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="suite-title" className="text-2xl font-bold text-primary">Roshdy Med Suite — AIMed</h2>
            <Button asChild size="lg">
              <a href="https://roshdy-med-suite.vercel.app/" target="_blank" rel="noopener noreferrer">
                Explore the projects <ArrowUpRight aria-hidden="true" />
              </a>
            </Button>
          </div>
          <p className="mt-5 max-w-3xl leading-relaxed text-muted-foreground">
            Bringing medical expertise and artificial intelligence together, Dr. Raouf Roshdy’s
            AIMed Suite connects tools for evidence discovery, critical appraisal, systematic
            reviews, scientific writing, and clinical decision support in one dedicated portal.
            These projects are designed to help healthcare professionals and researchers engage
            more effectively with biomedical literature and translate evidence into informed practice.
          </p>
          <figure className="mt-7">
            <a href="https://roshdy-med-suite.vercel.app/" target="_blank" rel="noopener noreferrer"
              aria-label="Open AIMed Suite from the project screenshot"
              className="block overflow-hidden rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <img src={suiteScreenshot.url} width={1280} height={1800}
                alt="AIMed Suite portal showing AIPICO, Aimed, AppraisAI, Preppt, SciDraft AI, SysrevAI, AIVF and other medical research tools"
                className="block h-auto w-full" />
            </a>
            <figcaption className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>AIMed Suite · Project portal preview</span>
              <a href="https://roshdy-med-suite.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">roshdy-med-suite.vercel.app ↗</a>
            </figcaption>
          </figure>
          <aside className="mt-8 border-l-2 border-accent-foreground pl-5">
            <h3 className="font-semibold text-primary">A commitment to evidence-informed innovation</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              From structured clinical questions and literature synthesis to IVF support and
              obstetrics and gynecology guidelines, these projects explore how AI can support
              rigorous research and thoughtful clinical work. They complement—not replace—professional
              judgment, independent verification of evidence, or individualized patient care.
              Do not enter identifiable patient information.
            </p>
          </aside>
        </section>

        <section aria-labelledby="zenodo-title" className="mt-12">
          <p className="mb-2 text-sm font-semibold text-accent-foreground">ARCHIVED CODE · CITABLE DOIs</p>
          <h2 id="zenodo-title" className="text-2xl font-bold text-primary">Open-source releases on Zenodo</h2>
          <p className="mt-4 max-w-3xl leading-relaxed text-muted-foreground">
            Each project is archived on Zenodo with a permanent DOI, so the code can be cited
            in publications and every release remains publicly accessible.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {zenodoSoftware.map((item) => (
              <li key={item.doi}>
                <a href={`https://doi.org/${item.doi}`} target="_blank" rel="noopener noreferrer"
                  className="flex h-full flex-col rounded-lg border border-border bg-card p-4 transition-colors hover:border-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="font-semibold text-card-foreground">{item.title}</span>
                  <span className="mt-1 text-sm text-muted-foreground">{item.date}</span>
                  <span className="mt-auto pt-3 text-sm text-primary underline underline-offset-4">
                    doi.org/{item.doi} ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <h3 className="mt-8 text-lg font-semibold text-primary">Related Zenodo publications</h3>
          <ul className="mt-3 space-y-2">
            {zenodoPublications.map((item) => (
              <li key={item.doi}>
                <a href={`https://doi.org/${item.doi}`} target="_blank" rel="noopener noreferrer"
                  className="text-primary underline underline-offset-4">
                  {item.title} ({item.date}) ↗
                </a>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-8 text-center text-sm">
          <Button asChild variant="link">
            <Link to="/"><ArrowLeft aria-hidden="true" /> Back to Scientific Publications</Link>
          </Button>
        </p>
      </main>
    </div>
  );
}
