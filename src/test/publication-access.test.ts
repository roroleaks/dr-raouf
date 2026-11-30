import { describe, expect, it } from "vitest";
import { isPublicationEditor } from "@/lib/publication-access";

describe("publication editor access", () => {
  it("allows only the designated editor email", () => {
    expect(isPublicationEditor("raouf66@gmail.com")).toBe(true);
    expect(isPublicationEditor("another@example.com")).toBe(false);
  });
});