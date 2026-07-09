alter type public.inspection_kind add value if not exists 'fee_150';
alter type public.inspection_kind add value if not exists 'fee_180';

drop function if exists public.record_inspection(public.inspection_kind, text, text, text, text);
drop function if exists public.record_inspection(public.inspection_kind, text, text, text, text, boolean);

create or replace function public.record_inspection(
  p_kind public.inspection_kind,
  p_plate_number text,
  p_reward_recipient_name text default null,
  p_notes text default null,
  p_invoice_image_path text default null,
  p_include_comprehensive boolean default false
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
  v_subcategory text;
  v_plate_number text := upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', '', 'g'));
  v_invoice_image_path text := nullif(trim(coalesce(p_invoice_image_path, '')), '');
  v_notes text := nullif(trim(p_notes), '');
begin
  if v_plate_number = '' then
    raise exception '请输入车牌号' using errcode = '22023';
  end if;

  if v_plate_number !~ '^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$' then
    raise exception '请输入规范车牌号，例如 粤B12345 或 粤BD12345' using errcode = '22023';
  end if;

  if v_invoice_image_path is null then
    raise exception '请上传专票图片' using errcode = '22023';
  end if;

  if v_invoice_image_path not like (v_uid::text || '/%') then
    raise exception '专票图片路径不正确' using errcode = '22023';
  end if;

  if p_kind::text = 'fee_400' then
    v_inspection_amount := 400.00;
    v_subcategory := '小车检测';
  elsif p_kind::text = 'fee_600' then
    v_inspection_amount := 600.00;
    v_subcategory := '黄牌检测';
  elsif p_kind::text = 'fee_150' then
    v_inspection_amount := 150.00;
    v_subcategory := '摩托车检测';
  elsif p_kind::text = 'fee_180' then
    v_inspection_amount := 180.00;
    v_subcategory := '三轮车检测';
  elsif p_kind::text in ('fee_700', 'fee_350', 'fee_200') then
    raise exception '该检测类型已停用，请选择小车、黄牌、摩托车或三轮车' using errcode = '22023';
  else
    raise exception '检测类型不正确' using errcode = '22023';
  end if;

  insert into public.inspections (
    kind,
    plate_number,
    fee_amount,
    invoice_image_path,
    created_by,
    notes
  )
  values (
    p_kind,
    v_plate_number,
    v_inspection_amount,
    v_invoice_image_path,
    v_uid,
    v_notes
  )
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
    v_inspection_amount,
    'inspections',
    v_inspection_id,
    v_uid,
    v_notes
  );

  if coalesce(p_include_comprehensive, false) then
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
      '综检',
      350.00,
      'inspections',
      v_inspection_id,
      v_uid,
      v_notes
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
  v_today_fee_600 integer := 0;
  v_today_fee_400 integer := 0;
  v_today_fee_180 integer := 0;
  v_today_fee_150 integer := 0;
  v_today_fee_350 integer := 0;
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
    count(*) filter (where kind::text = 'fee_600')::integer,
    count(*) filter (where kind::text = 'fee_400')::integer,
    count(*) filter (where kind::text = 'fee_180')::integer,
    count(*) filter (where kind::text = 'fee_150')::integer
  into v_today_inspections, v_today_fee_600, v_today_fee_400, v_today_fee_180, v_today_fee_150
  from public.inspections
  where (inspected_at at time zone 'Asia/Shanghai')::date = v_today;

  select count(*)::integer
  into v_today_fee_350
  from public.cash_entries ce
  where ce.category_code = 'inspection_income'
    and ce.subcategory = '综检'
    and (ce.occurred_at at time zone 'Asia/Shanghai')::date = v_today;

  return jsonb_build_object(
    'current_balance', public.money_text(v_initial + v_total_income - v_total_expense),
    'initial_cash_balance', public.money_text(v_initial),
    'total_income', public.money_text(v_total_income),
    'total_expense', public.money_text(v_total_expense),
    'today_income', public.money_text(v_today_income),
    'today_expense', public.money_text(v_today_expense),
    'today_net', public.money_text(v_today_income - v_today_expense),
    'today_inspections', v_today_inspections,
    'today_fee_600', v_today_fee_600,
    'today_fee_400', v_today_fee_400,
    'today_fee_180', v_today_fee_180,
    'today_fee_150', v_today_fee_150,
    'today_fee_350', v_today_fee_350,
    'recent_entries', public.cash_entry_json(12),
    'recent_income_entries', public.cash_entry_direction_json('income'::public.cash_direction, 5),
    'recent_expense_entries', public.cash_entry_direction_json('expense'::public.cash_direction, 5)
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
  v_period_fee_600 integer := 0;
  v_period_fee_400 integer := 0;
  v_period_fee_180 integer := 0;
  v_period_fee_150 integer := 0;
  v_period_fee_350 integer := 0;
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
    count(*) filter (where kind::text = 'fee_600')::integer,
    count(*) filter (where kind::text = 'fee_400')::integer,
    count(*) filter (where kind::text = 'fee_180')::integer,
    count(*) filter (where kind::text = 'fee_150')::integer
  into v_period_inspections, v_period_fee_600, v_period_fee_400, v_period_fee_180, v_period_fee_150
  from public.inspections
  where (inspected_at at time zone 'Asia/Shanghai')::date between v_from and v_to;

  select count(*)::integer
  into v_period_fee_350
  from public.cash_entries ce
  where ce.category_code = 'inspection_income'
    and ce.subcategory = '综检'
    and (ce.occurred_at at time zone 'Asia/Shanghai')::date between v_from and v_to;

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
    'period_fee_600', v_period_fee_600,
    'period_fee_400', v_period_fee_400,
    'period_fee_180', v_period_fee_180,
    'period_fee_150', v_period_fee_150,
    'period_fee_350', v_period_fee_350,
    'operation_net', public.money_text(v_period_income - v_operation_expense),
    'family_total_expense', public.money_text(v_family_total_expense),
    'category_breakdown', v_category_breakdown,
    'daily_summaries', v_daily_summaries,
    'recent_entries', public.cash_entry_json(18)
  );
end;
$$;

revoke execute on function public.pay_reward(uuid) from authenticated;
revoke execute on function public.pending_reward_json(integer) from authenticated;
revoke execute on function public.reward_record_json(integer) from authenticated;
revoke execute on function public.reward_ranking_json() from authenticated;
revoke execute on function public.get_rewards_snapshot() from authenticated;

revoke execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean) from public;
revoke execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean) from anon;
grant execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean) to authenticated;
grant execute on function public.get_cash_home_snapshot() to authenticated;
grant execute on function public.get_admin_dashboard_snapshot(date, date) to authenticated;

notify pgrst, 'reload schema';
