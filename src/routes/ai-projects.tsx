import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { zenodoSoftware } from "@/lib/projects";
import { ProjectAsk } from "@/components/ProjectAsk";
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

const zenodoPublications = [
  { title: "Critical Scientific Appraisal of the GULF Law Proposal", date: "2026", doi: "10.5281/zenodo.22998263" },
  { title: "Precision Endometriosis Diagnostics", date: "2026", doi: "10.5281/zenodo.19008487" },
  { title: "Synergistic Potential of Nutraceuticals in Female Sexual Dysfunction: A Mechanistic Rationale and Proposed Translational Research Program", date: "2026", doi: "10.5281/zenodo.21373165" },
];

function AiProjects() {
  return (
    <div className="medical-projects min-h-screen bg-background text-foreground">
      <header className="bg-primary px-6 py-10 text-center text-primary-foreground">
        <h1 className="text-3xl font-bold">AI Medical Projects</h1>
        <p className="mt-2 text-sm text-primary-foreground/80">
          Raouf Roshdy, MD · Clinical AI & Biomedical Research ·{" "}
          <a href="https://www.linkedin.com/in/raouf-roshdy-a6a49284/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            LinkedIn <ArrowUpRight aria-hidden="true" className="inline h-4 w-4" />
          </a>
        </p>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <section aria-labelledby="zenodo-title">
          <p className="mb-2 text-sm font-semibold text-accent-foreground">ARCHIVED CODE · CITABLE DOIs</p>
          <h2 id="zenodo-title" className="text-2xl font-bold text-primary">Open-source releases on Zenodo</h2>
          <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
            These software records come from your Zenodo author search. Each repository is listed once,
            with its project summary drawn from the corresponding GitHub repository.
          </p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {zenodoSoftware.map((item) => (
              <li key={item.doi}>
                <article className="flex h-full flex-col rounded-lg border border-border bg-card">
                  <div className="p-4">
                    <h3 className="font-semibold text-card-foreground">{item.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{item.date}</p>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.details}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm">
                    <a href={`https://doi.org/${item.doi}`} target="_blank" rel="noopener noreferrer"
                      className="text-primary underline underline-offset-4">
                      Zenodo DOI ↗
                    </a>
                    <a href={item.repository} target="_blank" rel="noopener noreferrer"
                      className="text-primary underline underline-offset-4">
                      GitHub: {item.repository.replace("https://github.com/", "")} ↗
                    </a>
                  </div>
                </article>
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

        <section aria-labelledby="suite-title" className="mt-12">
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

        <ProjectAsk />

        <p className="mt-8 text-center text-sm">
          <Button asChild variant="link">
            <Link to="/"><ArrowLeft aria-hidden="true" /> Back to Scientific Publications</Link>
          </Button>
        </p>
      </main>
    </div>
  );
}
