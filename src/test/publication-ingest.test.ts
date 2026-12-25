import { describe, expect, it } from "vitest";
import {
  draftFromCsl,
  draftFromHtml,
  extractDoi,
  isFetchableUrl,
  mergeDrafts,
  linkSpellsTitle,
  missingDetails,
  preferJournal,
  sameArticle,
  typeFromDataCite,
} from "@/lib/publication-ingest";

const springerLink = "https://link.springer.com/article/10.1186/s43043-026-00382-6";

const springerHead = `<html><head>
<meta name="dc.title" content="Can artificial intelligence improve the ultrasonographic diagnosis of endometriosis? A narrative review by disease phenotype"/>
<meta name="dc.type" content="ReviewPaper"/>
<meta name="citation_journal_title" content="Middle East Fertility Society Journal"/>
<meta name="citation_title" content="Can artificial intelligence improve the ultrasonographic diagnosis of endometriosis? A narrative review by disease phenotype"/>
<meta name="citation_online_date" content="2026/12/21"/>
<meta name="citation_article_type" content="Review"/>
<meta name="citation_doi" content="10.1186/s43043-026-00382-6"/>
<meta name="citation_fulltext_html_url" content="https://link.springer.com/article/10.1186/s43043-026-00382-6"/>
<meta name="citation_author" content="Rizk, Botros"/>
<meta name="citation_author" content="Roshdy, Raouf"/>
<meta property="og:type" content="article"/>
</head><body></body></html>`;

describe("publication link ingest", () => {
  it("finds the DOI in publisher, PDF and doi.org links", () => {
    expect(extractDoi(springerLink)).toBe("10.1186/s43043-026-00382-6");
    expect(extractDoi("https://link.springer.com/content/pdf/10.1186/s43043-026-00382-6.pdf")).toBe(
      "10.1186/s43043-026-00382-6",
    );
    expect(extractDoi("https://doi.org/10.5281/zenodo.22998263")).toBe("10.5281/zenodo.22998263");
    expect(extractDoi("https://www.frontiersin.org/articles/10.3389/fmed.2024.1/full")).toBe(
      "10.3389/fmed.2024.1",
    );
    expect(extractDoi("https://example.com/no-doi-here")).toBeNull();
  });

  it("reads a Springer article page", () => {
    expect(draftFromHtml(springerHead, springerLink)).toEqual({
      title:
        "Can artificial intelligence improve the ultrasonographic diagnosis of endometriosis? A narrative review by disease phenotype",
      type: "journal-article",
      publication_year: 2026,
      venue: "Middle East Fertility Society Journal",
      doi: "10.1186/s43043-026-00382-6",
      url: springerLink,
      description: "Co-authored with Botros Rizk",
    });
  });

  it("reads DOI citation JSON and fills gaps from the page", () => {
    const csl = draftFromCsl(
      {
        title: "A preprint",
        type: "posted-content",
        DOI: "10.6084/M9.FIGSHARE.1",
        issued: { "date-parts": [[2025, 3]] },
        author: [
          { given: "Raouf", family: "Roshdy" },
          { given: "Ada", family: "Lovelace" },
        ],
      },
      "https://figshare.com/x",
    );
    expect(csl).toMatchObject({
      type: "preprint",
      publication_year: 2025,
      doi: "10.6084/m9.figshare.1",
      venue: "",
      description: "Co-authored with Ada Lovelace",
    });
    expect(mergeDrafts(csl, { ...csl, venue: "Figshare" }).venue).toBe("Figshare");
  });

  it("does not call repository records journal articles", () => {
    expect(typeFromDataCite("StudyRegistration", "Pre-registration")).toBe("registration");
    expect(typeFromDataCite("Text", "Poster")).toBe("poster");
    expect(typeFromDataCite("Software", "")).toBe("software");
    expect(
      draftFromCsl(
        { title: "OMRI", type: "article", DOI: "10.17605/osf.io/7fa9r" },
        "https://osf.io/7fa9r",
      ).type,
    ).toBe("");
    expect(
      draftFromCsl(
        { title: "P", type: "article-journal", DOI: "10.5281/zenodo.1" },
        "https://zenodo.org/records/1",
      ).type,
    ).toBe("");
    expect(
      draftFromCsl({ title: "J", type: "article-journal", DOI: "10.1186/x" }, "https://example.org")
        .type,
    ).toBe("journal-article");
  });

  it("refuses links the server must not fetch", () => {
    expect(isFetchableUrl(springerLink)).toBe(true);
    expect(isFetchableUrl("http://localhost:3000/")).toBe(false);
    expect(isFetchableUrl("http://127.0.0.1/")).toBe(false);
    expect(isFetchableUrl("http://169.254.169.254/latest")).toBe(false);
    expect(isFetchableUrl("http://192.168.1.4/")).toBe(false);
    expect(isFetchableUrl("file:///etc/passwd")).toBe(false);
  });
});

describe("finding a paper from its journal link", () => {
  const link = "https://ebwhj.journals.ekb.eg/new/en/articles/533652";

  it("matches the address the publisher registered", () => {
    expect(sameArticle(link, "https://ebwhj.journals.ekb.eg/article_533652.html")).toBe(true);
    expect(sameArticle("https://journals.ekb.eg/article_533652.html", link)).toBe(true);
  });

  it("does not match another article or another website", () => {
    expect(sameArticle(link, "https://ebwhj.journals.ekb.eg/article_533653.html")).toBe(false);
    expect(sameArticle(link, "https://example.org/article_533652.html")).toBe(false);
    expect(sameArticle(link, "")).toBe(false);
  });

  it("keeps volume, issue and pages", () => {
    const draft = draftFromCsl(
      {
        title: "T",
        type: "journal-article",
        "container-title": "Journal",
        volume: "16",
        issue: "1",
        page: "1-8",
        issued: { "date-parts": [[2026]] },
      },
      link,
    );
    expect(draft.venue).toBe("Journal (Vol. 16, Issue 1, pp. 1–8, 2026)");
  });
});

describe("the researcher's own record", () => {
  const work = {
    title: "Healing Beyond Tissue: Relational Well-Being and Outcomes",
    type: "journal-article",
    journal: "A Journal",
    year: 2026,
    doi: "",
    url: "",
  };
  const copy = {
    title: work.title,
    type: "other" as const,
    publication_year: 2026,
    venue: "Zenodo",
    doi: "10.5281/zenodo.1",
    url: "https://doi.org/10.5281/zenodo.1",
    description: "",
  };

  it("recognises a title spelled out in a link", () => {
    const base = "https://example.org/articles/";
    expect(
      linkSpellsTitle(base + "healing-beyond-tissue-relational-wellbeing-an.pdf", work.title),
    ).toBe(true);
    expect(linkSpellsTitle(base + "healing.pdf", work.title)).toBe(false);
  });

  it("names the journal for a repository copy only", () => {
    expect(preferJournal(copy, [work])).toMatchObject({
      type: "journal-article",
      venue: "A Journal",
    });
    expect(preferJournal({ ...copy, doi: "10.1186/x" }, [work]).venue).toBe("Zenodo");
  });

  it("lists what is still missing", () => {
    expect(missingDetails(copy)).toEqual(["co-authors or description"]);
  });
});
