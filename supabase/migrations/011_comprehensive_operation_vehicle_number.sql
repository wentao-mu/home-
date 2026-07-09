drop function if exists public.record_inspection(public.inspection_kind, text, text, text, text, boolean);
drop function if exists public.record_inspection(public.inspection_kind, text, text, text, text, boolean, text);

create or replace function public.record_inspection(
  p_kind public.inspection_kind,
  p_plate_number text,
  p_reward_recipient_name text default null,
  p_notes text default null,
  p_invoice_image_path text default null,
  p_include_comprehensive boolean default false,
  p_operation_vehicle_number text default null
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
  v_operation_vehicle_number text := nullif(trim(coalesce(p_operation_vehicle_number, '')), '');
  v_notes text := nullif(trim(p_notes), '');
  v_comprehensive_notes text;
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

  if coalesce(p_include_comprehensive, false) and v_operation_vehicle_number is null then
    raise exception '请输入社会运营车辆号码' using errcode = '22023';
  end if;

  if v_operation_vehicle_number is not null and length(v_operation_vehicle_number) > 50 then
    raise exception '社会运营车辆号码不能超过50个字' using errcode = '22023';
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

  v_comprehensive_notes := case
    when coalesce(p_include_comprehensive, false) then
      concat_ws(E'\n', v_notes, concat('社会运营车辆号码：', v_operation_vehicle_number))
    else
      v_notes
    end;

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
    v_comprehensive_notes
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
    v_comprehensive_notes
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
      v_comprehensive_notes
    );
  end if;

  return v_inspection_id;
end;
$$;

revoke execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean, text) from public;
revoke execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean, text) from anon;
grant execute on function public.record_inspection(public.inspection_kind, text, text, text, text, boolean, text) to authenticated;

notify pgrst, 'reload schema';
