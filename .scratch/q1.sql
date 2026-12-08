select string_agg(table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I', table_name), false, true, '')))[1]::text, ', ' order by table_name) as counts
from information_schema.tables where table_schema='public' and table_type='BASE TABLE'
