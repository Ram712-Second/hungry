select p.proname::text || '(' || pg_get_function_identity_arguments(p.oid) || ')' as fn,
       coalesce(array_to_string((select array_agg(g.grantee::text order by g.grantee::text) from aclexplode(p.proacl) g where g.privilege_type='EXECUTE' and g.grantee::text <> '='), ','), '(default PUBLIC)') as execute_granted_to,
       p.prosecdef as secdef
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
order by p.prosecdef, p.proname
