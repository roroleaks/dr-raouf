import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — Scientific Publications" },
      { name: "description", content: "Scientific publications by Dr. Raouf Roshdy, Obstetrician-Gynecologist and medical AI researcher." },
      { property: "og:title", content: "Raouf Roshdy, MD — Scientific Publications" },
      { property: "og:description", content: "Scientific publications by Dr. Raouf Roshdy, Obstetrician-Gynecologist and medical AI researcher." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [publications, setPublications] = useState<
    Pick<Tables<"publications">, "id" | "title" | "type" | "publication_year" | "venue" | "doi" | "url" | "description">[]
  >([]);

  useEffect(() => {
    let active = true;

    void supabase
      .from("publications")
      .select("id, title, type, publication_year, venue, doi, url, description")
      .eq("is_published", true)
      .order("publication_year", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Could not load additional publications.", error);
          return;
        }
        setPublications(data ?? []);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!frameReady) return;
    frameRef.current?.contentWindow?.postMessage(
      { type: "publications:sync", publications },
      window.location.origin,
    );
  }, [frameReady, publications]);

  return (
    <iframe
      ref={frameRef}
      onLoad={() => setFrameReady(true)}
      src="/publications.html"
      title="Raouf Roshdy, MD — Scientific Publications"
      className="fixed inset-0 h-screen w-screen border-0"
    />
  );
}
