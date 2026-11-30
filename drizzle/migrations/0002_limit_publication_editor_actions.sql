ALTER POLICY "Anyone can read published publications and the editor can read all"
ON public.publications
USING (
  is_published
  OR lower((select auth.jwt()) ->> 'email') = 'raouf66@gmail.com'
);

ALTER POLICY "Only the publications editor can add publications"
ON public.publications
WITH CHECK (lower((select auth.jwt()) ->> 'email') = 'raouf66@gmail.com');

ALTER POLICY "Only the publications editor can update publications"
ON public.publications
USING (lower((select auth.jwt()) ->> 'email') = 'raouf66@gmail.com')
WITH CHECK (lower((select auth.jwt()) ->> 'email') = 'raouf66@gmail.com');

DROP POLICY "Only the publications editor can remove publications" ON public.publications;
REVOKE DELETE ON public.publications FROM authenticated;