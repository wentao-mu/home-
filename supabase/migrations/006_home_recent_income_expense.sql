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
    order by ce.occurred_at desc
    limit greatest(1, least(coalesce(p_limit, 5), 50))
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
    'recent_income_entries', public.cash_entry_direction_json('income'::public.cash_direction, 5),
    'recent_expense_entries', public.cash_entry_direction_json('expense'::public.cash_direction, 5),
    'pending_rewards', public.pending_reward_json(8)
  );
end;
$$;

revoke execute on function public.cash_entry_direction_json(public.cash_direction, integer) from public;
revoke execute on function public.cash_entry_direction_json(public.cash_direction, integer) from anon;
grant execute on function public.cash_entry_direction_json(public.cash_direction, integer) to authenticated;

grant execute on function public.get_cash_home_snapshot() to authenticated;

notify pgrst, 'reload schema';
