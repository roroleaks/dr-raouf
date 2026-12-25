import type { Tables } from "@/integrations/supabase/types";

export type PublicPlacement = {
  number: string;
  section: "publications" | "apps";
  /** True when the entry updated a work that was already built into the page. */
  replacesBuiltIn: boolean;
};

/** Loads the real public page out of sight and reports where an entry appears on it. */
export function findOnPublicPage(
  publications: Tables<"publications">[],
  id: string,
): Promise<PublicPlacement | null> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = "Public page check";

    const finish = (placement: PublicPlacement | null) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      frame.remove();
      resolve(placement);
    };
    const onMessage = (event: MessageEvent) => {
      const page = frame.contentWindow;
      if (event.origin !== window.location.origin || !page || event.source !== page) return;
      if (event.data?.type === "publications:ready") {
        page.postMessage(
          { type: "publications:sync", publications: publications.filter((p) => p.is_published) },
          window.location.origin,
        );
      }
      if (event.data?.type === "publications:shown") {
        const entry = page.document.querySelector<HTMLElement>(
          `[data-publication-id="${CSS.escape(id)}"]`,
        );
        finish(
          entry && {
            number: entry.querySelector(".pub-num")?.textContent ?? "",
            section: entry.dataset["type"] === "software" ? "apps" : "publications",
            replacesBuiltIn: entry.dataset["replacesBuiltIn"] === "true",
          },
        );
      }
    };
    const timer = window.setTimeout(() => finish(null), 10000);
    window.addEventListener("message", onMessage);
    frame.src = "/publications.html";
    document.body.append(frame);
  });
}

export function savedMessage(placement: PublicPlacement | null, wasEditing: boolean): string {
  if (!placement) {
    return "Saved, but it could not be confirmed on the public page. Open the public page to check.";
  }
  const place = `number ${placement.number} under ${placement.section === "apps" ? "Apps & Software" : "Publications"}`;
  if (wasEditing) return `Publication updated. It is ${place} on the public page.`;
  return placement.replacesBuiltIn
    ? `This work was already on the public page, so its details were updated. It is ${place}.`
    : `Publication added. It is ${place} on the public page.`;
}
