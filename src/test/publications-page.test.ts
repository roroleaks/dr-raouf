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
    title:
      "A Novel Approach: Implementing A Breaking Bad News Protocol in The ICSI Failure Meeting SPIKES, ABCDE, SAAIQ, BREAKS or SAD NEWS — What the Evidence Supports When A Cycle Fails",
    type: "journal-article",
    publication_year: 2026,
    doi: null,
    url: null,
  },
  {
    title: "AI-PICO: renamed",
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
    const { defaultView: win } = doc;
    win!.dispatchEvent(
      new win!.MessageEvent("message", {
        origin: "https://example.test",
        source: win!,
        data: { type: "publications:sync", publications: rows },
      }),
    );
    expect(titles("#pubList")).toHaveLength(papers + 1);
    expect(titles("#softwareList")).toHaveLength(apps + 1);
    const omri = [...doc.querySelectorAll("#pubList .pub-entry")].find((node) =>
      node.textContent?.includes("OMRI registration"),
    );
    expect(omri?.getAttribute("data-type")).toBe("registration");
    checkList();
  });
});
