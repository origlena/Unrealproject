-- Idempotent read-only RPC for CraftoLearn Admin AI Copilot V3 schema introspection.
-- Restricted strictly to service_role (never executable by anon or authenticated clients).

CREATE OR REPLACE FUNCTION public.admin_inspect_public_schema()
RETURNS TABLE (
  table_name text,
  columns jsonb,
  row_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, information_schema
AS $$
BEGIN
  RETURN QUERY
  SELECT
    t.table_name::text,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', c.column_name::text,
            'type', c.data_type::text,
            'nullable', (c.is_nullable = 'YES')
          )
          ORDER BY c.ordinal_position
        )
        FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name = t.table_name
      ),
      '[]'::jsonb
    ) AS columns,
    GREATEST(COALESCE(cls.reltuples::bigint, 0), 0) AS row_count
  FROM information_schema.tables t
  LEFT JOIN pg_catalog.pg_class cls
    ON cls.relname = t.table_name
   AND cls.relnamespace = 'public'::regnamespace
  WHERE t.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
  ORDER BY t.table_name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_inspect_public_schema() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_inspect_public_schema() FROM anon;
REVOKE ALL ON FUNCTION public.admin_inspect_public_schema() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.admin_inspect_public_schema() TO service_role;
