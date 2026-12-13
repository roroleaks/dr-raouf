import { describe, expect, it } from "vitest";
import { zenodoSoftware } from "@/lib/projects";

describe("Zenodo software catalogue", () => {
  it("lists each repository and DOI only once", () => {
    const repositories = zenodoSoftware.map((project) => project.repository.replace(/\/+$/, "").toLowerCase());
    const dois = zenodoSoftware.map((project) => project.doi);

    expect(new Set(repositories).size).toBe(zenodoSoftware.length);
    expect(new Set(dois).size).toBe(zenodoSoftware.length);
  });

  it("provides a GitHub source and published details for every record", () => {
    for (const project of zenodoSoftware) {
      expect(project.repository).toMatch(/^https:\/\/github\.com\/roroleaks\//);
      expect(project.details.trim().length).toBeGreaterThan(0);
    }
  });
});