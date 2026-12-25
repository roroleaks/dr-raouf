import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPublicationEditor } from "./publication-access";
import { readPaper, type IngestResult } from "./publication-lookup";

const Input = z.object({ url: z.string().trim().min(8).max(1000) });

/** Reads a paper's details from its link: the DOI registry first, then the page's citation tags. */
export const ingestPublicationUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }): Promise<IngestResult> => {
    const email = typeof context.claims.email === "string" ? context.claims.email : null;
    if (!isPublicationEditor(email))
      return { error: "Only the editor account can add publications." };

    return readPaper(data.url);
  });
