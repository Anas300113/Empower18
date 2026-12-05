-- Students may create and read their own requests, but cannot update or delete
-- requests. Approval, decline and review metadata are administrator-only.

DROP POLICY IF EXISTS mentoring_requests_owner_policy ON public.mentoring_requests;
DROP POLICY IF EXISTS mentoring_requests_admin_policy ON public.mentoring_requests;

CREATE POLICY mentoring_requests_owner_select_policy
  ON public.mentoring_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY mentoring_requests_owner_insert_policy
  ON public.mentoring_requests FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'::public.mentoring_request_status
    AND reviewed_by IS NULL
    AND review_reason IS NULL
    AND reviewed_at IS NULL
  );

CREATE POLICY mentoring_requests_admin_policy
  ON public.mentoring_requests FOR ALL TO authenticated
  USING (public.has_current_user_role('admin'::public.user_role))
  WITH CHECK (public.has_current_user_role('admin'::public.user_role));
