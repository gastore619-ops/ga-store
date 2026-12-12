-- =====================================================================
-- G.A Store — ملف SQL كامل ومحدّث (آمن للتشغيل أكتر من مرة)
-- شغّله في Supabase > SQL Editor
-- ملحوظة: عطّل "Allow new users to sign up" من Authentication > Providers > Email
-- =====================================================================

-- ---------- الجداول ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  price numeric(10,2) not null check (price >= 0),
  description text default '',
  image_url text,
  images text[] not null default '{}',          -- صور متعددة (الأولى هي الرئيسية)
  colors text[] not null default '{}',
  sizes text[] not null default '{S,M,L,XL}',
  category text check (category in ('men','women','kids')),
  season text not null check (season in ('summer','winter')),
  is_best_seller boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.products add column if not exists category text check (category in ('men','women','kids'));
alter table public.products add column if not exists images text[] not null default '{}';
update public.products set images = array[image_url] where image_url is not null and cardinality(images) = 0;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 1 and 60),
  rating int not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  title text check (char_length(title) <= 120),
  link_url text check (char_length(link_url) <= 500),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- (الطلبات بتتبعت مباشرة للواتساب بدون تخزين في قاعدة البيانات)

-- ---------- دالة الأدمن ----------
-- بدّل البريد ده ببريد الأدمن بتاعك (نفس البريد في Authentication > Users)
create or replace function public.is_admin()
returns boolean language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'gannawaleedje@gmail.com'
$$;

-- ---------- RLS ----------
alter table public.products enable row level security;
alter table public.reviews  enable row level security;
alter table public.banners  enable row level security;

-- المنتجات: الكل يقرأ، الأدمن بس يكتب
drop policy if exists "products_read"   on public.products;
drop policy if exists "products_insert" on public.products;
drop policy if exists "products_update" on public.products;
drop policy if exists "products_delete" on public.products;
create policy "products_read"   on public.products for select using (true);
create policy "products_insert" on public.products for insert to authenticated with check (public.is_admin());
create policy "products_update" on public.products for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "products_delete" on public.products for delete to authenticated using (public.is_admin());

-- التقييمات: الكل يقرأ ويضيف، الأدمن بس يحذف
drop policy if exists "reviews_read"   on public.reviews;
drop policy if exists "reviews_insert" on public.reviews;
drop policy if exists "reviews_delete" on public.reviews;
create policy "reviews_read"   on public.reviews for select using (true);
create policy "reviews_insert" on public.reviews for insert with check (rating between 1 and 5);
create policy "reviews_delete" on public.reviews for delete to authenticated using (public.is_admin());

-- البانرات: الكل يقرأ، الأدمن بس يكتب
drop policy if exists "banners_read"   on public.banners;
drop policy if exists "banners_insert" on public.banners;
drop policy if exists "banners_update" on public.banners;
drop policy if exists "banners_delete" on public.banners;
create policy "banners_read"   on public.banners for select using (true);
create policy "banners_insert" on public.banners for insert to authenticated with check (public.is_admin());
create policy "banners_update" on public.banners for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "banners_delete" on public.banners for delete to authenticated using (public.is_admin());

-- ---------- مخزن الصور (منتجات + بانرات) ----------
insert into storage.buckets (id, name, public)
values ('products', 'products', true)
on conflict (id) do nothing;

drop policy if exists "product_images_read"   on storage.objects;
drop policy if exists "product_images_insert" on storage.objects;
drop policy if exists "product_images_update" on storage.objects;
drop policy if exists "product_images_delete" on storage.objects;
create policy "product_images_read"   on storage.objects for select using (bucket_id = 'products');
create policy "product_images_insert" on storage.objects for insert to authenticated with check (bucket_id = 'products' and public.is_admin());
create policy "product_images_update" on storage.objects for update to authenticated using (bucket_id = 'products' and public.is_admin());
create policy "product_images_delete" on storage.objects for delete to authenticated using (bucket_id = 'products' and public.is_admin());

-- =====================================================================
-- أسعار الشحن لكل محافظة
-- =====================================================================
create table if not exists public.shipping_rates (
  governorate text primary key check (char_length(governorate) between 2 and 40),
  price numeric(10,2) not null default 0 check (price >= 0),
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.shipping_rates enable row level security;
drop policy if exists "shipping_read"   on public.shipping_rates;
drop policy if exists "shipping_insert" on public.shipping_rates;
drop policy if exists "shipping_update" on public.shipping_rates;
drop policy if exists "shipping_delete" on public.shipping_rates;
create policy "shipping_read"   on public.shipping_rates for select using (true);
create policy "shipping_insert" on public.shipping_rates for insert to authenticated with check (public.is_admin());
create policy "shipping_update" on public.shipping_rates for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "shipping_delete" on public.shipping_rates for delete to authenticated using (public.is_admin());
insert into public.shipping_rates (governorate, price, sort_order) values
('القاهرة',60,1),('الجيزة',60,2),('الإسكندرية',70,3),('القليوبية',65,4),('الشرقية',75,5),
('الدقهلية',75,6),('البحيرة',75,7),('الغربية',75,8),('المنوفية',75,9),('كفر الشيخ',80,10),
('دمياط',80,11),('بورسعيد',80,12),('الإسماعيلية',75,13),('السويس',75,14),('الفيوم',80,15),
('بني سويف',85,16),('المنيا',90,17),('أسيوط',95,18),('سوهاج',100,19),('قنا',100,20),
('الأقصر',105,21),('أسوان',110,22),('البحر الأحمر',120,23),('الوادي الجديد',130,24),
('مطروح',120,25),('شمال سيناء',130,26),('جنوب سيناء',130,27)
on conflict (governorate) do nothing;

-- =====================================================================
-- المخزون + الطلبات + الخصم/الإرجاع التلقائي
-- =====================================================================
-- ===== المخزون =====
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='products' and column_name='stock') then
    alter table public.products add column stock int not null default 0 check (stock >= 0);
    update public.products set stock = 10;  -- المنتجات الحالية تبدأ بـ 10 قطع (عدّلها من لوحة الأدمن)
  end if;
end $$;

-- ===== الطلبات =====
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity,
  customer_name text not null check (char_length(btrim(customer_name)) between 2 and 100),
  phone text not null check (phone ~ '^01[0-9]{9}$'),
  governorate text not null check (char_length(governorate) between 2 and 40),
  address text not null check (char_length(btrim(address)) between 5 and 500),
  product_id uuid,
  product_name text not null check (char_length(product_name) between 1 and 160),
  size text,
  color text,
  price numeric(10,2) not null check (price >= 0),
  shipping_cost numeric(10,2) not null default 0 check (shipping_cost >= 0),
  total numeric(10,2) not null default 0 check (total >= 0),
  product_url text check (char_length(product_url) <= 500),
  status text not null default 'pending' check (status in ('pending','approved','cancelled')),
  created_at timestamptz not null default now()
);
create unique index if not exists orders_order_no_idx on public.orders (order_no);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
alter table public.orders enable row level security;
drop policy if exists "orders_insert" on public.orders;
drop policy if exists "orders_select" on public.orders;
drop policy if exists "orders_update" on public.orders;
drop policy if exists "orders_delete" on public.orders;
-- الأدمن بس يقرأ. الإضافة والتعديل بيتموا حصرياً من الدوال تحت (عشان الخصم/الإرجاع يفضل مضبوط)
create policy "orders_select" on public.orders for select to authenticated using (public.is_admin());

-- ===== تسجيل الطلب + خصم القطعة (ذرّي) =====
create or replace function public.place_order(
  p_product_id uuid, p_name text, p_phone text, p_gov text, p_address text,
  p_size text default null, p_color text default null, p_url text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare pr public.products%rowtype; ship numeric; o public.orders%rowtype;
begin
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 100
     or coalesce(p_phone,'') !~ '^01[0-9]{9}$'
     or char_length(btrim(coalesce(p_address,''))) not between 5 and 500 then
    raise exception 'invalid_input';
  end if;
  select * into pr from public.products where id = p_product_id for update;
  if not found then raise exception 'product_not_found'; end if;
  if pr.stock <= 0 then raise exception 'out_of_stock'; end if;
  select sr.price into ship from public.shipping_rates sr where sr.governorate = p_gov;
  if ship is null then raise exception 'governorate_not_supported'; end if;
  update public.products set stock = stock - 1 where id = pr.id;
  insert into public.orders (customer_name, phone, governorate, address, product_id, product_name, size, color, price, shipping_cost, total, product_url)
  values (btrim(p_name), p_phone, p_gov, btrim(p_address), pr.id, pr.name, nullif(left(p_size,20),''), nullif(left(p_color,40),''), pr.price, ship, pr.price + ship, left(p_url,500))
  returning * into o;
  return jsonb_build_object('order_no', o.order_no, 'price', o.price, 'shipping_cost', o.shipping_cost, 'total', o.total, 'product_name', o.product_name, 'stock_left', pr.stock - 1);
end $$;
revoke all on function public.place_order(uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.place_order(uuid,text,text,text,text,text,text,text) to anon, authenticated;

-- ===== قبول / رفض الطلب (الرفض بيرجّع القطعة للمخزون مرة واحدة) =====
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','cancelled') then raise exception 'invalid_status'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status); end if;
  if p_status = 'cancelled' and o.product_id is not null then
    update public.products set stock = stock + 1 where id = o.product_id;
  end if;
  update public.orders set status = p_status where id = o.id;
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_order_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_order_status(uuid,text) to authenticated;

-- =====================================================================
-- كمية متعددة في الطلب (الشحن مرة واحدة للأوردر)
-- =====================================================================
-- ===== الكمية في الطلب الواحد (الشحن بيتحسب مرة واحدة للأوردر) =====
alter table public.orders add column if not exists quantity int not null default 1 check (quantity between 1 and 100);

drop function if exists public.place_order(uuid,text,text,text,text,text,text,text);
create or replace function public.place_order(
  p_product_id uuid, p_name text, p_phone text, p_gov text, p_address text,
  p_size text default null, p_color text default null, p_url text default null, p_qty int default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare pr public.products%rowtype; ship numeric; o public.orders%rowtype;
begin
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 100
     or coalesce(p_phone,'') !~ '^01[0-9]{9}$'
     or char_length(btrim(coalesce(p_address,''))) not between 5 and 500
     or coalesce(p_qty,0) < 1 then
    raise exception 'invalid_input';
  end if;
  select * into pr from public.products where id = p_product_id for update;
  if not found then raise exception 'product_not_found'; end if;
  if pr.stock <= 0 then raise exception 'out_of_stock'; end if;
  if p_qty > pr.stock then raise exception 'insufficient_stock:%', pr.stock; end if;
  select sr.price into ship from public.shipping_rates sr where sr.governorate = p_gov;
  if ship is null then raise exception 'governorate_not_supported'; end if;
  update public.products set stock = stock - p_qty where id = pr.id;
  insert into public.orders (customer_name, phone, governorate, address, product_id, product_name, size, color, quantity, price, shipping_cost, total, product_url)
  values (btrim(p_name), p_phone, p_gov, btrim(p_address), pr.id, pr.name, nullif(left(p_size,20),''), nullif(left(p_color,40),''), p_qty, pr.price, ship, pr.price * p_qty + ship, left(p_url,500))
  returning * into o;
  return jsonb_build_object('order_no', o.order_no, 'quantity', o.quantity, 'unit_price', o.price, 'subtotal', o.price * o.quantity,
    'shipping_cost', o.shipping_cost, 'total', o.total, 'product_name', o.product_name, 'stock_left', pr.stock - p_qty);
end $$;
revoke all on function public.place_order(uuid,text,text,text,text,text,text,text,int) from public, anon, authenticated;
grant execute on function public.place_order(uuid,text,text,text,text,text,text,text,int) to anon, authenticated;

create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','cancelled') then raise exception 'invalid_status'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status); end if;
  if p_status = 'cancelled' and o.product_id is not null then
    update public.products set stock = stock + o.quantity where id = o.product_id;   -- رجّع كل القطع المحجوزة
  end if;
  update public.orders set status = p_status where id = o.id;
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_order_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_order_status(uuid,text) to authenticated;

-- =====================================================================
-- عربة التسوق + مخزون لكل مقاس + بنود الطلب
-- =====================================================================
alter table public.products add column if not exists size_stock jsonb not null default '{}'::jsonb;

-- المخزون الكلي = مجموع مخزون المقاسات (بيتحدّث تلقائياً)
create or replace function public.products_sync_stock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(array_length(new.sizes, 1), 0) > 0 then
    new.size_stock := coalesce((
      select jsonb_object_agg(sz, greatest(0, coalesce((new.size_stock ->> sz)::int, 0)))
      from unnest(new.sizes) sz), '{}'::jsonb);
    new.stock := (select coalesce(sum(e.v::int), 0) from jsonb_each_text(new.size_stock) e(k, v));
  end if;
  return new;
end $$;
drop trigger if exists products_sync_stock on public.products;
create trigger products_sync_stock before insert or update on public.products
  for each row execute function public.products_sync_stock();

-- نقل المخزون الحالي لتوزيعه على المقاسات (مرة واحدة، بس للمنتجات اللي لسه ما اتوزعش مخزونها)
update public.products p set size_stock = (
  select coalesce(jsonb_object_agg(s.sz, (p.stock / s.n) + case when s.ord = 1 then p.stock % s.n else 0 end), '{}'::jsonb)
  from (select t.sz, t.ord, count(*) over () as n from unnest(p.sizes) with ordinality as t(sz, ord)) s)
where coalesce(array_length(p.sizes, 1), 0) > 0 and p.size_stock = '{}'::jsonb;

-- ===== بنود الطلب =====
alter table public.orders alter column product_name drop not null;
alter table public.orders alter column price drop not null;
alter table public.orders add column if not exists subtotal numeric(10,2) not null default 0;
update public.orders set subtotal = coalesce(price, 0) * quantity where subtotal = 0 and price is not null;
alter table public.orders drop constraint if exists orders_quantity_check;
alter table public.orders add constraint orders_quantity_check check (quantity >= 1);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid,
  product_name text not null,
  size text,
  color text,
  quantity int not null check (quantity between 1 and 100),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items (order_id);
alter table public.order_items enable row level security;
drop policy if exists "order_items_select" on public.order_items;
create policy "order_items_select" on public.order_items for select to authenticated using (public.is_admin());

insert into public.order_items (order_id, product_id, product_name, size, color, quantity, unit_price)
select o.id, o.product_id, o.product_name, o.size, o.color, o.quantity, o.price
from public.orders o
where o.product_name is not null and o.price is not null
  and not exists (select 1 from public.order_items i where i.order_id = o.id);

-- ===== تسجيل طلب العربة + خصم المخزون لكل مقاس (ذرّي) =====
drop function if exists public.place_order(uuid,text,text,text,text,text,text,text,int);
create or replace function public.place_cart_order(
  p_name text, p_phone text, p_gov text, p_address text, p_items jsonb, p_url text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; l record; pr public.products%rowtype; o public.orders%rowtype;
  ship numeric; sub numeric; cur int; pieces int; items jsonb := '[]'::jsonb;
begin
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 100
     or coalesce(p_phone,'') !~ '^01[0-9]{9}$'
     or char_length(btrim(coalesce(p_address,''))) not between 5 and 500
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_input';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where coalesce((e->>'qty')::int, 0) < 1 or (e->>'qty')::int > 100) then
    raise exception 'invalid_input';
  end if;
  select sr.price into ship from public.shipping_rates sr where sr.governorate = p_gov;
  if ship is null then raise exception 'governorate_not_supported'; end if;

  perform 1 from public.products
   where id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e)
   order by id for update;

  -- فحص وخصم المخزون (مجمّع لكل منتج+مقاس)
  for g in
    select (e->>'product_id')::uuid as pid, coalesce(nullif(btrim(e->>'size'),''),'') as sz, sum((e->>'qty')::int)::int as q
    from jsonb_array_elements(p_items) e group by 1, 2 order by 1, 2
  loop
    select * into pr from public.products where id = g.pid;
    if not found then raise exception 'product_not_found'; end if;
    if coalesce(array_length(pr.sizes,1),0) > 0 then
      if g.sz = '' or not (g.sz = any(pr.sizes)) then raise exception 'invalid_size|%', pr.name; end if;
      cur := coalesce((pr.size_stock ->> g.sz)::int, 0);
    else
      cur := pr.stock;
    end if;
    if cur <= 0 then raise exception 'out_of_stock|%|%', pr.name, g.sz; end if;
    if g.q > cur then raise exception 'insufficient_stock|%|%|%', cur, pr.name, g.sz; end if;
    if coalesce(array_length(pr.sizes,1),0) > 0 then
      update public.products set size_stock = jsonb_set(size_stock, array[g.sz], to_jsonb(cur - g.q)) where id = pr.id;
    else
      update public.products set stock = stock - g.q where id = pr.id;
    end if;
  end loop;

  select coalesce(sum(pr2.price * (e->>'qty')::int), 0), coalesce(sum((e->>'qty')::int), 0)
    into sub, pieces
  from jsonb_array_elements(p_items) e join public.products pr2 on pr2.id = (e->>'product_id')::uuid;

  insert into public.orders (customer_name, phone, governorate, address, quantity, subtotal, shipping_cost, total, product_url)
  values (btrim(p_name), p_phone, p_gov, btrim(p_address), pieces, sub, ship, sub + ship, left(p_url, 500))
  returning * into o;

  for l in
    select (e->>'product_id')::uuid as pid, nullif(left(btrim(e->>'size'),20),'') as sz, nullif(left(btrim(e->>'color'),40),'') as col, (e->>'qty')::int as q
    from jsonb_array_elements(p_items) e
  loop
    select * into pr from public.products where id = l.pid;
    insert into public.order_items (order_id, product_id, product_name, size, color, quantity, unit_price)
    values (o.id, pr.id, pr.name, l.sz, l.col, l.q, pr.price);
    items := items || jsonb_build_object('name', pr.name, 'size', l.sz, 'color', l.col, 'qty', l.q, 'unit_price', pr.price, 'line_total', pr.price * l.q);
  end loop;

  return jsonb_build_object('order_no', o.order_no, 'items', items, 'pieces', pieces, 'subtotal', sub, 'shipping_cost', ship, 'total', sub + ship);
end $$;
revoke all on function public.place_cart_order(text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.place_cart_order(text,text,text,text,jsonb,text) to anon, authenticated;

-- ===== قبول / رفض (الرفض بيرجّع كل بند لمخزون مقاسه) =====
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; it record; pr public.products%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','cancelled') then raise exception 'invalid_status'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status); end if;
  if p_status = 'cancelled' then
    for it in select * from public.order_items where order_id = o.id order by product_id loop
      select * into pr from public.products where id = it.product_id for update;
      if found then
        if coalesce(array_length(pr.sizes,1),0) > 0 and it.size is not null and it.size = any(pr.sizes) then
          update public.products
             set size_stock = jsonb_set(size_stock, array[it.size], to_jsonb(coalesce((size_stock ->> it.size)::int, 0) + it.quantity))
           where id = pr.id;
        else
          update public.products set stock = stock + it.quantity where id = pr.id;
        end if;
      end if;
    end loop;
  end if;
  update public.orders set status = p_status where id = o.id;
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_order_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_order_status(uuid,text) to authenticated;

-- =====================================================================
alter table public.products add column if not exists variant_stock jsonb not null default '{}'::jsonb;

create or replace function public.products_sync_stock()
returns trigger language plpgsql set search_path = '' as $$
declare has_s boolean := coalesce(array_length(new.sizes, 1), 0) > 0;
        has_c boolean := coalesce(array_length(new.colors, 1), 0) > 0;
begin
  if has_c then
    -- مخزون كل تركيبة (مقاس|لون) — المفتاح "مقاس|لون" (المقاس فاضي لو المنتج بدون مقاسات)
    new.variant_stock := coalesce((
      select jsonb_object_agg(s.sz || '|' || c.col, greatest(0, coalesce((new.variant_stock ->> (s.sz || '|' || c.col))::int, 0)))
      from unnest(case when has_s then new.sizes else array[''] end) as s(sz), unnest(new.colors) as c(col)), '{}'::jsonb);
    new.stock := (select coalesce(sum(e.v::int), 0) from jsonb_each_text(new.variant_stock) e(k, v));
    if has_s then
      new.size_stock := coalesce((
        select jsonb_object_agg(sz, (select coalesce(sum((new.variant_stock ->> (sz || '|' || col))::int), 0) from unnest(new.colors) as col))
        from unnest(new.sizes) as sz), '{}'::jsonb);
    end if;
  elsif has_s then
    new.size_stock := coalesce((
      select jsonb_object_agg(sz, greatest(0, coalesce((new.size_stock ->> sz)::int, 0)))
      from unnest(new.sizes) sz), '{}'::jsonb);
    new.stock := (select coalesce(sum(e.v::int), 0) from jsonb_each_text(new.size_stock) e(k, v));
  end if;
  return new;
end $$;

-- توزيع المخزون الحالي على الألوان (مرة واحدة للمنتجات اللي لسه ما اتوزعش)
update public.products p set variant_stock = (
  select coalesce(jsonb_object_agg(s.sz || '|' || c.col,
           (coalesce((p.size_stock ->> s.sz)::int, 0) / c.nc) + case when c.ord = 1 then coalesce((p.size_stock ->> s.sz)::int, 0) % c.nc else 0 end), '{}'::jsonb)
  from unnest(p.sizes) as s(sz),
       (select t.col, t.ord, count(*) over () as nc from unnest(p.colors) with ordinality as t(col, ord)) c)
where coalesce(array_length(p.colors, 1), 0) > 0 and coalesce(array_length(p.sizes, 1), 0) > 0 and p.variant_stock = '{}'::jsonb;

update public.products p set variant_stock = (
  select coalesce(jsonb_object_agg('|' || c.col, (p.stock / c.nc) + case when c.ord = 1 then p.stock % c.nc else 0 end), '{}'::jsonb)
  from (select t.col, t.ord, count(*) over () as nc from unnest(p.colors) with ordinality as t(col, ord)) c)
where coalesce(array_length(p.colors, 1), 0) > 0 and coalesce(array_length(p.sizes, 1), 0) = 0 and p.variant_stock = '{}'::jsonb;

-- ===== إرجاع قطع للمخزون (داخلية) =====
create or replace function public._restore_stock(p_pid uuid, p_size text, p_color text, p_qty int)
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.products%rowtype; k text;
begin
  select * into pr from public.products where id = p_pid for update;
  if not found then return; end if;
  if coalesce(array_length(pr.colors,1),0) > 0 and p_color = any(pr.colors)
     and (coalesce(array_length(pr.sizes,1),0) = 0 or p_size = any(pr.sizes)) then
    k := coalesce(p_size, '') || '|' || p_color;
    update public.products set variant_stock = jsonb_set(variant_stock, array[k], to_jsonb(coalesce((variant_stock ->> k)::int, 0) + p_qty)) where id = pr.id;
  elsif coalesce(array_length(pr.sizes,1),0) > 0 and p_size = any(pr.sizes) and coalesce(array_length(pr.colors,1),0) = 0 then
    update public.products set size_stock = jsonb_set(size_stock, array[p_size], to_jsonb(coalesce((size_stock ->> p_size)::int, 0) + p_qty)) where id = pr.id;
  elsif coalesce(array_length(pr.sizes,1),0) = 0 and coalesce(array_length(pr.colors,1),0) = 0 then
    update public.products set stock = stock + p_qty where id = pr.id;
  end if;
end $$;
revoke all on function public._restore_stock(uuid,text,text,int) from public, anon, authenticated;

-- ===== تسجيل طلب العربة + خصم المخزون لكل (مقاس × لون) =====
create or replace function public.place_cart_order(
  p_name text, p_phone text, p_gov text, p_address text, p_items jsonb, p_url text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; l record; pr public.products%rowtype; o public.orders%rowtype;
  ship numeric; sub numeric; cur int; pieces int; items jsonb := '[]'::jsonb; has_s boolean; has_c boolean; k text;
begin
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 100
     or coalesce(p_phone,'') !~ '^01[0-9]{9}$'
     or char_length(btrim(coalesce(p_address,''))) not between 5 and 500
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_input';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where coalesce((e->>'qty')::int, 0) < 1 or (e->>'qty')::int > 100) then
    raise exception 'invalid_input';
  end if;
  select sr.price into ship from public.shipping_rates sr where sr.governorate = p_gov;
  if ship is null then raise exception 'governorate_not_supported'; end if;

  perform 1 from public.products
   where id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e)
   order by id for update;

  for g in
    select (e->>'product_id')::uuid as pid, coalesce(nullif(btrim(e->>'size'),''),'') as sz, coalesce(nullif(btrim(e->>'color'),''),'') as col,
           sum((e->>'qty')::int)::int as q
    from jsonb_array_elements(p_items) e group by 1, 2, 3 order by 1, 2, 3
  loop
    select * into pr from public.products where id = g.pid;
    if not found then raise exception 'product_not_found'; end if;
    has_s := coalesce(array_length(pr.sizes,1),0) > 0;
    has_c := coalesce(array_length(pr.colors,1),0) > 0;
    if has_s and (g.sz = '' or not (g.sz = any(pr.sizes))) then raise exception 'invalid_size|%', pr.name; end if;
    if has_c and (g.col = '' or not (g.col = any(pr.colors))) then raise exception 'invalid_color|%', pr.name; end if;
    k := g.sz || '|' || g.col;
    if has_c then cur := coalesce((pr.variant_stock ->> k)::int, 0);
    elsif has_s then cur := coalesce((pr.size_stock ->> g.sz)::int, 0);
    else cur := pr.stock; end if;
    if cur <= 0 then raise exception 'out_of_stock|%|%|%', pr.name, g.sz, g.col; end if;
    if g.q > cur then raise exception 'insufficient_stock|%|%|%|%', cur, pr.name, g.sz, g.col; end if;
    if has_c then
      update public.products set variant_stock = jsonb_set(variant_stock, array[k], to_jsonb(cur - g.q)) where id = pr.id;
    elsif has_s then
      update public.products set size_stock = jsonb_set(size_stock, array[g.sz], to_jsonb(cur - g.q)) where id = pr.id;
    else
      update public.products set stock = stock - g.q where id = pr.id;
    end if;
  end loop;

  select coalesce(sum(pr2.price * (e->>'qty')::int), 0), coalesce(sum((e->>'qty')::int), 0)
    into sub, pieces
  from jsonb_array_elements(p_items) e join public.products pr2 on pr2.id = (e->>'product_id')::uuid;

  insert into public.orders (customer_name, phone, governorate, address, quantity, subtotal, shipping_cost, total, product_url)
  values (btrim(p_name), p_phone, p_gov, btrim(p_address), pieces, sub, ship, sub + ship, left(p_url, 500))
  returning * into o;

  for l in
    select (e->>'product_id')::uuid as pid, nullif(left(btrim(e->>'size'),20),'') as sz, nullif(left(btrim(e->>'color'),40),'') as col, (e->>'qty')::int as q
    from jsonb_array_elements(p_items) e
  loop
    select * into pr from public.products where id = l.pid;
    insert into public.order_items (order_id, product_id, product_name, size, color, quantity, unit_price)
    values (o.id, pr.id, pr.name, l.sz, l.col, l.q, pr.price);
    items := items || jsonb_build_object('name', pr.name, 'size', l.sz, 'color', l.col, 'qty', l.q, 'unit_price', pr.price, 'line_total', pr.price * l.q);
  end loop;

  return jsonb_build_object('order_no', o.order_no, 'items', items, 'pieces', pieces, 'subtotal', sub, 'shipping_cost', ship, 'total', sub + ship);
end $$;
revoke all on function public.place_cart_order(text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.place_cart_order(text,text,text,text,jsonb,text) to anon, authenticated;

-- ===== قبول / رفض =====
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; it record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','cancelled') then raise exception 'invalid_status'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status); end if;
  if p_status = 'cancelled' then
    for it in select * from public.order_items where order_id = o.id order by product_id loop
      perform public._restore_stock(it.product_id, it.size, it.color, it.quantity);
    end loop;
  end if;
  update public.orders set status = p_status where id = o.id;
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_order_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_order_status(uuid,text) to authenticated;

-- ===== مسح سجل الطلبات بالكامل والبدء من جديد =====
create or replace function public.clear_orders(p_restore_pending boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int; o record; it record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_restore_pending then
    for o in select id from public.orders where status = 'pending' loop
      for it in select * from public.order_items where order_id = o.id order by product_id loop
        perform public._restore_stock(it.product_id, it.size, it.color, it.quantity);
      end loop;
    end loop;
  end if;
  select count(*) into n from public.orders;
  delete from public.orders where true;   -- بنود الطلبات بتتمسح تلقائياً (cascade)
  execute 'alter table public.orders alter column order_no restart with 1';
  return jsonb_build_object('deleted', n);
end $$;
revoke all on function public.clear_orders(boolean) from public, anon, authenticated;
grant execute on function public.clear_orders(boolean) to authenticated;

-- =====================================================================
alter table public.orders add column if not exists hold_expires_at timestamptz;
alter table public.orders add column if not exists cancel_reason text;
alter table public.orders drop constraint if exists orders_cancel_reason_check;
alter table public.orders add constraint orders_cancel_reason_check check (cancel_reason in ('admin','expired'));
-- الطلبات المعلّقة الحالية تاخد مهلة 24 ساعة من دلوقتي (عشان ما تتلغيش فجأة)
update public.orders set hold_expires_at = now() + interval '24 hours' where status = 'pending' and hold_expires_at is null;

create table if not exists public.order_attempts (
  id bigint generated always as identity primary key,
  phone text not null,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists order_attempts_phone_idx on public.order_attempts (phone, created_at desc);
create index if not exists order_attempts_ip_idx on public.order_attempts (ip, created_at desc);
alter table public.order_attempts enable row level security;   -- بدون سياسات: الكتابة من الدوال فقط

-- ===== انتهاء حجز الطلبات المعلّقة وإرجاع قطعها =====
create or replace function public.expire_pending_orders()
returns int language plpgsql security definer set search_path = '' as $$
declare o record; it record; n int := 0;
begin
  for o in select id from public.orders
            where status = 'pending' and hold_expires_at is not null and hold_expires_at < now()
            for update skip locked
  loop
    for it in select * from public.order_items where order_id = o.id order by product_id loop
      perform public._restore_stock(it.product_id, it.size, it.color, it.quantity);
    end loop;
    update public.orders set status = 'cancelled', cancel_reason = 'expired' where id = o.id;
    n := n + 1;
  end loop;
  delete from public.order_attempts where created_at < now() - interval '2 days';
  return n;
end $$;
revoke all on function public.expire_pending_orders() from public, anon, authenticated;

-- ===== تسجيل الطلب (مع حد للطلبات + مهلة حجز) =====
create or replace function public.place_cart_order(
  p_name text, p_phone text, p_gov text, p_address text, p_items jsonb, p_url text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; l record; pr public.products%rowtype; o public.orders%rowtype;
  ship numeric; sub numeric; cur int; pieces int; items jsonb := '[]'::jsonb; has_s boolean; has_c boolean; k text;
  v_ip text := nullif(btrim(split_part(coalesce((nullif(current_setting('request.headers', true), '')::jsonb) ->> 'x-forwarded-for', ''), ',', 1)), '');
begin
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 100
     or coalesce(p_phone,'') !~ '^01[0-9]{9}$'
     or char_length(btrim(coalesce(p_address,''))) not between 5 and 500
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_input';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where coalesce((e->>'qty')::int, 0) < 1 or (e->>'qty')::int > 100) then
    raise exception 'invalid_input';
  end if;

  -- أولاً: رجّع قطع الطلبات المعلّقة اللي انتهت مهلتها
  perform public.expire_pending_orders();

  -- حدود الاستخدام (حماية من الطلبات الوهمية)
  if (select count(*) from public.order_attempts a where a.phone = p_phone and a.created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited';
  end if;
  if v_ip is not null and (select count(*) from public.order_attempts a where a.ip = v_ip and a.created_at > now() - interval '1 hour') >= 15 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.orders x where x.phone = p_phone and x.status = 'pending') >= 3 then
    raise exception 'too_many_pending';
  end if;

  select sr.price into ship from public.shipping_rates sr where sr.governorate = p_gov;
  if ship is null then raise exception 'governorate_not_supported'; end if;

  perform 1 from public.products
   where id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e)
   order by id for update;

  for g in
    select (e->>'product_id')::uuid as pid, coalesce(nullif(btrim(e->>'size'),''),'') as sz, coalesce(nullif(btrim(e->>'color'),''),'') as col,
           sum((e->>'qty')::int)::int as q
    from jsonb_array_elements(p_items) e group by 1, 2, 3 order by 1, 2, 3
  loop
    select * into pr from public.products where id = g.pid;
    if not found then raise exception 'product_not_found'; end if;
    has_s := coalesce(array_length(pr.sizes,1),0) > 0;
    has_c := coalesce(array_length(pr.colors,1),0) > 0;
    if has_s and (g.sz = '' or not (g.sz = any(pr.sizes))) then raise exception 'invalid_size|%', pr.name; end if;
    if has_c and (g.col = '' or not (g.col = any(pr.colors))) then raise exception 'invalid_color|%', pr.name; end if;
    k := g.sz || '|' || g.col;
    if has_c then cur := coalesce((pr.variant_stock ->> k)::int, 0);
    elsif has_s then cur := coalesce((pr.size_stock ->> g.sz)::int, 0);
    else cur := pr.stock; end if;
    if cur <= 0 then raise exception 'out_of_stock|%|%|%', pr.name, g.sz, g.col; end if;
    if g.q > cur then raise exception 'insufficient_stock|%|%|%|%', cur, pr.name, g.sz, g.col; end if;
    if has_c then
      update public.products set variant_stock = jsonb_set(variant_stock, array[k], to_jsonb(cur - g.q)) where id = pr.id;
    elsif has_s then
      update public.products set size_stock = jsonb_set(size_stock, array[g.sz], to_jsonb(cur - g.q)) where id = pr.id;
    else
      update public.products set stock = stock - g.q where id = pr.id;
    end if;
  end loop;

  select coalesce(sum(pr2.price * (e->>'qty')::int), 0), coalesce(sum((e->>'qty')::int), 0)
    into sub, pieces
  from jsonb_array_elements(p_items) e join public.products pr2 on pr2.id = (e->>'product_id')::uuid;

  insert into public.orders (customer_name, phone, governorate, address, quantity, subtotal, shipping_cost, total, product_url, hold_expires_at)
  values (btrim(p_name), p_phone, p_gov, btrim(p_address), pieces, sub, ship, sub + ship, left(p_url, 500), now() + interval '24 hours')
  returning * into o;

  insert into public.order_attempts (phone, ip) values (p_phone, v_ip);

  for l in
    select (e->>'product_id')::uuid as pid, nullif(left(btrim(e->>'size'),20),'') as sz, nullif(left(btrim(e->>'color'),40),'') as col, (e->>'qty')::int as q
    from jsonb_array_elements(p_items) e
  loop
    select * into pr from public.products where id = l.pid;
    insert into public.order_items (order_id, product_id, product_name, size, color, quantity, unit_price)
    values (o.id, pr.id, pr.name, l.sz, l.col, l.q, pr.price);
    items := items || jsonb_build_object('name', pr.name, 'size', l.sz, 'color', l.col, 'qty', l.q, 'unit_price', pr.price, 'line_total', pr.price * l.q);
  end loop;

  return jsonb_build_object('order_no', o.order_no, 'items', items, 'pieces', pieces, 'subtotal', sub, 'shipping_cost', ship, 'total', sub + ship);
end $$;
revoke all on function public.place_cart_order(text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.place_cart_order(text,text,text,text,jsonb,text) to anon, authenticated;

-- ===== قبول / رفض (الرفض بيسجّل السبب) =====
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; it record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','cancelled') then raise exception 'invalid_status'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if o.status = p_status then return jsonb_build_object('status', o.status); end if;
  if p_status = 'cancelled' then
    for it in select * from public.order_items where order_id = o.id order by product_id loop
      perform public._restore_stock(it.product_id, it.size, it.color, it.quantity);
    end loop;
  end if;
  update public.orders set status = p_status, cancel_reason = case when p_status = 'cancelled' then 'admin' else null end where id = o.id;
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_order_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_order_status(uuid,text) to authenticated;

-- جدولة تنظيف الطلبات المعلّقة المنتهية كل 10 دقايق
create extension if not exists pg_cron;
select cron.schedule('expire-pending-orders', '*/10 * * * *', 'select public.expire_pending_orders()');

-- =====================================================================
-- Captcha (Cloudflare Turnstile) — تحقق مفروض من داخل قاعدة البيانات
-- التفعيل:  update public.app_private set value = 'true' where key = 'captcha_required';
-- (لا تفعّله إلا بعد إضافة TURNSTILE_SITE_KEY و TURNSTILE_SECRET_KEY في Vercel وإعادة النشر)
-- =====================================================================
create table if not exists public.app_private (key text primary key, value text not null);
alter table public.app_private enable row level security;
revoke all on public.app_private from anon, authenticated;
create table if not exists public.captcha_used (nonce text primary key, created_at timestamptz not null default now());
alter table public.captcha_used enable row level security;
revoke all on public.captcha_used from anon, authenticated;
insert into public.app_private (key, value) values
  ('captcha_hmac_secret', encode(extensions.gen_random_bytes(32), 'hex')), ('captcha_required', 'false')
on conflict (key) do nothing;
-- مهم: قيمة captcha_hmac_secret لازم تتحط في Vercel باسم CAPTCHA_PASS_SECRET

create or replace function public._consume_captcha_pass(p_pass text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare parts text[]; secret text; exp_at bigint;
begin
  if p_pass is null then return false; end if;
  parts := string_to_array(p_pass, '.');
  if coalesce(array_length(parts, 1), 0) <> 3 then return false; end if;
  begin exp_at := parts[1]::bigint; exception when others then return false; end;
  if exp_at < extract(epoch from now())::bigint then return false; end if;
  select value into secret from public.app_private where key = 'captcha_hmac_secret';
  if encode(extensions.hmac(parts[1] || '.' || parts[2], secret, 'sha256'), 'hex') is distinct from parts[3] then return false; end if;
  begin insert into public.captcha_used (nonce) values (parts[2]); exception when unique_violation then return false; end;
  return true;
end $$;
revoke all on function public._consume_captcha_pass(text) from public, anon, authenticated;
-- (دالة place_cart_order الأحدث بتاخد p_pass وبتفحص captcha_required — موجودة في القاعدة الحية، وتعريفها الكامل في migration "captcha_pass_verification")
