CREATE TABLE public.tracker_item_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.student_applications(id) ON DELETE CASCADE,
  kind varchar(12) NOT NULL CHECK (kind IN ('deadline', 'interview', 'follow-up', 'custom')),
  label varchar(80),
  day date NOT NULL CHECK (day BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
  clock varchar(5) CHECK (clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (CASE WHEN kind = 'custom' THEN label IS NOT NULL AND btrim(label) <> ''
              ELSE label IS NULL END),
  CHECK (clock IS NULL OR ((day + clock::time) AT TIME ZONE 'Europe/London')
         AT TIME ZONE 'Europe/London' = day + clock::time)
);
--> statement-breakpoint
CREATE INDEX tracker_dates_application_day_idx ON public.tracker_item_dates (application_id, day);
--> statement-breakpoint
ALTER TABLE public.tracker_item_dates ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.tracker_item_dates FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tracker_item_dates TO authenticated;
--> statement-breakpoint
CREATE POLICY tracker_dates_owner ON public.tracker_item_dates FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.student_applications a
                 WHERE a.id = application_id AND a.user_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.student_applications a
                      WHERE a.id = application_id AND a.user_id = (SELECT auth.uid())));
