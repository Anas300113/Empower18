CREATE TABLE public.ucas_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slot integer NOT NULL CHECK (slot BETWEEN 1 AND 3),
  title varchar(80) NOT NULL CHECK (btrim(title) <> ''),
  motivation text NOT NULL DEFAULT '' CHECK (char_length(motivation) <= 12000),
  studies text NOT NULL DEFAULT '' CHECK (char_length(studies) <= 12000),
  experience text NOT NULL DEFAULT '' CHECK (char_length(experience) <= 12000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ucas_owner_slot UNIQUE (user_id, slot)
);
--> statement-breakpoint
ALTER TABLE public.ucas_drafts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.ucas_drafts FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ucas_drafts TO authenticated;
--> statement-breakpoint
CREATE POLICY ucas_drafts_owner ON public.ucas_drafts FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
