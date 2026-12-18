BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;

-- Keep the output to one JSON value. Include tables without policies.
SELECT jsonb_build_object(
  'version', 1,
  'schema', 'public',
  'tables', jsonb_agg(jsonb_build_object(
    'name', c.relname,
    'enabled', c.relrowsecurity,
    'forced', c.relforcerowsecurity,
    'policies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', p.policyname,
        'command', p.cmd,
        'mode', p.permissive,
        'roles', ARRAY(SELECT r FROM unnest(p.roles) AS r ORDER BY r COLLATE "C"),
        'using', encode(sha256(convert_to(p.qual, 'UTF8')), 'hex'),
        'withCheck', encode(sha256(convert_to(p.with_check, 'UTF8')), 'hex')
      ) ORDER BY p.policyname COLLATE "C")
      FROM pg_policies AS p
      WHERE p.schemaname = n.nspname AND p.tablename = c.relname
    ), '[]'::jsonb)
  ) ORDER BY c.relname COLLATE "C")
) AS snapshot
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p');

COMMIT;
