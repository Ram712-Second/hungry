-- 010_seed — example starter data (one business, one outlet, menu)
-- Source: backend spec §19. Prices/plans are examples — change to real values.

insert into plans (name, price_paise_monthly, max_outlets) values
  ('Free', 0, 1), ('Basic', 49900, 2), ('Pro', 99900, 5);

insert into businesses (id, name, slug, status, plan_id, owner_email)
select '11111111-1111-1111-1111-111111111111', 'Roll & Load', 'roll-and-load', 'active', id, 'owner@rollandload.test'
  from plans where name = 'Free';

insert into business_settings (business_id) values ('11111111-1111-1111-1111-111111111111');

insert into outlets (id, business_id, name, slug, address) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Truck 1', 'truck1', 'Your truck location');

insert into categories (business_id, name, sort_order) values
  ('11111111-1111-1111-1111-111111111111', 'Shawarma', 1),
  ('11111111-1111-1111-1111-111111111111', 'Loaded fries', 2),
  ('11111111-1111-1111-1111-111111111111', 'Drinks', 3);

insert into menu_items (business_id, category_id, name, price_paise, is_veg, counts_for_loyalty, reward_eligible)
select '11111111-1111-1111-1111-111111111111', c.id, v.name, v.price, v.veg, v.loyal, v.loyal
  from (values
    ('Chicken Shawarma', 'Shawarma', 12000, false, true),
    ('Paneer Shawarma', 'Shawarma', 11000, true, true),
    ('Loaded Fries', 'Loaded fries', 13000, true, false),
    ('Peri Peri Fries', 'Loaded fries', 10000, true, false),
    ('Cold Drink', 'Drinks', 4000, true, false)
  ) as v(name, cat, price, veg, loyal)
  join categories c on c.name = v.cat and c.business_id = '11111111-1111-1111-1111-111111111111';

insert into daily_availability (outlet_id, item_id, business_id, date)
select '22222222-2222-2222-2222-222222222222', id, business_id, (now() at time zone 'Asia/Kolkata')::date
  from menu_items;
