CREATE TABLE public.publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  type text NOT NULL,
  publication_year integer NOT NULL,
  venue text NOT NULL DEFAULT '',
  doi text,
  url text,
  description text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.publications TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.publications TO authenticated;
GRANT ALL ON public.publications TO service_role;

ALTER TABLE public.publications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read published publications and the editor can read all"
ON public.publications
FOR SELECT
TO anon, authenticated
USING (
  is_published
  OR (select auth.jwt() ->> 'email') = 'raouf66@gmail.com'
);

CREATE POLICY "Only the publications editor can add publications"
ON public.publications
FOR INSERT
TO authenticated
WITH CHECK ((select auth.jwt() ->> 'email') = 'raouf66@gmail.com');

CREATE POLICY "Only the publications editor can update publications"
ON public.publications
FOR UPDATE
TO authenticated
USING ((select auth.jwt() ->> 'email') = 'raouf66@gmail.com')
WITH CHECK ((select auth.jwt() ->> 'email') = 'raouf66@gmail.com');

CREATE POLICY "Only the publications editor can remove publications"
ON public.publications
FOR DELETE
TO authenticated
USING ((select auth.jwt() ->> 'email') = 'raouf66@gmail.com');