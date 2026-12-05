CREATE TABLE "cv_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "template" varchar(32) DEFAULT 'clean' NOT NULL,
  "content" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cv_documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY cv_documents_owner_policy ON cv_documents
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
ALTER TABLE "cv_documents"
  ADD CONSTRAINT "cv_documents_user_id_auth_users_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade;
--> statement-breakpoint
CREATE INDEX "cv_documents_user_id_idx" ON "cv_documents" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "cv_documents_updated_at_idx" ON "cv_documents" USING btree ("updated_at");
