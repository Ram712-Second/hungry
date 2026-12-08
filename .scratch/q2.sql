select jsonb_pretty(jsonb_build_object(
  'businesses', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'slug',slug,'status',status,'plan_id',plan_id,'logo',logo_url,'flags',feature_flags)) from businesses),
  'settings', (select jsonb_agg(to_jsonb(s) - 'updated_at') from business_settings s),
  'outlets', (select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'is_open',is_open)) from outlets),
  'profiles', (select jsonb_agg(jsonb_build_object('id',id,'role',role,'email',email,'business_id',business_id,'active',is_active)) from profiles),
  'token_counters', (select jsonb_agg(to_jsonb(t)) from token_counters t),
  'availability', (select jsonb_agg(jsonb_build_object('item',item_id,'date',date,'avail',is_available,'sold_out',is_sold_out)) from daily_availability),
  'cron', (select jsonb_agg(jsonb_build_object('jobname',jobname,'schedule',schedule,'active',active)) from cron.job),
  'plans', (select jsonb_agg(jsonb_build_object('name',name,'price',price_paise_monthly,'max_outlets',max_outlets,'features',features,'active',is_active)) from plans)
)) as snapshot
