import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LogOut } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { isPublicationEditor } from "@/lib/publication-access";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => {
    const notice = typeof search["notice"] === "string" ? search["notice"] : undefined;
    return notice ? { notice } : {};
  },
  head: () => ({
    meta: [
      { title: "Raouf Roshdy, MD — Editor Sign In" },
      { name: "description", content: "Sign in to the private publications editor for Raouf Roshdy, MD." },
      { property: "og:title", content: "Raouf Roshdy, MD — Editor Sign In" },
      { property: "og:description", content: "Private sign-in for managing scientific publications." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type SignInProvider = "google" | "lovable";

function AuthPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notice } = Route.useSearch();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [pendingProvider, setPendingProvider] = useState<SignInProvider | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (isPublicationEditor(currentUser?.email)) {
        void navigate({ to: "/editor", replace: true });
      }
    });

    void supabase.auth.getUser().then(({ data: result, error }) => {
      if (!active) return;
      const currentUser = error ? null : result.user;
      setUser(currentUser);
      setChecking(false);
      if (isPublicationEditor(currentUser?.email)) {
        void navigate({ to: "/editor", replace: true });
      }
    }).catch(() => {
      if (active) setChecking(false);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  async function signIn(provider: SignInProvider) {
    setPendingProvider(provider);
    setMessage(null);
    try {
      const redirectUri = `${window.location.origin}/auth/callback`;
      const options = provider === "google"
        ? { redirect_uri: redirectUri, extraParams: { prompt: "select_account" } }
        : { redirect_uri: redirectUri };
      const result = await lovable.auth.signInWithOAuth(provider, options);

      if (result.error) {
        setMessage("Sign-in could not be completed. Please try again.");
        setPendingProvider(null);
        return;
      }
      if (result.redirected) return;

      const { data: current, error } = await supabase.auth.getUser();
      if (error || !current.user) {
        setMessage("Your sign-in did not finish. Please try again.");
        setPendingProvider(null);
        return;
      }
      if (!isPublicationEditor(current.user.email)) {
        setUser(current.user);
        setMessage("This account cannot edit publications. Choose the authorized account or sign out.");
        setPendingProvider(null);
        return;
      }
      await navigate({ to: "/editor", replace: true });
    } catch {
      setMessage("Sign-in could not be completed. Please try again.");
      setPendingProvider(null);
    }
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setUser(null);
    setMessage(null);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-primary px-5 py-5 text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <p className="font-semibold">Raouf Roshdy, MD</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/"><ArrowLeft aria-hidden="true" /> Publications</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto flex min-h-[calc(100vh-74px)] max-w-xl flex-col justify-center px-5 py-12">
        <p className="mb-3 text-sm font-semibold text-muted-foreground">PRIVATE ACCESS</p>
        <h1 className="text-3xl font-semibold">Publication editor</h1>
        <p className="mt-3 max-w-lg leading-relaxed text-muted-foreground">
          Sign in with the authorized account to manage the publications shown on the front page.
        </p>

        {notice === "restricted" && (
          <p role="alert" className="mt-6 border-l-2 border-destructive pl-4 text-sm text-destructive">
            This account does not have permission to edit publications.
          </p>
        )}
        {message && <p role="alert" className="mt-6 text-sm text-destructive">{message}</p>}

        {checking ? (
          <p className="mt-8 text-sm text-muted-foreground" role="status">Checking sign-in…</p>
        ) : (
          <div className="mt-8 grid max-w-sm gap-3">
            <Button
              type="button"
              variant="outline"
              className="google-signin-button h-10 w-full gap-2.5 px-3"
              disabled={pendingProvider !== null}
              onClick={() => void signIn("google")}
            >
              <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              <span>{pendingProvider === "google" ? "Connecting…" : "Sign in with Google"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full"
              disabled={pendingProvider !== null}
              onClick={() => void signIn("lovable")}
            >
              {pendingProvider === "lovable" ? "Connecting…" : "Sign in with Lovable"}
            </Button>
            {user && !isPublicationEditor(user.email) && (
              <Button type="button" variant="ghost" onClick={() => void signOut()}>
                <LogOut aria-hidden="true" /> Sign out of this account
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}