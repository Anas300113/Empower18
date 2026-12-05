CREATE TYPE curated_resource_kind AS ENUM ('career', 'learning', 'support');
CREATE TYPE mentoring_request_status AS ENUM ('pending', 'approved', 'declined', 'withdrawn');

CREATE TABLE curated_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind curated_resource_kind NOT NULL,
  title VARCHAR(255) NOT NULL,
  summary TEXT NOT NULL,
  organisation VARCHAR(255),
  official_url VARCHAR(1024) NOT NULL,
  source_url VARCHAR(1024) NOT NULL,
  eligibility TEXT,
  location VARCHAR(255),
  route VARCHAR(64),
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_at TIMESTAMPTZ,
  review_due_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX curated_resources_kind_idx ON curated_resources(kind);
CREATE INDEX curated_resources_published_idx ON curated_resources(is_published);
CREATE INDEX curated_resources_review_due_idx ON curated_resources(review_due_at);
ALTER TABLE curated_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY curated_resources_published_read ON curated_resources FOR SELECT USING (is_published = TRUE);
CREATE POLICY curated_resources_admin_write ON curated_resources FOR ALL
  USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

CREATE TABLE pathway_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  route VARCHAR(64),
  goal TEXT,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX pathway_plans_user_id_idx ON pathway_plans(user_id);
CREATE INDEX pathway_plans_updated_at_idx ON pathway_plans(updated_at);
ALTER TABLE pathway_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY pathway_plans_owner_policy ON pathway_plans
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE mentoring_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_type VARCHAR(64) NOT NULL,
  message TEXT NOT NULL,
  status mentoring_request_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX mentoring_requests_user_id_idx ON mentoring_requests(user_id);
CREATE INDEX mentoring_requests_status_idx ON mentoring_requests(status);
ALTER TABLE mentoring_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY mentoring_requests_owner_policy ON mentoring_requests
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY mentoring_requests_admin_policy ON mentoring_requests FOR ALL
  USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));
