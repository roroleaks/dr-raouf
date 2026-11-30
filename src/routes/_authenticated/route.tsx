import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isPublicationEditor } from "@/lib/publication-access";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      throw redirect({ to: "/auth" });
    }

    if (!isPublicationEditor(data.user.email)) {
      throw redirect({ to: "/auth", search: { notice: "restricted" } });
    }

    return { user: data.user };
  },
  component: () => <Outlet />,
});