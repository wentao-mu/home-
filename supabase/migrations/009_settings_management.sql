create or replace function public.register_employee_account(
  p_email text,
  p_password text,
  p_full_name text
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_admin uuid := public.require_admin();
  v_user_id uuid := gen_random_uuid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_password text := coalesce(p_password, '');
  v_full_name text := trim(coalesce(p_full_name, ''));
begin
  if v_email = '' or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '请输入正确邮箱' using errcode = '22023';
  end if;

  if length(v_password) < 6 then
    raise exception '密码至少6位' using errcode = '22023';
  end if;

  if v_full_name = '' then
    raise exception '请输入员工姓名' using errcode = '22023';
  end if;

  if exists (
    select 1
    from auth.users
    where lower(email) = v_email
      and deleted_at is null
  ) then
    raise exception '该邮箱已存在' using errcode = '23505';
  end if;

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    crypt(v_password, gen_salt('bf')),
    now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object('full_name', v_full_name, 'email_verified', true),
    now(),
    now()
  );

  insert into auth.identities (
    provider_id,
    user_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  )
  values (
    v_user_id::text,
    v_user_id,
    jsonb_build_object(
      'sub',
      v_user_id::text,
      'email',
      v_email,
      'email_verified',
      true,
      'phone_verified',
      false
    ),
    'email',
    now(),
    now(),
    now()
  );

  insert into public.profiles (id, full_name, role, active)
  values (v_user_id, v_full_name, 'employee', true);

  return v_user_id;
end;
$$;

create or replace function public.get_employee_accounts()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(item) order by item.created_at desc), '[]'::jsonb)
  from (
    select
      p.id::text,
      u.email,
      p.full_name,
      p.role::text,
      p.active,
      p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'employee'
      and u.deleted_at is null
    order by p.created_at desc
  ) item;
$$;

create or replace function public.update_cash_record(
  p_entry_id uuid,
  p_amount numeric,
  p_occurred_at timestamptz,
  p_notes text default null,
  p_plate_number text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.require_admin();
  v_entry public.cash_entries%rowtype;
  v_plate_number text := upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', '', 'g'));
begin
  if p_entry_id is null then
    raise exception '流水记录不存在' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception '金额必须大于0' using errcode = '22023';
  end if;

  if p_occurred_at is null then
    raise exception '请选择发生时间' using errcode = '22023';
  end if;

  select *
  into v_entry
  from public.cash_entries
  where id = p_entry_id
  for update;

  if not found then
    raise exception '流水记录不存在' using errcode = '22023';
  end if;

  if v_plate_number <> ''
    and v_plate_number !~ '^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$' then
    raise exception '车牌号格式不正确' using errcode = '22023';
  end if;

  update public.cash_entries
  set amount = round(p_amount, 2),
      occurred_at = p_occurred_at,
      notes = nullif(trim(coalesce(p_notes, '')), '')
  where id = v_entry.id;

  if v_entry.source_table = 'inspections' and v_entry.source_id is not null then
    update public.inspections
    set inspected_at = p_occurred_at,
        notes = nullif(trim(coalesce(p_notes, '')), ''),
        plate_number = case
          when v_plate_number <> '' then v_plate_number
          else plate_number
        end
    where id = v_entry.source_id;
  end if;

  return v_entry.id;
end;
$$;

create or replace function public.delete_cash_record(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.require_admin();
  v_entry public.cash_entries%rowtype;
  v_invoice_paths text[] := array[]::text[];
begin
  if p_entry_id is null then
    raise exception '流水记录不存在' using errcode = '22023';
  end if;

  select *
  into v_entry
  from public.cash_entries
  where id = p_entry_id
  for update;

  if not found then
    raise exception '流水记录不存在' using errcode = '22023';
  end if;

  if v_entry.source_table = 'inspections' and v_entry.source_id is not null then
    select array_remove(array_agg(invoice_image_path), null)
    into v_invoice_paths
    from public.inspections
    where id = v_entry.source_id;

    delete from public.cash_entries
    where reward_id in (
      select id
      from public.rewards
      where inspection_id = v_entry.source_id
    );

    delete from public.cash_entries
    where source_table = 'inspections'
      and source_id = v_entry.source_id;

    delete from public.inspections
    where id = v_entry.source_id;
  else
    delete from public.cash_entries
    where id = v_entry.id;
  end if;

  return jsonb_build_object(
    'invoice_image_paths',
    coalesce(to_jsonb(v_invoice_paths), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.register_employee_account(text, text, text) from public;
revoke execute on function public.get_employee_accounts() from public;
revoke execute on function public.update_cash_record(uuid, numeric, timestamptz, text, text) from public;
revoke execute on function public.delete_cash_record(uuid) from public;

grant execute on function public.register_employee_account(text, text, text) to authenticated;
grant execute on function public.get_employee_accounts() to authenticated;
grant execute on function public.update_cash_record(uuid, numeric, timestamptz, text, text) to authenticated;
grant execute on function public.delete_cash_record(uuid) to authenticated;

notify pgrst, 'reload schema';
