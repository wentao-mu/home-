alter table public.rewards drop constraint if exists rewards_check;
alter table public.rewards drop constraint if exists rewards_status_consistency;

alter table public.rewards
  add constraint rewards_status_consistency
  check (
    (status = 'paid' and paid_at is not null)
    or (status <> 'paid')
  );

update public.rewards
set status = 'paid',
    paid_at = coalesce(paid_at, created_at),
    paid_by = coalesce(paid_by, created_by),
    updated_at = now()
where status = 'pending';

update public.cash_entries ce
set amount = 100.00
from public.inspections i
where ce.source_table = 'inspections'
  and ce.source_id = i.id
  and ce.category_code = 'inspection_income'
  and i.kind::text = 'fee_200'
  and ce.amount <> 100.00;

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
  v_inspection_amount numeric(12, 2);
  v_cash_amount numeric(12, 2);
  v_subcategory text;
  v_plate_number text := upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', '', 'g'));
  v_reward_recipient_name text := nullif(trim(coalesce(p_reward_recipient_name, '')), '');
begin
  if v_plate_number = '' then
    raise exception '请输入车牌号' using errcode = '22023';
  end if;

  if v_plate_number !~ '^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$' then
    raise exception '请输入规范车牌号，例如 粤B12345 或 粤BD12345' using errcode = '22023';
  end if;

  if p_kind::text = 'fee_700' then
    v_inspection_amount := 700.00;
    v_cash_amount := 700.00;
    v_subcategory := '700元检测';
  elsif p_kind::text = 'fee_600' then
    v_inspection_amount := 600.00;
    v_cash_amount := 600.00;
    v_subcategory := '600元检测';
  elsif p_kind::text = 'fee_400' then
    v_inspection_amount := 400.00;
    v_cash_amount := 400.00;
    v_subcategory := '400元检测';
  elsif p_kind::text = 'fee_350' then
    v_inspection_amount := 350.00;
    v_cash_amount := 350.00;
    v_subcategory := '350元检测';
  elsif p_kind::text = 'fee_200' then
    if v_reward_recipient_name is null then
      raise exception '请输入员工姓名' using errcode = '22023';
    end if;

    v_inspection_amount := 200.00;
    v_cash_amount := 100.00;
    v_subcategory := '200元检测';
  else
    raise exception '检测类型不正确' using errcode = '22023';
  end if;

  insert into public.inspections (kind, plate_number, fee_amount, created_by, notes)
  values (p_kind, v_plate_number, v_inspection_amount, v_uid, nullif(trim(p_notes), ''))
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
    v_cash_amount,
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
      paid_at,
      paid_by,
      created_by,
      notes
    )
    values (
      v_inspection_id,
      v_reward_recipient_name,
      100.00,
      'paid',
      now(),
      v_uid,
      v_uid,
      '200元检测员工奖励'
    );
  end if;

  return v_inspection_id;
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
begin
  select *
  into v_reward
  from public.rewards
  where id = p_reward_id
    and status = 'pending'
  for update;

  if not found then
    raise exception '待处理奖励不存在或已处理' using errcode = '22023';
  end if;

  update public.rewards
  set status = 'paid',
      paid_at = now(),
      paid_by = v_uid,
      updated_at = now()
  where id = v_reward.id;

  return v_reward.id;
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
    where ce.category_code <> 'business_reward'
    order by ce.occurred_at desc
    limit greatest(1, least(coalesce(p_limit, 12), 200))
  ) item;
$$;

create or replace function public.cash_entry_direction_json(
  p_direction public.cash_direction,
  p_limit integer default 5
)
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
    where ce.direction = p_direction
      and ce.category_code <> 'business_reward'
    order by ce.occurred_at desc
    limit greatest(1, least(coalesce(p_limit, 5), 50))
  ) item;
$$;

create or replace function public.reward_record_json(p_limit integer default 200)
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
      public.money_text(i.fee_amount) as inspection_fee,
      i.plate_number
    from public.rewards r
    join public.inspections i on i.id = r.inspection_id
    where r.status <> 'cancelled'
    order by r.created_at desc
    limit greatest(1, least(coalesce(p_limit, 200), 500))
  ) item;
$$;

create or replace function public.reward_ranking_json()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'recipient_name', item.recipient_name,
      'reward_total', item.reward_total,
      'vehicle_count', item.vehicle_count
    )
    order by item.reward_total_numeric desc, item.vehicle_count desc, item.recipient_name
  ), '[]'::jsonb)
  from (
    select
      r.recipient_name,
      public.money_text(sum(r.amount)) as reward_total,
      sum(r.amount) as reward_total_numeric,
      count(*)::integer as vehicle_count
    from public.rewards r
    where r.status <> 'cancelled'
    group by r.recipient_name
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
  from public.cash_entries
  where category_code <> 'business_reward';

  select
    coalesce(sum(amount) filter (where direction = 'income'), 0),
    coalesce(sum(amount) filter (where direction = 'expense'), 0)
  into v_today_income, v_today_expense
  from public.cash_entries
  where category_code <> 'business_reward'
    and (occurred_at at time zone 'Asia/Shanghai')::date = v_today;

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
    'recent_income_entries', public.cash_entry_direction_json('income'::public.cash_direction, 5),
    'recent_expense_entries', public.cash_entry_direction_json('expense'::public.cash_direction, 5),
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
  where ce.category_code <> 'business_reward'
    and (ce.occurred_at at time zone 'Asia/Shanghai')::date between v_from and v_to;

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
    and ce.category_code <> 'business_reward'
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
      and ce.category_code <> 'business_reward'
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
      on ce.category_code <> 'business_reward'
      and (ce.occurred_at at time zone 'Asia/Shanghai')::date = days.day::date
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
      where ce.category_code <> 'business_reward'
        and (p_from is null or (ce.occurred_at at time zone 'Asia/Shanghai')::date >= p_from)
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
  v_records jsonb := '[]'::jsonb;
  v_ranking jsonb := '[]'::jsonb;
begin
  v_pending := public.pending_reward_json(100);
  v_records := public.reward_record_json(200);
  v_ranking := public.reward_ranking_json();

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
      public.money_text(i.fee_amount) as inspection_fee,
      i.plate_number
    from public.rewards r
    join public.inspections i on i.id = r.inspection_id
    where r.status = 'paid'
    order by r.paid_at desc
    limit 100
  ) item;

  return jsonb_build_object(
    'pending', v_pending,
    'paid', v_paid,
    'records', v_records,
    'ranking', v_ranking
  );
end;
$$;

revoke execute on function public.reward_record_json(integer) from public;
revoke execute on function public.reward_record_json(integer) from anon;
grant execute on function public.reward_record_json(integer) to authenticated;

revoke execute on function public.reward_ranking_json() from public;
revoke execute on function public.reward_ranking_json() from anon;
grant execute on function public.reward_ranking_json() to authenticated;

grant execute on function public.record_inspection(public.inspection_kind, text, text, text) to authenticated;
grant execute on function public.pay_reward(uuid) to authenticated;
grant execute on function public.get_cash_home_snapshot() to authenticated;
grant execute on function public.get_admin_dashboard_snapshot(date, date) to authenticated;
grant execute on function public.get_cash_records(integer, date, date, text, text, text, numeric, numeric) to authenticated;
grant execute on function public.get_rewards_snapshot() to authenticated;

notify pgrst, 'reload schema';
