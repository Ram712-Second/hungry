-- 003_menu_tables — outlets, categories, menu items, daily availability
-- Source: backend spec §12.3

create table outlets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  address text,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  unique (business_id, name)
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  price_paise integer not null check (price_paise >= 0),
  image_url text,
  is_veg boolean not null default false,
  counts_for_loyalty boolean not null default false,  -- earns a stamp (shawarmas)
  reward_eligible boolean not null default false,     -- can be the free item when scope is selected_items
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_items_updated before update on menu_items
  for each row execute function set_updated_at();

create table daily_availability (
  outlet_id uuid not null references outlets(id) on delete cascade,
  item_id uuid not null references menu_items(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  date date not null,
  is_available boolean not null default true,
  is_sold_out boolean not null default false,
  primary key (outlet_id, item_id, date)
);
