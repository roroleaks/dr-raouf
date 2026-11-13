import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { zenodoSoftware } from "@/lib/projects";
import { askAboutProject } from "@/lib/project-ask.functions";

export function ProjectAsk() {
  const ask = useServerFn(askAboutProject);
  const [projectId, setProjectId] = useState(zenodoSoftware[0]?.id ?? "");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (question.trim().length < 3) return;
    setLoading(true); setAnswer(null); setError(null);
    try {
      const r = await ask({ data: { projectId, question } });
      if ("answer" in r && r.answer) setAnswer(r.answer); else setError(r.error ?? "Something went wrong.");
    } catch { setError("Something went wrong. Please try again."); }
    finally { setLoading(false); }
  }

  return (
    <section aria-labelledby="ask-title" className="mt-12 rounded-lg border border-border bg-card p-6">
      <p className="mb-2 text-sm font-semibold text-accent-foreground">ASK ABOUT A PROJECT</p>
      <h2 id="ask-title" className="text-2xl font-bold text-primary">What would you like to know?</h2>
      <p className="mt-2 text-sm text-muted-foreground">Pick a project and describe what you want to learn. An AI summary is written from its published details.</p>
      <form onSubmit={onSubmit} className="mt-5 grid gap-3">
        <label className="text-sm font-medium" htmlFor="ask-project">Project</label>
        <select id="ask-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          {zenodoSoftware.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <label className="text-sm font-medium" htmlFor="ask-q">Your question</label>
        <textarea id="ask-q" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={500} rows={3}
          placeholder="e.g. Who is this tool for, and how could it help my research?"
          className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
        <div><Button type="submit" disabled={loading || question.trim().length < 3}>
          <Sparkles aria-hidden="true" /> {loading ? "Summarizing…" : "Get summary"}
        </Button></div>
      </form>
      {answer && <div className="mt-5 rounded-md bg-muted p-4 text-sm leading-relaxed" aria-live="polite">{answer}
        <p className="mt-2 text-xs text-muted-foreground">AI-generated from published project details — verify via the DOI record. Not medical advice.</p></div>}
      {error && <p className="mt-5 text-sm text-destructive" role="alert">{error}</p>}
    </section>
  );
}
