-- KIT inventory categories migration
-- Adds household-scoped custom categories and links inventory items by category_id.
-- Apply in Supabase SQL editor (or your migration runner) before deploying app changes.

create extension if not exists pgcrypto;

create table if not exists public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name varchar(40) not null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  constraint inventory_categories_name_not_blank check (char_length(btrim(name)) > 0)
);

create unique index if not exists inventory_categories_household_name_ci_uniq
  on public.inventory_categories (household_id, lower(name));

alter table public.inventory_items
  add column if not exists category_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'inventory_items_category_id_fkey'
  ) then
    alter table public.inventory_items
      add constraint inventory_items_category_id_fkey
      foreign key (category_id)
      references public.inventory_categories (id)
      on delete set null;
  end if;
end
$$;

create index if not exists inventory_items_household_category_idx
  on public.inventory_items (household_id, category_id);

-- Seed default categories for every existing household.
insert into public.inventory_categories (household_id, name)
select h.id, d.name
from public.households h
cross join (
  values
    ('Produce'),
    ('Protein'),
    ('Dairy'),
    ('Pantry'),
    ('Snacks'),
    ('Beverages'),
    ('Other')
) as d(name)
on conflict do nothing;

-- Create category records from existing legacy inventory_items.category values.
insert into public.inventory_categories (household_id, name)
select distinct
  i.household_id,
  btrim(i.category) as name
from public.inventory_items i
where i.household_id is not null
  and coalesce(lower(btrim(i.category)), '') not in ('', 'uncategorized')
on conflict do nothing;

-- Link existing items to their category_id where possible.
update public.inventory_items i
set category_id = c.id
from public.inventory_categories c
where i.category_id is null
  and i.household_id = c.household_id
  and lower(btrim(i.category)) = lower(c.name)
  and coalesce(lower(btrim(i.category)), '') not in ('', 'uncategorized');

-- Keep legacy text column compatible for older clients.
update public.inventory_items i
set category = c.name
from public.inventory_categories c
where i.category_id = c.id;

update public.inventory_items
set category = 'Uncategorized'
where category_id is null;
