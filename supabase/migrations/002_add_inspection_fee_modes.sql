alter type public.inspection_kind add value if not exists 'fee_700';
alter type public.inspection_kind add value if not exists 'fee_600';
alter type public.inspection_kind add value if not exists 'fee_400';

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

grant execute on function public.record_inspection(public.inspection_kind, text, text, text) to authenticated;
grant execute on function public.get_cash_home_snapshot() to authenticated;
grant execute on function public.get_admin_dashboard_snapshot(date, date) to authenticated;
