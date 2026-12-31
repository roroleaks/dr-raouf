import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { conferences, otherEvents, type ConferenceEvent } from "@/lib/conferences";

const description =
  "Conferences, workshops, webinars and lectures attended by Dr. Raouf Roshdy in 2026, with talk titles and roles.";

export const Route = createFileRoute("/conferences")({
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — Conferences and Workshops 2026" },
      { name: "description", content: description },
      { property: "og:title", content: "Raouf Roshdy, MD — Conferences and Workshops 2026" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Conferences,
});

const views = [
  { id: "all", label: "All" },
  { id: "conferences", label: "Conferences" },
  { id: "other", label: "Other events" },
] as const;

type NumberedEvent = ConferenceEvent & { number: number };

function matching(events: ConferenceEvent[], query: string): NumberedEvent[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return events
    .map((event, index) => ({ ...event, number: index + 1 }))
    .filter((event) => {
      const text = [event.name, event.date, event.place, event.title, event.role, event.notes]
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
}

function EventList({ events }: { events: NumberedEvent[] }) {
  return (
    <ol className="conf-list">
      {events.map((event) => (
        <li key={event.number} className="conf-entry">
          <div className="conf-num">{event.number}</div>
          <div className="conf-body">
            <div className="conf-meta">
              <span className="conf-date">{event.date}</span>
              {event.role && <span className="conf-role">{event.role}</span>}
            </div>
            <h3>
              {event.url ? (
                <a href={event.url} target="_blank" rel="noopener noreferrer">
                  {event.name} ↗
                </a>
              ) : (
                event.name
              )}
            </h3>
            <p className="conf-place">{event.place}</p>
            <p className="conf-talk">
              <b>Talk or session:</b> {event.title}
            </p>
            {event.notes && (
              <p className="conf-talk">
                <b>Notes:</b> {event.notes}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Conferences() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<(typeof views)[number]["id"]>("all");

  const shownConferences = view === "other" ? [] : matching(conferences, query);
  const shownOther = view === "conferences" ? [] : matching(otherEvents, query);
  const shown = shownConferences.length + shownOther.length;

  return (
    <div className="conf-page">
      <header className="conf-hero">
        <div className="conf-hero-inner">
          <img
            src="/__l5e/assets-v1/beb362df-b11c-4922-a8c6-d6418a1e3f06/raouf-roshdy-portrait.jpg"
            alt="Dr. Raouf Roshdy"
            width={120}
            height={120}
          />
          <div className="conf-hero-text">
            <h1>Conferences and Workshops attended in 2026</h1>
            <p>Dr Raouf Roshdy, 1 January to 26 December 2026</p>
            <nav aria-label="Site pages">
              <a href="/">← Scientific Publications</a>
              <a href="/ai-projects">AI Medical Projects</a>
            </nav>
          </div>
        </div>
      </header>

      <section className="conf-stats" aria-label="Totals">
        <div>
          <strong>{conferences.length}</strong>
          <span>Conferences</span>
        </div>
        <div>
          <strong>{otherEvents.length}</strong>
          <span>Other events</span>
        </div>
      </section>

      <main className="conf-main">
        <p className="conf-about">
          Compiled from posts on{" "}
          <a
            href="https://www.facebook.com/raouf.roshdy.2025"
            target="_blank"
            rel="noopener noreferrer"
          >
            facebook.com/raouf.roshdy.2025
          </a>
          . Event names link to the post where one is available. An asterisk (*) means the date is
          that of the post, because the event date was not stated.
        </p>

        <div className="conf-controls">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by event, place, talk or role…"
            aria-label="Search events"
          />
          <div className="conf-chips">
            {views.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
          </div>
          <p role="status">
            Showing <b>{shown}</b> of {conferences.length + otherEvents.length} events
          </p>
        </div>

        {shownConferences.length > 0 && (
          <section aria-labelledby="conferences-title">
            <h2 id="conferences-title">Conferences</h2>
            <EventList events={shownConferences} />
          </section>
        )}

        {shownOther.length > 0 && (
          <section aria-labelledby="other-title">
            <h2 id="other-title">Other events in 2026</h2>
            <p className="conf-intro">
              Webinars, stand-alone workshops, lectures and company training days.
            </p>
            <EventList events={shownOther} />
          </section>
        )}

        {shown === 0 && <p className="conf-none">No events match your search.</p>}
      </main>

      <footer className="conf-footer">
        Raouf Roshdy, MD · <a href="/">Back to Scientific Publications</a>
      </footer>
    </div>
  );
}
