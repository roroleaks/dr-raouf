import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isPublicationEditor } from "@/lib/publication-access";

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — Sign-In Return" },
      { name: "description", content: "Completing sign-in for the private publications editor." },
      { property: "og:title", content: "Raouf Roshdy, MD — Sign-In Return" },
      { property: "og:description", content: "Completing sign-in for the private publications editor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Checking your sign-in…");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user) {
        setMessage("Sign-in could not be confirmed. Please try again.");
        return;
      }
      if (!isPublicationEditor(data.user.email)) {
        void navigate({ to: "/auth", search: { notice: "restricted" }, replace: true });
        return;
      }
      void navigate({ to: "/editor", replace: true });
    }).catch(() => {
      if (active) setMessage("Sign-in could not be confirmed. Please try again.");
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-5 text-center text-foreground">
      <p role="status" className="text-muted-foreground">{message}</p>
      {message !== "Checking your sign-in…" && (
        <Button asChild variant="outline"><Link to="/auth">Return to sign in</Link></Button>
      )}
    </main>
  );
}