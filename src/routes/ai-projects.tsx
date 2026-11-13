import { createFileRoute, Link } from "@tanstack/react-router";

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

function AiProjects() {
  return (
    <div className="min-h-screen bg-[#f4f6f8] text-[#1c2b39]">
      <header className="bg-[#0b3d5c] px-6 py-10 text-center text-white">
        <h1 className="text-3xl font-bold">AI Medical Projects</h1>
        <p className="mt-2 text-sm text-white/80">
          Clinical AI tools built by Raouf Roshdy, MD
        </p>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <a
          href="https://roshdy-med-suite.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-xl border border-[#d8e0e7] bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[#0b3d5c]">Roshdy Med Suite</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4a5a68]">
                A suite of AI-powered medical tools for clinical practice and research.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[#c9a227] px-3 py-1 text-xs font-semibold text-white">
              Live ↗
            </span>
          </div>
          <p className="mt-4 text-sm font-medium text-[#c9a227]">roshdy-med-suite.vercel.app ↗</p>
        </a>

        <p className="mt-8 text-center text-sm">
          <Link to="/" className="font-medium text-[#0b3d5c] hover:underline">
            ← Back to Scientific Publications
          </Link>
        </p>
      </main>
    </div>
  );
}
