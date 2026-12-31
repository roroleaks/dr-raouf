import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, ExternalLink, LogOut, Pencil, Plus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { PUBLICATION_TYPES, cleanDoi, missingDetails } from "@/lib/publication-ingest";
import { findOnPublicPage, savedMessage } from "@/lib/public-page";
import { ingestPublicationUrl } from "@/lib/publication-ingest.functions";

export const Route = createFileRoute("/_authenticated/editor")({
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — Publication Editor" },
      { name: "description", content: "Add and update scientific publications by Raouf Roshdy, MD." },
      { property: "og:title", content: "Raouf Roshdy, MD — Publication Editor" },
      { property: "og:description", content: "Private editor for the scientific publications list." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicationEditor,
});

type Publication = Tables<"publications">;
type FormValues = {
  title: string;
  type: string;
  publication_year: string;
  venue: string;
  doi: string;
  url: string;
  description: string;
};

const emptyForm: FormValues = {
  title: "",
  type: "",
  publication_year: String(new Date().getFullYear()),
  venue: "",
  doi: "",
  url: "",
  description: "",
};

/** Titles and DOIs already hard-coded on the public page, so a paper is not listed twice. */
async function fetchPublicPageText() {
  try {
    const res = await fetch("/publications.html", { cache: "no-store" });
    return res.ok ? (await res.text()).toLowerCase() : "";
  } catch {
    return "";
  }
}

function normalizeTitle(value: string) {
  return value.toLowerCase().replace(/&[a-z#0-9]+;/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
}

const IN_EDITOR_LIST = "This work is already in the list of existing publications. Edit that entry instead of adding it again.";

async function fetchPublications() {
  const { data, error } = await supabase
    .from("publications")
    .select("*")
    .order("publication_year", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return data ?? [];
}

function PublicationEditor() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [publications, setPublications] = useState<Publication[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues>({ ...emptyForm });
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [paperLink, setPaperLink] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [duplicateNote, setDuplicateNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublications()
      .then((rows) => {
        if (active) setPublications(rows);
      })
      .catch(() => {
        if (active) setNotice({ kind: "error", text: "The publication list could not be loaded." });
      })
      .finally(() => {
        if (active) setListLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function startNewPublication() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setNotice(null);
    setShowForm(false);
    setPaperLink("");
    setDuplicateNote(null);
  }

  function findInEditorList(doi: string, title: string) {
    const doiKey = doi ? cleanDoi(doi) : "";
    const titleKey = normalizeTitle(title);
    return publications.find(
      (p) => (doiKey && p.doi && cleanDoi(p.doi) === doiKey) || (titleKey && normalizeTitle(p.title) === titleKey),
    );
  }

  async function findDuplicate(doi: string, title: string) {
    const doiKey = doi ? cleanDoi(doi) : "";
    const titleKey = normalizeTitle(title);
    const page = await fetchPublicPageText();
    if (page && ((doiKey && page.includes(doiKey)) || (titleKey.length > 20 && normalizeTitle(page).includes(titleKey)))) {
      return "This work is already on the public page. Saving will update its details there, not add it twice.";
    }
    return null;
  }

  async function ingestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = paperLink.trim();
    if (!link) return;
    setIngesting(true);
    setNotice(null);
    setDuplicateNote(null);
    try {
      const result = await ingestPublicationUrl({ data: { url: link } });
      if ("error" in result) {
        setNotice({ kind: "error", text: result.error });
        setForm({ ...emptyForm, url: /^https?:\/\//i.test(link) ? link : "" });
        setShowForm(true);
        return;
      }
      const read = result.draft;
      const existing = findInEditorList(read.doi, read.title);
      // Keep what was written by hand; fill anything the link did not give from the saved entry.
      const draft = existing
        ? {
            ...read,
            type: read.type || existing.type,
            publication_year: read.publication_year ?? existing.publication_year,
            venue: read.venue || existing.venue,
            doi: read.doi || (existing.doi ?? ""),
            description: existing.description || read.description,
          }
        : read;
      setForm({
        title: draft.title,
        type: draft.type,
        publication_year: draft.publication_year ? String(draft.publication_year) : "",
        venue: draft.venue,
        doi: draft.doi,
        url: draft.url,
        description: draft.description,
      });
      setShowForm(true);
      setEditingId(existing?.id ?? null);
      setDuplicateNote(
        existing
          ? "You already saved this work. Saving now updates that entry with the details below."
          : await findDuplicate(draft.doi, draft.title),
      );
      const missing = missingDetails(draft);
      setNotice({
        kind: "success",
        text: missing.length
          ? `Details read from the link. Not found: ${missing.join(", ")}. Add what you can, then save.`
          : "All details read from the link. Check them, then save.",
      });
    } catch {
      setNotice({ kind: "error", text: "The link could not be read. Sign in again or try another link." });
    } finally {
      setIngesting(false);
    }
  }

  function editPublication(publication: Publication) {
    setEditingId(publication.id);
    setForm({
      title: publication.title,
      type: publication.type,
      publication_year: String(publication.publication_year),
      venue: publication.venue,
      doi: publication.doi ?? "",
      url: publication.url ?? "",
      description: publication.description ?? "",
    });
    setNotice(null);
    setDuplicateNote(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitPublication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.type) {
      setNotice({ kind: "error", text: "Choose what kind of work this is." });
      return;
    }
    const year = Number(form.publication_year);
    if (!Number.isInteger(year) || year < 1000 || year > 9999) {
      setNotice({ kind: "error", text: "Enter a valid four-digit publication year." });
      return;
    }
    if (!editingId && findInEditorList(form.doi, form.title)) {
      setNotice({ kind: "error", text: IN_EDITOR_LIST });
      return;
    }

    setSaving(true);
    setNotice(null);
    const values = {
      title: form.title.trim(),
      type: form.type,
      publication_year: year,
      venue: form.venue.trim(),
      doi: form.doi.trim() || null,
      url: form.url.trim() || null,
      description: form.description.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const result = editingId
      ? await supabase.from("publications").update(values).eq("id", editingId).select("id").single()
      : await supabase.from("publications").insert(values).select("id").single();

    if (result.error) {
      setNotice({ kind: "error", text: "The publication was not saved. Check the details and try again." });
      setSaving(false);
      return;
    }

    try {
      const rows = await fetchPublications();
      setPublications(rows);
      const placement = await findOnPublicPage(rows, result.data.id);
      setNotice({ kind: "success", text: savedMessage(placement, editingId !== null) });
      setEditingId(null);
      setForm({ ...emptyForm });
      setShowForm(false);
      setPaperLink("");
      setDuplicateNote(null);
    } catch {
      setNotice({ kind: "success", text: "Saved. Reload the list to see the latest changes." });
    }
    setSaving(false);
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-primary px-5 py-5 text-primary-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <p className="font-semibold">Raouf Roshdy, MD <span className="font-normal text-primary-foreground/75">/ Publications</span></p>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/publications"><ArrowLeft aria-hidden="true" /> Public page</Link>
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-7">
          <div>
            <p className="mb-2 text-sm font-semibold text-muted-foreground">PRIVATE EDITOR</p>
            <h1 className="text-3xl font-semibold">Publications</h1>
          </div>
          <Button type="button" variant="outline" onClick={startNewPublication}>
            <Plus aria-hidden="true" /> New publication
          </Button>
        </div>

        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <section aria-labelledby="publication-form-title">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="publication-form-title" className="text-xl font-semibold">
                {editingId ? "Update publication" : "Add publication"}
              </h2>
              {editingId && (
                <Button type="button" variant="ghost" size="sm" onClick={startNewPublication}>
                  <X aria-hidden="true" /> Cancel edit
                </Button>
              )}
            </div>

            {!editingId && (
              <form className="mb-7 grid gap-2" onSubmit={(event) => void ingestLink(event)}>
                <Label htmlFor="paper-link">Paper link or DOI</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="paper-link"
                    className="min-w-0 flex-1"
                    required
                    maxLength={1000}
                    placeholder="https://link.springer.com/article/10.…"
                    value={paperLink}
                    onChange={(event) => setPaperLink(event.target.value)}
                  />
                  <Button type="submit" disabled={ingesting || !paperLink.trim()}>
                    <Download aria-hidden="true" /> {ingesting ? "Reading, up to a minute…" : "Get details"}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  Paste the paper's link. The title, journal, year, DOI and co-authors are read from it.
                </p>
              </form>
            )}

            {!showForm && notice && (
              <p role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                {notice.text}
              </p>
            )}

            {showForm && (
            <form className="grid gap-5" onSubmit={(event) => void submitPublication(event)}>
              <div className="grid gap-2">
                <Label htmlFor="publication-title">Title</Label>
                <Input id="publication-title" required maxLength={500} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="publication-type">Type</Label>
                  <Select value={form.type} onValueChange={(type) => setForm({ ...form, type })}>
                    <SelectTrigger id="publication-type"><SelectValue placeholder="Choose a type" /></SelectTrigger>
                    <SelectContent>
                      {PUBLICATION_TYPES.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="publication-year">Year</Label>
                  <Input id="publication-year" type="number" inputMode="numeric" min="1000" max="9999" required value={form.publication_year} onChange={(event) => setForm({ ...form, publication_year: event.target.value })} />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="publication-venue">Journal, publisher, or venue</Label>
                <Input id="publication-venue" maxLength={300} value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="publication-doi">DOI</Label>
                  <Input id="publication-doi" maxLength={250} placeholder="10.xxxx/xxxxx" value={form.doi} onChange={(event) => setForm({ ...form, doi: event.target.value })} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="publication-url">Publication link</Label>
                  <Input id="publication-url" type="url" maxLength={1000} placeholder="https://…" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="publication-description">Note</Label>
                <Textarea id="publication-description" maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>

              {duplicateNote && (
                <p role="alert" className="border-l-2 border-destructive pl-4 text-sm text-destructive">{duplicateNote}</p>
              )}
              {notice && (
                <p role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                  {notice.text}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={saving}>
                  <Save aria-hidden="true" /> {saving ? "Saving…" : editingId ? "Save changes" : "Add publication"}
                </Button>
                {notice?.kind === "success" && (
                  <Button asChild type="button" variant="outline">
                    <Link to="/publications">View public page <ExternalLink aria-hidden="true" /></Link>
                  </Button>
                )}
              </div>
            </form>
            )}
          </section>

          <section aria-labelledby="existing-publications-title" className="border-t border-border pt-7 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <h2 id="existing-publications-title" className="text-xl font-semibold">Existing publications</h2>
              <span className="text-sm text-muted-foreground">{publications.length}</span>
            </div>
            {listLoading ? (
              <p role="status" className="text-sm text-muted-foreground">Loading publications…</p>
            ) : publications.length === 0 ? (
              <p className="text-sm text-muted-foreground">No publications have been added here yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {publications.map((publication) => (
                  <li key={publication.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
                    <div className="min-w-0">
                      <h3 className="font-medium leading-snug">{publication.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {PUBLICATION_TYPES.find((option) => option.value === publication.type)?.label ?? publication.type}
                        {publication.venue ? ` · ${publication.venue}` : ""} · {publication.publication_year}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="icon" aria-label={`Edit ${publication.title}`} title="Edit publication" onClick={() => editPublication(publication)}>
                      <Pencil aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}