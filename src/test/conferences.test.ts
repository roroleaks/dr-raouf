import { describe, expect, it } from "vitest";
import { conferences, otherEvents } from "@/lib/conferences";

describe("Conferences page", () => {
  it("links every conference to its own post, except the one without a post", () => {
    const urls = conferences.flatMap(({ url }) => url ?? []);

    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.every((url) => url.startsWith("https://www.facebook.com/photo/?fbid="))).toBe(true);
    expect(conferences.filter(({ url }) => !url).map(({ name }) => name)).toEqual([
      "GANNA-DIRMAS Conference: The Living Guidelines",
    ]);
  });

  it("lists each event once", () => {
    const names = [...conferences, ...otherEvents].map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });
});
