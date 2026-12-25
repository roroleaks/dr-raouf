import { readFileSync } from "node:fs";
// @ts-expect-error jsdom ships no type declarations
import { JSDOM } from "jsdom";
import { beforeAll, describe, expect, it } from "vitest";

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
