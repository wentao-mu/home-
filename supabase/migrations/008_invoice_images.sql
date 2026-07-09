insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'invoice-images',
  'invoice-images',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists invoice_images_insert_own on storage.objects;
drop policy if exists invoice_images_select_own on storage.objects;
drop policy if exists invoice_images_delete_own on storage.objects;

create policy invoice_images_insert_own
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'invoice-images'
  and name like (auth.uid()::text || '/%')
);

create policy invoice_images_select_own
on storage.objects for select
to authenticated
using (
  bucket_id = 'invoice-images'
  and name like (auth.uid()::text || '/%')
);

create policy invoice_images_delete_own
on storage.objects for delete
to authenticated
using (
  bucket_id = 'invoice-images'
  and name like (auth.uid()::text || '/%')
);

alter table public.inspections
  add column if not exists invoice_image_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'inspections_invoice_image_path_nonempty'
      and conrelid = 'public.inspections'::regclass
  ) then
    alter table public.inspections
      add constraint inspections_invoice_image_path_nonempty
      check (
        invoice_image_path is null
        or length(trim(invoice_image_path)) > 0
      );
  end if;
end $$;

drop function if exists public.record_inspection(public.inspection_kind, text, text, text);
drop function if exists public.record_inspection(public.inspection_kind, text, text, text, text);

create or replace function public.record_inspection(
  p_kind public.inspection_kind,
  p_plate_number text,
  p_reward_recipient_name text default null,
  p_notes text default null,
  p_invoice_image_path text default null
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
  v_invoice_image_path text := nullif(trim(coalesce(p_invoice_image_path, '')), '');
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
    nullif(trim(p_notes), '')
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

grant execute on function public.record_inspection(public.inspection_kind, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
