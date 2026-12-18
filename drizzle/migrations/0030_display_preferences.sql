CREATE TABLE public.display_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  calm_mode boolean NOT NULL DEFAULT false,
  large_text boolean NOT NULL DEFAULT false
);
--> statement-breakpoint
ALTER TABLE public.display_preferences ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY display_preferences_owner ON public.display_preferences
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
