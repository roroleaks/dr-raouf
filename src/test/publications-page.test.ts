import { existsSync, readFileSync } from "node:fs";
// @ts-expect-error jsdom ships no type declarations
import { JSDOM } from "jsdom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const html = readFileSync("public/publications.html", "utf8");
let doc: Document;

const titles = (selector: string) =>
  [...doc.querySelectorAll(`${selector} .pub-title`)].map((node) => node.textContent ?? "");
const key = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const ranks = (selector: string) =>
  [...doc.querySelectorAll(`${selector} .year-badge`)].map((node) => {
    const [year, month] = (node.textContent ?? "").split("-");
    return Number(year) * 100 + Number(month ?? 13);
  });
const stat = (label: string) =>
  [...doc.querySelectorAll(".stat")]
    .find((node) => node.querySelector(".stat-label")?.textContent === label)
    ?.querySelector(".stat-num")?.textContent;

// The same rows the editor database held when the repeats were reported.
const rows = [
  {
    id: "self-reported",
    title:
      "Self-Reported Use, Attitudes, and Practices of Medical Professionals Toward Generative Artificial Intelligence in Clinical Settings : A Cross-Sectional Study in Egypt",
    type: "journal-article",
    publication_year: 2026,
    venue: "Changed journal name",
    doi: "https://doi.org/10.21608/ebwhj.2026.512202.1609",
    url: "https://ebwhj.journals.ekb.eg/new/en/articles/533652",
  },
  {
    title:
      "A Novel Approach: Implementing A Breaking Bad News Protocol in The ICSI Failure Meeting SPIKES, ABCDE, SAAIQ, BREAKS or SAD NEWS — What the Evidence Supports When A Cycle Fails",
    type: "journal-article",
    publication_year: 2026,
    doi: null,
    url: null,
  },
  {
    id: "ai-pico",
    title: "AI-PICO: renamed",
    venue: "Journal of Current Medical Research and Practice",
    type: "journal-article",
    publication_year: 2026,
    doi: "https://doi.org/10.21608/JCMRP.2026.527631.1596",
    url: null,
  },
  {
    title: "AIVF",
    type: "journal-article",
    publication_year: 2026,
    doi: "10.5281/zenodo.23346889",
    url: "https://github.com/roroleaks/AIVF",
  },
  {
    title: "OMRI registration",
    type: "journal-article",
    publication_year: 2026,
    doi: "10.17605/OSF.IO/7FA9R",
    url: "https://osf.io/7fa9r/overview",
  },
  {
    title: "A new app",
    type: "journal-article",
    publication_year: 2026,
    doi: null,
    url: "https://github.com/roroleaks/new-app",
  },
];

const sync = (publications: object[]) => {
  const win = doc.defaultView!;
  win.dispatchEvent(
    new win.MessageEvent("message", {
      origin: "https://example.test",
      source: win,
      data: { type: "publications:sync", publications },
    }),
  );
};

describe("public publications page", () => {
  beforeAll(() => {
    const dom = new JSDOM(html, {
      runScripts: "dangerously",
      url: "https://example.test/publications.html",
    });
    doc = dom.window.document;
  });

  const checkList = () => {
    const all = [...titles("#pubList"), ...titles("#softwareList")].map(key);
    expect(all.filter((title, index) => all.indexOf(title) !== index)).toEqual([]);
    const dois = [...doc.querySelectorAll(".doi")].map((node) =>
      (node.textContent ?? "").toLowerCase(),
    );
    expect(dois.filter((doi, index) => dois.indexOf(doi) !== index)).toEqual([]);
    for (const selector of ["#pubList", "#softwareList"]) {
      expect(ranks(selector)).toEqual([...ranks(selector)].sort((a, b) => b - a));
    }
    expect(doc.querySelectorAll('#pubList [data-type="software"]')).toHaveLength(0);
    expect(
      doc.querySelectorAll('#softwareList .pub-entry:not([data-type="software"])'),
    ).toHaveLength(0);
    expect(stat("Publications")).toBe(String(titles("#pubList").length));
    expect(stat("Apps & Software")).toBe(String(titles("#softwareList").length));
  };

  it("never presents a ResearchGate upload as a journal article", () => {
    const uploads = [...doc.querySelectorAll<HTMLElement>("#pubList .pub-entry")].filter((entry) =>
      entry.querySelector(".doi")?.textContent?.includes("10.13140/"),
    );
    expect(uploads.length).toBeGreaterThan(15);
    for (const entry of uploads) {
      expect(entry.dataset["type"]).not.toBe("journal-article");
      expect(entry.querySelector(".pub-venue")?.textContent).toBe("ResearchGate");
    }
  });

  it("names saved links by the site they open", () => {
    sync(rows);
    const icsi = [...doc.querySelectorAll("#pubList .pub-entry")].find((entry) =>
      entry.textContent?.includes("Breaking Bad News"),
    );
    const labels = [...(icsi?.querySelectorAll(".pub-link") ?? [])].map((a) => a.textContent);
    expect(labels).toEqual(["Publisher ↗", "Zenodo ↗"]);
    sync([]);
  });

  it("never mentions Figshare, which closed the account", () => {
    sync([
      {
        title: "A paper saved with a dead link",
        type: "journal-article",
        publication_year: 2026,
        doi: "10.6084/m9.figshare.1",
        url: "https://figshare.com/articles/1",
      },
    ]);
    const entries = [...doc.querySelectorAll(".pub-entry")];
    expect(entries.some((n) => n.textContent?.includes("saved with a dead link"))).toBe(true);
    for (const entry of entries) expect(entry.outerHTML).not.toMatch(/figshare|10\.6084/i);
    sync([]);
  });

  it("keeps a paper's screenshot when the editor replaces its details", () => {
    const shots = () => [...doc.querySelectorAll("#pubList .pub-shot")];
    const count = shots().length;
    expect(count).toBeGreaterThanOrEqual(30);
    for (const shot of shots()) expect(existsSync(`public${shot.getAttribute("src")}`)).toBe(true);
    sync(rows);
    // The OMRI registration exists only as a saved entry and brings its own screenshot.
    expect(shots()).toHaveLength(count + 1);
    for (const shot of shots()) expect(existsSync(`public${shot.getAttribute("src")}`)).toBe(true);
    sync([]);
  });

  it("shows one icon on every app and none on papers", () => {
    const check = () => {
      for (const entry of doc.querySelectorAll("#softwareList .pub-entry")) {
        const icons = entry.querySelectorAll(".app-icon");
        expect(icons).toHaveLength(1);
        expect(entry.lastElementChild).toBe(icons[0]);
        const src = icons[0]?.getAttribute("src");
        if (src) expect(existsSync(`public${src}`)).toBe(true);
      }
      expect(doc.querySelectorAll("#pubList .app-icon")).toHaveLength(0);
      const letters = [...doc.querySelectorAll(".app-icon-letter")].map((n) => n.textContent);
      return letters;
    };
    expect(check()).toEqual([]);
    sync(rows);
    expect(check()).toEqual(["A"]);
    sync([]);
  });

  it("lists each work once, newest first, with apps kept apart", checkList);

  it("adds database rows without repeating or misfiling them", () => {
    const papers = titles("#pubList").length;
    const apps = titles("#softwareList").length;
    sync(rows);
    expect(titles("#pubList")).toHaveLength(papers + 1);
    expect(titles("#softwareList")).toHaveLength(apps + 1);
    const omri = [...doc.querySelectorAll("#pubList .pub-entry")].find((node) =>
      node.textContent?.includes("OMRI registration"),
    );
    expect(omri?.getAttribute("data-type")).toBe("registration");
    checkList();
  });

  it("shows details saved in the editor and keeps what they leave out", () => {
    sync(rows);
    const entry = doc.querySelector('[data-publication-id="self-reported"]');
    const links = [...(entry?.querySelectorAll("a") ?? [])].map((a) => a.getAttribute("href"));
    expect(entry?.querySelector(".pub-venue")?.textContent).toBe("Changed journal name");
    expect(entry?.querySelector(".year-badge")?.textContent).toBe("2026-10");
    expect(entry?.querySelector(".note")?.textContent).toContain("Rania Anwar Mohamed");
    expect(links[0]).toBe("https://ebwhj.journals.ekb.eg/new/en/articles/533652");
    expect(links).toContain("https://www.researchgate.net/publication/416239417");
    expect(titles("#softwareList")).toContain("AIVF");
    expect(doc.querySelector('[data-publication-id="ai-pico"] .pub-venue')?.textContent).toContain(
      "pp. 245–249",
    );
  });

  it("restores the built-in details when an editor entry goes away", () => {
    sync(rows);
    sync([]);
    expect(doc.querySelectorAll("[data-database-publication]")).toHaveLength(0);
    expect(titles("#softwareList")).not.toContain("AIVF");
    checkList();
  });
});

describe("live ORCID update", () => {
  const work = (type: string, title: string, doi: string, journal?: string) => ({
    "work-summary": [
      {
        type,
        title: { title: { value: title } },
        "journal-title": journal ? { value: journal } : null,
        "publication-date": { year: { value: "2027" }, month: { value: "1" } },
        url: null,
        "external-ids": {
          "external-id": doi
            ? [
                {
                  "external-id-type": "doi",
                  "external-id-value": doi,
                  "external-id-relationship": "self",
                },
              ]
            : [],
        },
      },
    ],
  });

  const open = async (fetch: () => Promise<unknown>) => {
    const dom = new JSDOM(html, {
      runScripts: "dangerously",
      url: "https://example.test/publications.html",
      beforeParse: (window: { fetch: unknown }) => {
        window.fetch = fetch;
      },
    });
    const page: Document = dom.window.document;
    await vi.waitFor(() =>
      expect(page.getElementById("orcidStatus")?.textContent).not.toContain("Checking"),
    );
    return page;
  };
  const added = (page: Document) =>
    [...page.querySelectorAll<HTMLElement>("[data-orcid-publication]")].map((entry) => [
      entry.dataset["type"],
      entry.querySelector(".pub-title")?.textContent,
      entry.querySelector(".year-badge")?.textContent,
    ]);

  it("adds only works that are not listed yet, each once and in the right section", async () => {
    const group = [
      work("journal-article", "A brand new trial &amp; its results", "10.1000/new.1", "A Journal"),
      work("journal-article", "A Brand New Trial & Its Results", "10.1000/new.2", "A Journal"),
      work("journal-article", "Figshare deposit about something else", "10.6084/m9.figshare.1"),
      // Replaced by the narrative overview, and must not return.
      work(
        "preprint",
        "The Role of Artificial Intelligence in Infertility Management: A Systematic Review of Current Applications and Future Directions",
        "10.13140/rg.2.2.29243.68642",
      ),
      work("software", "roroleaks/fresh-tool: v1", "10.5281/zenodo.1"),
      // Already listed: by DOI, and by a slightly different title.
      work("journal-article", "Any title", "10.1186/S43043-026-00382-6", "Any journal"),
      work(
        "preprint",
        "Untitled Healing Beyond Tissue: Relational Well-Being, Psychosexual Stability, Body Image, Stress Biology, and",
        "",
      ),
    ];
    const page = await open(async () => ({ ok: true, json: async () => ({ group }) }));

    expect(added(page)).toEqual([
      ["journal-article", "A brand new trial & its results", "2027-01"],
      ["software", "roroleaks/fresh-tool: v1", "2027-01"],
    ]);
    expect(page.querySelector("#pubList .pub-num")?.textContent).toBe("1");
    expect(page.getElementById("orcidStatus")?.textContent).toContain("Up to date with ORCID");
  });

  it("keeps the saved list when ORCID cannot be reached", async () => {
    const page = await open(async () => {
      throw new Error("offline");
    });

    expect(added(page)).toEqual([]);
    expect(page.querySelectorAll("#pubList .pub-entry").length).toBeGreaterThanOrEqual(40);
    expect(page.getElementById("orcidStatus")?.textContent).toContain("saved list");
  });
});
