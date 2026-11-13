import { createFileRoute } from "@tanstack/react-router";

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
  return (
    <iframe
      src="/publications.html"
      title="Raouf Roshdy, MD — Scientific Publications"
      className="fixed inset-0 h-screen w-screen border-0"
    />
  );
}
