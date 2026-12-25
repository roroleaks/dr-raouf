// Server-side network calls behind "Get details". Only the server function may use this.
import {
  draftFromCsl,
  draftFromHtml,
  draftFromOwnWork,
  isRepositoryDoi,
  linkSpellsTitle,
  preferJournal,
  type OwnWork,
  extractDoi,
  isFetchableUrl,
  mergeDrafts,
  sameArticle,
  typeFromDataCite,
  type CslRecord,
  type PublicationDraft,
} from "./publication-ingest";

type DataCiteRecord = {
  data?: { attributes?: { types?: { resourceTypeGeneral?: string; resourceType?: string } } };
};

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

type CrossrefList = {
  message?: { items?: { DOI?: string; resource?: { primary?: { URL?: string } } }[] };
};
type OrcidValue = { value?: string } | null;
type OrcidWorks = {
  group?: {
    "work-summary"?: {
      title?: { title?: OrcidValue } | null;
      type?: string;
      "journal-title"?: OrcidValue;
      "publication-date"?: { year?: OrcidValue } | null;
      url?: OrcidValue;
      "external-ids"?: {
        "external-id"?: { "external-id-type"?: string; "external-id-value"?: string }[];
      } | null;
    }[];
  }[];
};

/** The researcher's public ORCID record, the same one the automatic update reads. */
const ORCID_WORKS = "https://pub.orcid.org/v3.0/0009-0001-4841-1656/works";

async function readJson<T>(url: string, timeout: number): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeout),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function readOwnWorks(): Promise<OwnWork[]> {
  const works = await readJson<OrcidWorks>(ORCID_WORKS, 12000);
  return (works?.group ?? [])
    .flatMap((group) => group["work-summary"] ?? [])
    .map((work) => {
      const ids = work["external-ids"]?.["external-id"] ?? [];
      const doi = ids.find((id) => id["external-id-type"] === "doi")?.["external-id-value"] ?? "";
      return {
        title: work.title?.title?.value ?? "",
        type: work.type ?? "",
        journal: work["journal-title"]?.value ?? "",
        year: Number(work["publication-date"]?.year?.value) || null,
        doi: extractDoi(doi) ?? "",
        url: work.url?.value ?? "",
      };
    });
}

/** Compares the link with the web address registered for each of the researcher's own DOIs. */
async function findOwnDoi(link: string, works: OwnWork[]): Promise<string | null> {
  const dois = [...new Set(works.map((work) => work.doi))].filter(
    (doi) => doi && !isRepositoryDoi(doi) && !doi.includes(","),
  );
  if (!dois.length) return null;
  const query = new URLSearchParams({
    filter: dois.map((doi) => `doi:${doi}`).join(","),
    rows: "200",
    select: "DOI,resource",
  });
  const list = await searchCrossref(query);
  const match = list.message?.items?.find((item) =>
    sameArticle(link, item.resource?.primary?.URL ?? ""),
  );
  return match?.DOI?.toLowerCase() ?? null;
}

async function readGithub(link: string): Promise<PublicationDraft | null> {
  const repo = link.match(/^https?:\/\/(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+)/i)?.[1];
  if (!repo) return null;
  const data = await readJson<{ name?: string; description?: string; created_at?: string }>(
    `https://api.github.com/repos/${repo.replace(/\.git$/, "")}`,
    10000,
  );
  if (!data?.name) return null;
  return {
    title: data.name,
    type: "software",
    publication_year: Number(data.created_at?.slice(0, 4)) || null,
    venue: "GitHub",
    doi: "",
    url: link,
    description: data.description ?? "",
  };
}

/** The registry did not answer, which is not the same as the paper being unknown. */
class RegistryBusy extends Error {}

/** Crossref is slow for searches and takes one at a time, so wait and retry when it is busy. */
async function searchCrossref(query: URLSearchParams): Promise<CrossrefList> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 2500 * attempt));
    try {
      const res = await fetch(`https://api.crossref.org/works?${query}`, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) return (await res.json()) as CrossrefList;
      if (res.status !== 429 && res.status < 500) return {};
    } catch (error) {
      // One long wait is enough; a dropped connection is worth another try.
      if (error instanceof Error && error.name === "TimeoutError") break;
    }
  }
  throw new RegistryBusy();
}

/** Publishers register each paper's web address with its DOI; look the link up there. */
async function findDoiInCrossref(link: string): Promise<string | null> {
  const list = await searchCrossref(
    new URLSearchParams({
      filter: `content-domain:${new URL(link).hostname.replace(/^www\./, "")}`,
      sort: "created",
      order: "desc",
      rows: "1000",
      select: "DOI,resource",
    }),
  );
  const match = list.message?.items?.find((item) =>
    sameArticle(link, item.resource?.primary?.URL ?? ""),
  );
  return match?.DOI?.toLowerCase() ?? null;
}

/** Finds a paper from its link alone: the researcher's own works first, then the whole journal. */
async function findByLink(link: string, works: OwnWork[]): Promise<PublicationDraft | null> {
  const own = works.find((w) => sameArticle(link, w.url) || linkSpellsTitle(link, w.title));
  const doi =
    own?.doi || (own ? null : ((await findOwnDoi(link, works)) ?? (await findDoiInCrossref(link))));
  const byDoi = doi ? await readByDoi(doi, link) : null;
  if (!own) return byDoi?.title ? byDoi : null;
  // The link is the publisher's, so a repository copy must not supply the journal or type.
  const copy = byDoi && isRepositoryDoi(byDoi.doi) ? { ...byDoi, venue: "" } : byDoi;
  return mergeDrafts(draftFromOwnWork(own, link), copy);
}

/** Some journals refuse automatic reading or drop the connection; that is respected. */
class PageBlocked extends Error {}

async function readPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if ([401, 403, 429].includes(res.status)) throw new PageBlocked();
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
  } catch (error) {
    throw error instanceof PageBlocked ? error : new PageBlocked();
  }
}

export type IngestResult =
  { draft: PublicationDraft; source: "doi" | "page" | "doi+page" } | { error: string };

/** Reads a paper's details from its link: DOI registry, then the page, then a registry search. */
export async function readPaper(input: string): Promise<IngestResult> {
  const pasted = input.replace(/^doi:\s*/i, "");
  const link = /^https?:\/\//i.test(pasted)
    ? pasted
    : pasted.startsWith("10.")
      ? `https://doi.org/${pasted}`
      : `https://${pasted}`;
  if (!isFetchableUrl(link)) return { error: "Paste a public https:// link to the paper." };

  const app = await readGithub(link);
  if (app) return { draft: app, source: "page" };

  let doi = extractDoi(link);
  const cslDraft = doi ? await readByDoi(doi, link) : null;

  // The page also fills what the registry lacks, such as new papers not yet indexed.
  const needPage = !cslDraft || !cslDraft.title || !cslDraft.publication_year || !cslDraft.venue;
  let blocked = false;
  const html = needPage
    ? await readPage(link).catch(() => {
        blocked = true;
        return null;
      })
    : null;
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

  // A page without citation details, or one that may not be read: ask the registries.
  if (!doi && (!pageDraft || !pageDraft.publication_year || !pageDraft.venue)) {
    let found: PublicationDraft | null = null;
    try {
      found = await findByLink(link, await readOwnWorks());
    } catch (error) {
      if (!(error instanceof RegistryBusy)) throw error;
      if (!pageDraft) {
        return {
          error:
            "The public paper registry is busy. Wait a minute and click Get details again, or paste the paper's DOI (it starts with 10.).",
        };
      }
    }
    if (found) return { draft: mergeDrafts(found, pageDraft), source: "doi" };
  }

  if (cslDraft && cslDraft.title) {
    const draft = mergeDrafts(cslDraft, pageDraft);
    return {
      draft: isRepositoryDoi(draft.doi) ? preferJournal(draft, await readOwnWorks()) : draft,
      source: pageDraft ? "doi+page" : "doi",
    };
  }
  if (pageDraft) return { draft: pageDraft, source: "page" };
  if (blocked) {
    return {
      error:
        "This website could not be read automatically, and the paper was not found in the public registries. Paste the paper's DOI above instead (it starts with 10.), or enter the details by hand.",
    };
  }
  return {
    error: "No paper details were found at that link. Check it, or enter the details by hand.",
  };
}
