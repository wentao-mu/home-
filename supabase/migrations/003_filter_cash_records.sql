create index if not exists cash_entries_amount_idx on public.cash_entries (amount);

drop function if exists public.get_cash_records(integer);

create or replace function public.get_cash_records(
  p_limit integer default 100,
  p_from date default null,
  p_to date default null,
  p_direction text default null,
  p_category_code text default null,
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
begin
  if nullif(p_direction, '') is not null
    and p_direction not in ('income', 'expense') then
    raise exception '收支类型不正确' using errcode = '22023';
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
        and (p_min_amount is null or ce.amount >= p_min_amount)
        and (p_max_amount is null or ce.amount <= p_max_amount)
      order by ce.occurred_at desc
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) item
  );
end;
$$;

revoke execute on function public.get_cash_records(integer, date, date, text, text, numeric, numeric) from public;
grant execute on function public.get_cash_records(integer, date, date, text, text, numeric, numeric) to authenticated;

notify pgrst, 'reload schema';
