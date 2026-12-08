select jsonb_pretty(jsonb_build_object(
  'menu_items', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'cat',category_id,'price',price_paise,'loyal',counts_for_loyalty,'reward_eligible',reward_eligible,'active',is_active,'img',left(coalesce(image_url,''),40),'sort',sort_order)) from menu_items),
  'categories', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'sort',sort_order)) from categories)
)) as x
