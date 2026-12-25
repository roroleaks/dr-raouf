// Turns a pasted paper link into the fields the publication editor saves.
// Pure functions only: the network calls live in publication-ingest.functions.ts.

export const PUBLICATION_TYPES = [
  { value: "journal-article", label: "Journal article" },
  { value: "preprint", label: "Preprint" },
  { value: "conference-paper", label: "Conference paper" },
  { value: "poster", label: "Poster" },
  { value: "registration", label: "Study registration" },
  { value: "other", label: "Report or other" },
  { value: "software", label: "Software / app" },
] as const;

export type PublicationType = (typeof PUBLICATION_TYPES)[number]["value"];

export type PublicationDraft = {
  title: string;
  /** Empty when the source does not say; the editor then has to choose. */
  type: PublicationType | "";
  publication_year: number | null;
  venue: string;
  doi: string;
  url: string;
  description: string;
};

/** The researcher's own name is left out of the "Co-authored with" note. */
const OWN_NAME = /\broshdy\b/i;

export function cleanDoi(value: string): string {
  return value
    .trim()
    .replace(/^doi:\s*/i, "")
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/[.,;)\]]+$/, "")
    .toLowerCase();
}

/** Finds a DOI inside a link such as link.springer.com/article/10.1186/... or doi.org/10.... */
export function extractDoi(link: string): string | null {
  let text = link;
  try {
    text = decodeURIComponent(link);
  } catch {
    /* keep the raw link */
  }
  const match = text.match(/10\.\d{4,9}\/[^\s?#"'<>]+/i);
  if (!match) return null;
  const doi = match[0]
    .replace(/\.pdf$/i, "")
    .replace(/\/(full|abstract|pdf|epdf|fulltext|html)$/i, "");
  return cleanDoi(doi);
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function tidy(value: unknown): string {
  if (Array.isArray(value)) value = value[0];
  if (typeof value !== "string") return "";
  return decodeEntities(value.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

/** "Rizk, Botros" -> "Botros Rizk" */
export function displayName(name: string): string {
  const parts = name
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length === 2 ? `${parts[1]} ${parts[0]}` : name.trim();
}

export function coAuthorNote(authors: string[]): string {
  const others = authors.map(displayName).filter((name) => name && !OWN_NAME.test(name));
  return others.length ? `Co-authored with ${others.join(", ")}` : "";
}

/** Repositories (Zenodo, Figshare, ResearchGate, OSF) host files; they are not journals. */
const REPOSITORY_DOI = /^10\.(5281|6084|13140|17605)\//;

/** Zenodo, OSF and similar registries state what a record is; "" means they do not say. */
export function typeFromDataCite(general: string, specific: string): PublicationDraft["type"] {
  if (/poster/i.test(specific)) return "poster";
  switch (general.toLowerCase()) {
    case "studyregistration":
      return "registration";
    case "software":
      return "software";
    case "preprint":
      return "preprint";
    case "conferencepaper":
    case "conferenceproceeding":
      return "conference-paper";
    case "journalarticle":
    case "journal":
    case "report":
    case "dataset":
      return "other";
    default:
      return /preprint/i.test(specific) ? "preprint" : "";
  }
}

function mapType(raw: string, doi: string, link: string): PublicationDraft["type"] {
  const value = raw.toLowerCase();
  if (/^https?:\/\/(www\.)?github\.com\//i.test(link)) return "software";
  if (/registration/.test(value)) return "registration";
  if (/poster/.test(value)) return "poster";
  if (/posted-content|preprint/.test(value)) return "preprint";
  if (/conference|proceedings/.test(value)) return "conference-paper";
  if (/software/.test(value)) return "software";
  if (/report|dataset|book|chapter|thesis|other/.test(value)) return "other";
  if (/journal|review|research/.test(value) && !REPOSITORY_DOI.test(doi)) return "journal-article";
  return "";
}

function venueWithVolume(
  journal: string,
  volume: string,
  year: number | null,
  issue = "",
  pages = "",
): string {
  if (!journal) return "";
  const parts = [
    volume && `Vol. ${volume}`,
    issue && `Issue ${issue}`,
    pages && `pp. ${pages.replace(/\s*[-–]+\s*/g, "–")}`,
  ].filter(Boolean);
  if (!parts.length) return journal;
  return `${journal} (${[...parts, year].filter(Boolean).join(", ")})`;
}

/** The part of a journal link that names the article: its number, or else its slug. */
function articleKey(url: URL): string | null {
  const numbers = url.pathname.match(/\d{4,}/g);
  if (numbers) return numbers[numbers.length - 1] ?? null;
  const slug = url.pathname.split("/").filter(Boolean).pop() ?? "";
  return slug.length >= 12 ? slug.replace(/\.\w{2,5}$/, "").toLowerCase() : null;
}

/** True when two links on the same journal website name the same article. */
export function sameArticle(a: string, b: string): boolean {
  try {
    const [first, second] = [new URL(a), new URL(b)];
    const [hostA, hostB] = [first, second].map((u) =>
      u.hostname.toLowerCase().replace(/^www\./, ""),
    );
    const sameSite =
      hostA === hostB || hostA!.endsWith(`.${hostB}`) || hostB!.endsWith(`.${hostA}`);
    const key = articleKey(first);
    return sameSite && key !== null && key === articleKey(second);
  } catch {
    return false;
  }
}

const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");

/** True when a link spells out the start of a paper's title, as many publishers' links do. */
export function linkSpellsTitle(link: string, title: string): boolean {
  try {
    const last = new URL(link).pathname.split("/").filter(Boolean).pop() ?? "";
    const slug = letters(last.replace(/\.\w{2,5}$/, ""));
    return slug.length >= 25 && letters(title).startsWith(slug);
  } catch {
    return false;
  }
}

export type OwnWork = {
  title: string;
  type: string;
  journal: string;
  year: number | null;
  doi: string;
  url: string;
};

export function draftFromOwnWork(work: OwnWork, link: string): PublicationDraft {
  return {
    title: work.title,
    type: PUBLICATION_TYPES.find(({ value }) => value === work.type)?.value ?? "",
    publication_year: work.year,
    venue: work.journal,
    doi: work.doi,
    url: link,
    description: "",
  };
}

/** A repository copy names Zenodo or Figshare as its venue; the ORCID record can name the journal. */
export function preferJournal(draft: PublicationDraft, works: OwnWork[]): PublicationDraft {
  if (!isRepositoryDoi(draft.doi)) return draft;
  const work = works.find(
    (w) => w.type === "journal-article" && w.journal && letters(w.title) === letters(draft.title),
  );
  return work ? { ...draft, type: "journal-article", venue: work.journal } : draft;
}

export function isRepositoryDoi(doi: string): boolean {
  return REPOSITORY_DOI.test(doi);
}

/** Names what the editor still has to fill in. */
export function missingDetails(draft: Omit<PublicationDraft, "type"> & { type: string }): string[] {
  return [
    !draft.title && "title",
    !draft.type && "type",
    !draft.publication_year && "year",
    !draft.venue && "journal",
    !draft.doi && "DOI",
    !draft.description && "co-authors or description",
  ].filter((name): name is string => Boolean(name));
}

function yearFrom(value: string): number | null {
  const match = value.match(/\b(1[89]\d{2}|2\d{3})\b/);
  return match ? Number(match[1]) : null;
}

type CslName = { given?: string; family?: string; literal?: string; name?: string };
type CslDate = { "date-parts"?: (number | string)[][] };
export type CslRecord = {
  title?: string | string[];
  "container-title"?: string | string[];
  publisher?: string;
  type?: string;
  volume?: string | number;
  issue?: string | number;
  page?: string;
  DOI?: string;
  URL?: string;
  author?: CslName[];
  issued?: CslDate;
  published?: CslDate;
  "published-online"?: CslDate;
  "published-print"?: CslDate;
};

/** Reads citation JSON returned by doi.org (Crossref, DataCite and others). */
export function draftFromCsl(csl: CslRecord, link: string): PublicationDraft {
  const dates = [csl.issued, csl["published-online"], csl["published-print"], csl.published];
  const firstYear = dates
    .map((date) => Number(date?.["date-parts"]?.[0]?.[0]))
    .find((y) => Number.isInteger(y) && y > 1000);
  const year = firstYear ?? null;
  const authors = (csl.author ?? []).map(
    (a) => a.literal ?? a.name ?? [a.given, a.family].filter(Boolean).join(" "),
  );
  const journal = tidy(csl["container-title"]) || tidy(csl.publisher);
  return {
    title: tidy(csl.title),
    type: mapType(csl.type ?? "", csl.DOI ? cleanDoi(csl.DOI) : "", link),
    publication_year: year,
    venue: venueWithVolume(
      journal,
      csl.volume ? String(csl.volume) : "",
      year,
      csl.issue ? String(csl.issue) : "",
      csl.page ?? "",
    ),
    doi: csl.DOI ? cleanDoi(csl.DOI) : "",
    url: link,
    description: coAuthorNote(authors),
  };
}

/** Reads every <meta name|property="..." content="..."> pair, keeping repeats. */
export function readMetaTags(html: string): Map<string, string[]> {
  const tags = new Map<string, string[]>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content =
      tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (!key || content === undefined) continue;
    const list = tags.get(key) ?? [];
    list.push(decodeEntities(content).trim());
    tags.set(key, list);
  }
  return tags;
}

/** Reads the Highwire/Dublin Core tags that publishers put on article pages. */
export function draftFromHtml(html: string, link: string): PublicationDraft {
  const tags = readMetaTags(html);
  const first = (...keys: string[]) => {
    for (const key of keys) {
      const value = tags.get(key)?.find(Boolean);
      if (value) return value;
    }
    return "";
  };
  const year = yearFrom(
    first(
      "citation_publication_date",
      "citation_date",
      "citation_online_date",
      "prism.publicationdate",
      "dc.date",
      "article:published_time",
    ),
  );
  const authors = tags.get("citation_author") ?? tags.get("dc.creator") ?? [];
  const journal = first(
    "citation_journal_title",
    "prism.publicationname",
    "citation_conference_title",
    "citation_publisher",
    "dc.publisher",
    "og:site_name",
  );
  const rawDoi = first("citation_doi", "prism.doi", "dc.identifier");
  const doi = rawDoi ? (extractDoi(rawDoi) ?? "") : (extractDoi(link) ?? "");
  const pageUrl = first("citation_fulltext_html_url", "citation_abstract_html_url", "og:url");
  const kind = first("citation_article_type", "dc.type", "og:type");
  return {
    title: first("citation_title", "dc.title", "og:title"),
    type: tags.has("citation_conference_title")
      ? "conference-paper"
      : mapType(tags.has("citation_journal_title") ? `journal ${kind}` : kind, doi, link),
    publication_year: year,
    venue: venueWithVolume(
      journal,
      first("citation_volume", "prism.volume"),
      year,
      first("citation_issue", "prism.number"),
      [
        first("citation_firstpage", "prism.startingpage"),
        first("citation_lastpage", "prism.endingpage"),
      ]
        .filter(Boolean)
        .join("-"),
    ),
    doi,
    url: /^https?:\/\//i.test(pageUrl) ? pageUrl : link,
    description: coAuthorNote(authors),
  };
}

/** Fills gaps in the first draft from the second. */
export function mergeDrafts(
  primary: PublicationDraft,
  fallback: PublicationDraft | null,
): PublicationDraft {
  if (!fallback) return primary;
  return {
    title: primary.title || fallback.title,
    type: primary.type || fallback.type,
    publication_year: primary.publication_year ?? fallback.publication_year,
    venue: primary.venue || fallback.venue,
    doi: primary.doi || fallback.doi,
    url: primary.url || fallback.url,
    description: primary.description || fallback.description,
  };
}

/** Only public web addresses may be fetched by the server. */
export function isFetchableUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  )
    return false;
  if (!host.includes(".") && !host.includes(":")) return false;
  if (/^(0|10|127)\./.test(host) || /^169\.254\./.test(host) || /^192\.168\./.test(host))
    return false;
  if (
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
  )
    return false;
  if (
    host.includes(":") &&
    (host === "::1" || /^(fc|fd|fe80)/.test(host) || host.startsWith("::ffff:"))
  )
    return false;
  return true;
}
