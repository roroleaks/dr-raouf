import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPublicationEditor } from "./publication-access";
import {
  draftFromCsl,
  draftFromHtml,
  extractDoi,
  isFetchableUrl,
  mergeDrafts,
  typeFromDataCite,
  type CslRecord,
  type PublicationDraft,
} from "./publication-ingest";

type DataCiteRecord = {
  data?: { attributes?: { types?: { resourceTypeGeneral?: string; resourceType?: string } } };
};

const Input = z.object({ url: z.string().trim().min(8).max(1000) });
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (compatible; PublicationsBot/1.0)";

async function readCitationJson(doi: string): Promise<CslRecord | null> {
  try {
    const res = await fetch(`https://doi.org/${encodeURIComponent(doi).replace(/%2F/gi, "/")}`, {
      headers: { Accept: "application/vnd.citationstyles.csl+json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("json")) return null;
    return (await res.json()) as CslRecord;
  } catch {
    return null;
  }
}

/** Crossref DOIs are not in DataCite, so "" is the normal answer for journal papers. */
async function readDataCiteType(doi: string): Promise<PublicationDraft["type"]> {
  try {
    const res = await fetch(`https://api.datacite.org/dois/${encodeURIComponent(doi)}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return "";
    const types = ((await res.json()) as DataCiteRecord).data?.attributes?.types;
    return typeFromDataCite(types?.resourceTypeGeneral ?? "", types?.resourceType ?? "");
  } catch {
    return "";
  }
}

async function readByDoi(doi: string, link: string): Promise<PublicationDraft | null> {
  const [csl, type] = await Promise.all([readCitationJson(doi), readDataCiteType(doi)]);
  if (!csl) return null;
  const draft = draftFromCsl(csl, link);
  return type ? { ...draft, type } : draft;
}

async function readPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok || !res.body || !isFetchableUrl(res.url || url)) return null;
    if (!(res.headers.get("content-type") ?? "").includes("html")) return null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      // Citation tags live in <head>; stop once it is read or the page is too big.
      if (/<\/head>/i.test(html) || bytes > MAX_PAGE_BYTES) {
        await reader.cancel();
        break;
      }
    }
    return html;
  } catch {
    return null;
  }
}

export type IngestResult =
  { draft: PublicationDraft; source: "doi" | "page" | "doi+page" } | { error: string };

/** Reads a paper's details from its link: the DOI registry first, then the page's citation tags. */
export const ingestPublicationUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }): Promise<IngestResult> => {
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    if (!isPublicationEditor(email))
      return { error: "Only the editor account can add publications." };

    const link = /^https?:\/\//i.test(data.url)
      ? data.url
      : data.url.startsWith("10.")
        ? `https://doi.org/${data.url}`
        : `https://${data.url}`;
    if (!isFetchableUrl(link)) return { error: "Paste a public https:// link to the paper." };

    let doi = extractDoi(link);
    const cslDraft = doi ? await readByDoi(doi, link) : null;

    // The page also fills what the registry lacks, such as new papers not yet indexed.
    const needPage = !cslDraft || !cslDraft.title || !cslDraft.publication_year || !cslDraft.venue;
    const html = needPage ? await readPage(link) : null;
    let pageDraft = html ? draftFromHtml(html, link) : null;
    if (pageDraft && !pageDraft.title) pageDraft = null;

    if (!cslDraft && pageDraft?.doi && pageDraft.doi !== doi) {
      doi = pageDraft.doi;
      const byDoi = await readByDoi(doi, pageDraft.url);
      if (byDoi) {
        return {
          draft: mergeDrafts(byDoi, pageDraft),
          source: "doi+page",
        };
      }
    }

    if (cslDraft && cslDraft.title) {
      return { draft: mergeDrafts(cslDraft, pageDraft), source: pageDraft ? "doi+page" : "doi" };
    }
    if (pageDraft) return { draft: pageDraft, source: "page" };
    return {
      error: "No paper details were found at that link. Check it, or enter the details by hand.",
    };
  });
