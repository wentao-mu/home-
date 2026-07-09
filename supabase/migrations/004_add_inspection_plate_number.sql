alter table public.inspections
  add column if not exists plate_number text;

update public.inspections
set plate_number = '未记录'
where plate_number is null
   or length(trim(plate_number)) = 0;

alter table public.inspections
  alter column plate_number set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'inspections_plate_number_nonempty'
  ) then
    alter table public.inspections
      add constraint inspections_plate_number_nonempty
      check (length(trim(plate_number)) > 0);
  end if;
end;
$$;

create index if not exists inspections_plate_number_idx
on public.inspections (plate_number);

drop function if exists public.record_inspection(public.inspection_kind, text, text);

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

revoke execute on function public.record_inspection(public.inspection_kind, text, text, text) from public;
grant execute on function public.record_inspection(public.inspection_kind, text, text, text) to authenticated;

notify pgrst, 'reload schema';
