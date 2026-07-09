create extension if not exists pgcrypto;

create type public.app_role as enum ('employee', 'admin');
create type public.inspection_kind as enum ('fee_700', 'fee_600', 'fee_400', 'fee_350', 'fee_200');
create type public.cash_direction as enum ('income', 'expense');
create type public.reward_status as enum ('pending', 'paid', 'cancelled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  role public.app_role not null default 'employee',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_settings (
  id boolean primary key default true check (id),
  initial_cash_balance numeric(14, 2) not null default 0 check (initial_cash_balance >= 0),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

insert into public.company_settings (id, initial_cash_balance)
values (true, 0)
on conflict (id) do nothing;

create table public.cash_categories (
  code text primary key,
  name text not null,
  category_group text not null check (category_group in ('income', 'operation', 'reward', 'family')),
  entry_direction public.cash_direction not null,
  display_order integer not null default 100,
  active boolean not null default true
);

insert into public.cash_categories (code, name, category_group, entry_direction, display_order)
values
  ('inspection_income', '检测收入', 'income', 'income', 10),
  ('business_reward', '业务奖励支出', 'reward', 'expense', 20),
  ('wages', '工资支出', 'operation', 'expense', 30),
  ('device_purchase', '设备采购', 'operation', 'expense', 40),
  ('device_repair', '设备维修', 'operation', 'expense', 50),
  ('operation_other', '其他经营支出', 'operation', 'expense', 60),
  ('family_expense', '家庭开销', 'family', 'expense', 70)
on conflict (code) do update set
  name = excluded.name,
  category_group = excluded.category_group,
  entry_direction = excluded.entry_direction,
  display_order = excluded.display_order,
  active = excluded.active;

create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  kind public.inspection_kind not null,
  plate_number text not null check (length(trim(plate_number)) > 0),
  fee_amount numeric(12, 2) not null check (fee_amount > 0),
  inspected_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),
  notes text,
  created_at timestamptz not null default now()
);

create table public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  direction public.cash_direction not null,
  category_code text not null references public.cash_categories(code),
  subcategory text,
  amount numeric(14, 2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  source_table text,
  source_id uuid,
  reward_id uuid,
  created_by uuid not null references auth.users(id),
  notes text,
  created_at timestamptz not null default now()
);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null unique references public.inspections(id) on delete cascade,
  recipient_name text not null default '未填写',
  amount numeric(12, 2) not null default 100 check (amount > 0),
  status public.reward_status not null default 'pending',
  paid_cash_entry_id uuid references public.cash_entries(id),
  created_by uuid not null references auth.users(id),
  paid_by uuid references auth.users(id),
  paid_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'paid' and paid_at is not null and paid_cash_entry_id is not null)
    or (status <> 'paid')
  )
);

alter table public.cash_entries
  add constraint cash_entries_reward_id_fkey
  foreign key (reward_id) references public.rewards(id);

create index inspections_inspected_at_idx on public.inspections (inspected_at desc);
create index inspections_kind_inspected_at_idx on public.inspections (kind, inspected_at desc);
create index cash_entries_occurred_at_idx on public.cash_entries (occurred_at desc);
create index cash_entries_direction_occurred_at_idx on public.cash_entries (direction, occurred_at desc);
create index cash_entries_category_occurred_at_idx on public.cash_entries (category_code, occurred_at desc);
create index cash_entries_amount_idx on public.cash_entries (amount);
create index rewards_status_created_at_idx on public.rewards (status, created_at desc);

alter table public.profiles enable row level security;
alter table public.company_settings enable row level security;
alter table public.cash_categories enable row level security;
alter table public.inspections enable row level security;
alter table public.cash_entries enable row level security;
alter table public.rewards enable row level security;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

create trigger rewards_touch_updated_at
before update on public.rewards
for each row execute function public.touch_updated_at();

create or replace function public.money_text(p_amount numeric)
returns text
language sql
immutable
as $$
  select to_char(coalesce(p_amount, 0), 'FM999999999999990.00');
$$;

create or replace function public.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and active = true;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() = 'admin'::public.app_role;
$$;

create or replace function public.require_active_user()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '请先登录' using errcode = '28000';
  end if;

  if not public.is_active_user() then
    raise exception '账号未启用' using errcode = '42501';
  end if;

  return v_uid;
end;
$$;

create or replace function public.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
begin
  if not public.is_admin() then
    raise exception '需要管理员权限' using errcode = '42501';
  end if;

  return v_uid;
end;
$$;

create policy profiles_select_self_or_admin
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_admin());

create policy profiles_insert_admin
on public.profiles for insert
to authenticated
with check (public.is_admin());

create policy profiles_update_admin
on public.profiles for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy company_settings_select_active
on public.company_settings for select
to authenticated
using (public.is_active_user());

create policy company_settings_update_admin
on public.company_settings for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy cash_categories_select_active
on public.cash_categories for select
to authenticated
using (public.is_active_user() and active);

create policy inspections_select_active
on public.inspections for select
to authenticated
using (public.is_active_user());

create policy cash_entries_select_active
on public.cash_entries for select
to authenticated
using (public.is_active_user());

create policy rewards_select_active
on public.rewards for select
to authenticated
using (public.is_active_user());

revoke insert, update, delete on public.inspections from authenticated;
revoke insert, update, delete on public.cash_entries from authenticated;
revoke insert, update, delete on public.rewards from authenticated;

create or replace function public.record_inspection(
  p_kind public.inspection_kind,
  p_plate_number text,
  p_reward_recipient_name text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
  v_inspection_id uuid;
  v_amount numeric(12, 2);
  v_subcategory text;
  v_plate_number text := upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', '', 'g'));
begin
  if v_plate_number = '' then
    raise exception '请输入车牌号' using errcode = '22023';
  end if;

  if v_plate_number !~ '^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$' then
    raise exception '请输入规范车牌号，例如 粤B12345 或 粤BD12345' using errcode = '22023';
  end if;

  if p_kind::text = 'fee_700' then
    v_amount := 700.00;
    v_subcategory := '700元检测';
  elsif p_kind::text = 'fee_600' then
    v_amount := 600.00;
    v_subcategory := '600元检测';
  elsif p_kind::text = 'fee_400' then
    v_amount := 400.00;
    v_subcategory := '400元检测';
  elsif p_kind::text = 'fee_350' then
    v_amount := 350.00;
    v_subcategory := '350元检测';
  elsif p_kind::text = 'fee_200' then
    v_amount := 200.00;
    v_subcategory := '200元检测';
  else
    raise exception '检测类型不正确' using errcode = '22023';
  end if;

  insert into public.inspections (kind, plate_number, fee_amount, created_by, notes)
  values (p_kind, v_plate_number, v_amount, v_uid, nullif(trim(p_notes), ''))
  returning id into v_inspection_id;

  insert into public.cash_entries (
    direction,
    category_code,
    subcategory,
    amount,
    source_table,
    source_id,
    created_by,
    notes
  )
  values (
    'income',
    'inspection_income',
    v_subcategory,
    v_amount,
    'inspections',
    v_inspection_id,
    v_uid,
    nullif(trim(p_notes), '')
  );

  if p_kind::text = 'fee_200' then
    insert into public.rewards (
      inspection_id,
      recipient_name,
      amount,
      status,
      created_by,
      notes
    )
    values (
      v_inspection_id,
      coalesce(nullif(trim(p_reward_recipient_name), ''), '未填写'),
      100.00,
      'pending',
      v_uid,
      '200元检测自动生成'
    );
  end if;

  return v_inspection_id;
end;
$$;

create or replace function public.record_cash_expense(
  p_category_code text,
  p_amount numeric,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
  v_entry_id uuid;
  v_category public.cash_categories%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception '支出金额必须大于0' using errcode = '22023';
  end if;

  select *
  into v_category
  from public.cash_categories
  where code = p_category_code
    and active = true
    and entry_direction = 'expense';

  if not found then
    raise exception '支出分类不存在' using errcode = '22023';
  end if;

  if p_category_code = 'business_reward' then
    raise exception '业务奖励请从待支付奖励中确认' using errcode = '22023';
  end if;

  insert into public.cash_entries (
    direction,
    category_code,
    amount,
    source_table,
    created_by,
    notes
  )
  values (
    'expense',
    p_category_code,
    round(p_amount, 2),
    'manual_expense',
    v_uid,
    nullif(trim(p_notes), '')
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

create or replace function public.pay_reward(p_reward_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_admin();
  v_reward public.rewards%rowtype;
  v_entry_id uuid;
begin
  select *
  into v_reward
  from public.rewards
  where id = p_reward_id
    and status = 'pending'
  for update;

  if not found then
    raise exception '待支付奖励不存在或已处理' using errcode = '22023';
  end if;

  insert into public.cash_entries (
    direction,
    category_code,
    subcategory,
    amount,
    source_table,
    source_id,
    reward_id,
    created_by,
    notes
  )
  values (
    'expense',
    'business_reward',
    '200元检测奖励',
    v_reward.amount,
    'rewards',
    v_reward.id,
    v_reward.id,
    v_uid,
    concat('支付给：', v_reward.recipient_name)
  )
  returning id into v_entry_id;

  update public.rewards
  set status = 'paid',
      paid_at = now(),
      paid_by = v_uid,
      paid_cash_entry_id = v_entry_id
  where id = v_reward.id;

  return v_entry_id;
end;
$$;

create or replace function public.set_initial_cash_balance(p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_admin();
begin
  if p_amount is null or p_amount < 0 then
    raise exception '期初现金不能小于0' using errcode = '22023';
  end if;

  update public.company_settings
  set initial_cash_balance = round(p_amount, 2),
      updated_by = v_uid,
      updated_at = now()
  where id = true;
end;
$$;

create or replace function public.cash_entry_json(p_limit integer default 12)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by item.occurred_at desc), '[]'::jsonb)
  from (
    select
      ce.id::text,
      ce.direction::text,
      ce.category_code,
      cc.name as category_name,
      cc.category_group,
      ce.subcategory,
      i.plate_number,
      public.money_text(ce.amount) as amount,
      ce.occurred_at,
      ce.notes
    from public.cash_entries ce
    join public.cash_categories cc on cc.code = ce.category_code
    left join public.inspections i
      on ce.source_table = 'inspections'
      and i.id = ce.source_id
    order by ce.occurred_at desc
    limit greatest(1, least(coalesce(p_limit, 12), 200))
  ) item;
$$;

create or replace function public.pending_reward_json(p_limit integer default 20)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by item.created_at desc), '[]'::jsonb)
  from (
    select
      r.id::text,
      r.recipient_name,
      public.money_text(r.amount) as amount,
      r.created_at,
      i.kind::text as inspection_kind,
      public.money_text(i.fee_amount) as inspection_fee
    from public.rewards r
    join public.inspections i on i.id = r.inspection_id
    where r.status = 'pending'
    order by r.created_at desc
    limit greatest(1, least(coalesce(p_limit, 20), 100))
  ) item;
$$;

create or replace function public.get_cash_home_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
  v_today date := (now() at time zone 'Asia/Shanghai')::date;
  v_initial numeric(14, 2) := 0;
  v_total_income numeric(14, 2) := 0;
  v_total_expense numeric(14, 2) := 0;
  v_today_income numeric(14, 2) := 0;
  v_today_expense numeric(14, 2) := 0;
  v_today_inspections integer := 0;
  v_today_fee_700 integer := 0;
  v_today_fee_600 integer := 0;
  v_today_fee_400 integer := 0;
  v_today_fee_350 integer := 0;
  v_today_fee_200 integer := 0;
  v_pending_reward_total numeric(14, 2) := 0;
  v_pending_reward_count integer := 0;
begin
  select initial_cash_balance
  into v_initial
  from public.company_settings
  where id = true;

  select
    coalesce(sum(amount) filter (where direction = 'income'), 0),
    coalesce(sum(amount) filter (where direction = 'expense'), 0)
  into v_total_income, v_total_expense
  from public.cash_entries;

  select
    coalesce(sum(amount) filter (where direction = 'income'), 0),
    coalesce(sum(amount) filter (where direction = 'expense'), 0)
  into v_today_income, v_today_expense
  from public.cash_entries
  where (occurred_at at time zone 'Asia/Shanghai')::date = v_today;

  select
    count(*)::integer,
    count(*) filter (where kind::text = 'fee_700')::integer,
    count(*) filter (where kind::text = 'fee_600')::integer,
    count(*) filter (where kind::text = 'fee_400')::integer,
    count(*) filter (where kind::text = 'fee_350')::integer,
    count(*) filter (where kind::text = 'fee_200')::integer
  into v_today_inspections, v_today_fee_700, v_today_fee_600, v_today_fee_400, v_today_fee_350, v_today_fee_200
  from public.inspections
  where (inspected_at at time zone 'Asia/Shanghai')::date = v_today;

  select
    coalesce(sum(amount), 0),
    count(*)::integer
  into v_pending_reward_total, v_pending_reward_count
  from public.rewards
  where status = 'pending';

  return jsonb_build_object(
    'current_balance', public.money_text(v_initial + v_total_income - v_total_expense),
    'initial_cash_balance', public.money_text(v_initial),
    'total_income', public.money_text(v_total_income),
    'total_expense', public.money_text(v_total_expense),
    'today_income', public.money_text(v_today_income),
    'today_expense', public.money_text(v_today_expense),
    'today_net', public.money_text(v_today_income - v_today_expense),
    'today_inspections', v_today_inspections,
    'today_fee_700', v_today_fee_700,
    'today_fee_600', v_today_fee_600,
    'today_fee_400', v_today_fee_400,
    'today_fee_350', v_today_fee_350,
    'today_fee_200', v_today_fee_200,
    'pending_reward_count', v_pending_reward_count,
    'pending_reward_total', public.money_text(v_pending_reward_total),
    'recent_entries', public.cash_entry_json(12),
    'pending_rewards', public.pending_reward_json(8)
  );
end;
$$;

create or replace function public.get_admin_dashboard_snapshot(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_admin();
  v_from date := coalesce(p_from, date_trunc('month', now() at time zone 'Asia/Shanghai')::date);
  v_to date := coalesce(p_to, (now() at time zone 'Asia/Shanghai')::date);
  v_home jsonb;
  v_period_income numeric(14, 2) := 0;
  v_period_expense numeric(14, 2) := 0;
  v_period_inspections integer := 0;
  v_period_fee_700 integer := 0;
  v_period_fee_600 integer := 0;
  v_period_fee_400 integer := 0;
  v_period_fee_350 integer := 0;
  v_period_fee_200 integer := 0;
  v_operation_expense numeric(14, 2) := 0;
  v_family_total_expense numeric(14, 2) := 0;
  v_category_breakdown jsonb := '[]'::jsonb;
  v_daily_summaries jsonb := '[]'::jsonb;
begin
  v_home := public.get_cash_home_snapshot();

  select
    coalesce(sum(ce.amount) filter (where ce.direction = 'income'), 0),
    coalesce(sum(ce.amount) filter (where ce.direction = 'expense'), 0),
    coalesce(sum(ce.amount) filter (where ce.direction = 'expense' and cc.category_group <> 'family'), 0)
  into v_period_income, v_period_expense, v_operation_expense
  from public.cash_entries ce
  join public.cash_categories cc on cc.code = ce.category_code
  where (ce.occurred_at at time zone 'Asia/Shanghai')::date between v_from and v_to;

  select
    count(*)::integer,
    count(*) filter (where kind::text = 'fee_700')::integer,
    count(*) filter (where kind::text = 'fee_600')::integer,
    count(*) filter (where kind::text = 'fee_400')::integer,
    count(*) filter (where kind::text = 'fee_350')::integer,
    count(*) filter (where kind::text = 'fee_200')::integer
  into v_period_inspections, v_period_fee_700, v_period_fee_600, v_period_fee_400, v_period_fee_350, v_period_fee_200
  from public.inspections
  where (inspected_at at time zone 'Asia/Shanghai')::date between v_from and v_to;

  select coalesce(sum(ce.amount), 0)
  into v_family_total_expense
  from public.cash_entries ce
  join public.cash_categories cc on cc.code = ce.category_code
  where ce.direction = 'expense'
    and cc.category_group = 'family';

  select coalesce(jsonb_agg(jsonb_build_object(
    'category_code', item.category_code,
    'category_name', item.category_name,
    'category_group', item.category_group,
    'amount', item.amount,
    'count', item.count
  ) order by item.amount_numeric desc), '[]'::jsonb)
  into v_category_breakdown
  from (
    select
      ce.category_code,
      cc.name as category_name,
      cc.category_group,
      public.money_text(sum(ce.amount)) as amount,
      sum(ce.amount) as amount_numeric,
      count(*)::integer as count
    from public.cash_entries ce
    join public.cash_categories cc on cc.code = ce.category_code
    where ce.direction = 'expense'
      and (ce.occurred_at at time zone 'Asia/Shanghai')::date between v_from and v_to
    group by ce.category_code, cc.name, cc.category_group
  ) item;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', day_item.day::text,
    'income', public.money_text(day_item.income),
    'expense', public.money_text(day_item.expense),
    'net', public.money_text(day_item.income - day_item.expense)
  ) order by day_item.day), '[]'::jsonb)
  into v_daily_summaries
  from (
    select
      days.day::date as day,
      coalesce(sum(ce.amount) filter (where ce.direction = 'income'), 0) as income,
      coalesce(sum(ce.amount) filter (where ce.direction = 'expense'), 0) as expense
    from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') as days(day)
    left join public.cash_entries ce
      on (ce.occurred_at at time zone 'Asia/Shanghai')::date = days.day::date
    group by days.day
  ) day_item;

  return v_home || jsonb_build_object(
    'period_income', public.money_text(v_period_income),
    'period_expense', public.money_text(v_period_expense),
    'period_net', public.money_text(v_period_income - v_period_expense),
    'period_inspections', v_period_inspections,
    'period_fee_700', v_period_fee_700,
    'period_fee_600', v_period_fee_600,
    'period_fee_400', v_period_fee_400,
    'period_fee_350', v_period_fee_350,
    'period_fee_200', v_period_fee_200,
    'operation_net', public.money_text(v_period_income - v_operation_expense),
    'family_total_expense', public.money_text(v_family_total_expense),
    'category_breakdown', v_category_breakdown,
    'daily_summaries', v_daily_summaries,
    'recent_entries', public.cash_entry_json(18),
    'pending_rewards', public.pending_reward_json(12)
  );
end;
$$;

create or replace function public.get_cash_records(
  p_limit integer default 100,
  p_from date default null,
  p_to date default null,
  p_direction text default null,
  p_category_code text default null,
  p_plate_number text default null,
  p_min_amount numeric default null,
  p_max_amount numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
  v_plate_number text := upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', '', 'g'));
begin
  if nullif(p_direction, '') is not null
    and p_direction not in ('income', 'expense') then
    raise exception '收支类型不正确' using errcode = '22023';
  end if;

  if v_plate_number <> ''
    and v_plate_number !~ '^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$' then
    raise exception '车牌号格式不正确' using errcode = '22023';
  end if;

  if (p_min_amount is not null and p_min_amount < 0)
    or (p_max_amount is not null and p_max_amount < 0) then
    raise exception '金额不能小于0' using errcode = '22023';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(item) order by item.occurred_at desc), '[]'::jsonb)
    from (
      select
        ce.id::text,
        ce.direction::text,
        ce.category_code,
        cc.name as category_name,
        cc.category_group,
        ce.subcategory,
        i.plate_number,
        public.money_text(ce.amount) as amount,
        ce.occurred_at,
        ce.notes
      from public.cash_entries ce
      join public.cash_categories cc on cc.code = ce.category_code
      left join public.inspections i
        on ce.source_table = 'inspections'
        and i.id = ce.source_id
      where (p_from is null or (ce.occurred_at at time zone 'Asia/Shanghai')::date >= p_from)
        and (p_to is null or (ce.occurred_at at time zone 'Asia/Shanghai')::date <= p_to)
        and (nullif(p_direction, '') is null or ce.direction::text = p_direction)
        and (nullif(p_category_code, '') is null or ce.category_code = p_category_code)
        and (v_plate_number = '' or i.plate_number = v_plate_number)
        and (p_min_amount is null or ce.amount >= p_min_amount)
        and (p_max_amount is null or ce.amount <= p_max_amount)
      order by ce.occurred_at desc
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) item
  );
end;
$$;

create or replace function public.get_rewards_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.require_active_user();
  v_pending jsonb := '[]'::jsonb;
  v_paid jsonb := '[]'::jsonb;
begin
  v_pending := public.pending_reward_json(100);

  select coalesce(jsonb_agg(to_jsonb(item) order by item.paid_at desc), '[]'::jsonb)
  into v_paid
  from (
    select
      r.id::text,
      r.recipient_name,
      public.money_text(r.amount) as amount,
      r.created_at,
      r.paid_at,
      i.kind::text as inspection_kind,
      public.money_text(i.fee_amount) as inspection_fee
    from public.rewards r
    join public.inspections i on i.id = r.inspection_id
    where r.status = 'paid'
    order by r.paid_at desc
    limit 100
  ) item;

  return jsonb_build_object(
    'pending', v_pending,
    'paid', v_paid
  );
end;
$$;

revoke execute on function public.touch_updated_at() from public;
revoke execute on function public.money_text(numeric) from public;
revoke execute on function public.current_user_role() from public;
revoke execute on function public.is_active_user() from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.require_active_user() from public;
revoke execute on function public.require_admin() from public;
revoke execute on function public.record_inspection(public.inspection_kind, text, text, text) from public;
revoke execute on function public.record_cash_expense(text, numeric, text) from public;
revoke execute on function public.pay_reward(uuid) from public;
revoke execute on function public.set_initial_cash_balance(numeric) from public;
revoke execute on function public.cash_entry_json(integer) from public;
revoke execute on function public.pending_reward_json(integer) from public;
revoke execute on function public.get_cash_home_snapshot() from public;
revoke execute on function public.get_admin_dashboard_snapshot(date, date) from public;
revoke execute on function public.get_cash_records(integer, date, date, text, text, text, numeric, numeric) from public;
revoke execute on function public.get_rewards_snapshot() from public;

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select on public.company_settings to authenticated;
grant select on public.cash_categories to authenticated;
grant select on public.inspections to authenticated;
grant select on public.cash_entries to authenticated;
grant select on public.rewards to authenticated;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.record_inspection(public.inspection_kind, text, text, text) to authenticated;
grant execute on function public.record_cash_expense(text, numeric, text) to authenticated;
grant execute on function public.pay_reward(uuid) to authenticated;
grant execute on function public.set_initial_cash_balance(numeric) to authenticated;
grant execute on function public.get_cash_home_snapshot() to authenticated;
grant execute on function public.get_admin_dashboard_snapshot(date, date) to authenticated;
grant execute on function public.get_cash_records(integer, date, date, text, text, text, numeric, numeric) to authenticated;
grant execute on function public.get_rewards_snapshot() to authenticated;

grant all privileges on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

comment on table public.cash_entries is '所有现金收入和现金支出流水。金额使用 numeric，理论现金余额由期初现金 + 收入 - 支出计算。';
comment on table public.rewards is '200元检测自动生成待支付奖励，只有确认支付后才生成现金支出流水。';
