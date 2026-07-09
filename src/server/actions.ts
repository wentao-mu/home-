"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { normalizeAmountInput } from "@/lib/money";
import { getLocalProfile, signOutLocal } from "@/lib/local/auth";
import {
  deleteLocalCashRecord,
  recordLocalExpense,
  recordLocalInspection,
  registerLocalEmployee,
  removeLocalInvoiceImages,
  saveLocalInvoiceImage,
  updateLocalCashRecord
} from "@/lib/local/service";
import {
  isValidPlateNumber,
  normalizePlateNumber,
  PLATE_NUMBER_HINT
} from "@/lib/plate";
import { isLocalDesktopMode } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/server";
import type { InspectionKind } from "@/types/app";

const inspectionKinds: InspectionKind[] = [
  "fee_600",
  "fee_400",
  "fee_180",
  "fee_150"
];

const invoiceImageBucket = "invoice-images";
const maxInvoiceImageSize = 8 * 1024 * 1024;
const invoiceImageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif"
};

function cleanText(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : null;
}

function cleanPlateNumber(value: FormDataEntryValue | null) {
  const plateNumber = normalizePlateNumber(value);
  return plateNumber.length > 0 ? plateNumber : null;
}

function nextPath(formData: FormData, fallback = "/") {
  const path = String(formData.get("next") || fallback);
  return path.startsWith("/") ? path : fallback;
}

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    "size" in value &&
    "type" in value &&
    "name" in value
  );
}

function getInvoiceImageExtension(file: File) {
  const mimeType = file.type.toLowerCase();
  const mimeExtension = invoiceImageExtensions[mimeType];

  if (mimeExtension) {
    return mimeExtension;
  }

  const nameExtension = file.name.split(".").pop()?.toLowerCase();
  return nameExtension &&
    Object.values(invoiceImageExtensions).includes(nameExtension)
    ? nameExtension
    : null;
}

function cleanDateTime(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  if (!text) {
    return null;
  }

  const withTimezone =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)
      ? `${text}:00+08:00`
      : text;
  const date = new Date(withTimezone);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function redirectWithStatus(
  path: string,
  status: "saved" | "error",
  message?: string
): never {
  const params = new URLSearchParams({ status });
  if (message) {
    params.set("message", message);
  }

  redirect(`${path}?${params.toString()}`);
}

export async function recordInspectionAction(formData: FormData) {
  const kind = String(formData.get("kind")) as InspectionKind;
  const path = nextPath(formData);
  const plateNumber = cleanPlateNumber(formData.get("plate_number"));
  const includeComprehensive = formData.get("include_comprehensive") === "on";
  const operationVehicleNumber = cleanText(
    formData.get("operation_vehicle_number")
  );

  if (!inspectionKinds.includes(kind)) {
    redirectWithStatus(path, "error", "检测类型不正确");
  }

  if (!plateNumber) {
    redirectWithStatus(path, "error", "请输入车牌号");
  }

  if (!isValidPlateNumber(plateNumber)) {
    redirectWithStatus(path, "error", PLATE_NUMBER_HINT);
  }

  if (includeComprehensive && !operationVehicleNumber) {
    redirectWithStatus(path, "error", "请输入社会运营车辆号码");
  }

  if (operationVehicleNumber && operationVehicleNumber.length > 50) {
    redirectWithStatus(path, "error", "社会运营车辆号码不能超过50个字");
  }

  const invoiceImage = formData.get("invoice_image");

  if (!isUploadedFile(invoiceImage) || invoiceImage.size === 0) {
    redirectWithStatus(path, "error", "请上传专票图片");
  }

  if (invoiceImage.size > maxInvoiceImageSize) {
    redirectWithStatus(path, "error", "专票图片不能超过 8MB");
  }

  const invoiceImageExtension = getInvoiceImageExtension(invoiceImage);

  if (!invoiceImageExtension) {
    redirectWithStatus(path, "error", "专票图片仅支持 JPG、PNG、WEBP、HEIC");
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirectWithStatus(path, "error", "请先登录");
    }

    const invoiceImagePath = await saveLocalInvoiceImage(
      invoiceImage,
      profile.id,
      invoiceImageExtension
    );

    try {
      recordLocalInspection({
        kind,
        plateNumber,
        invoiceImagePath,
        includeComprehensive,
        operationVehicleNumber,
        notes: cleanText(formData.get("notes")),
        profile
      });
    } catch (error) {
      removeLocalInvoiceImages([invoiceImagePath]);
      redirectWithStatus(
        path,
        "error",
        error instanceof Error ? error.message : "录入失败"
      );
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/records");
    redirectWithStatus(path, "saved");
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirectWithStatus(path, "error", "请先登录");
  }

  const invoiceImagePath = `${user.id}/${new Date()
    .toISOString()
    .slice(0, 10)}/${randomUUID()}.${invoiceImageExtension}`;
  const { error: uploadError } = await supabase.storage
    .from(invoiceImageBucket)
    .upload(invoiceImagePath, invoiceImage, {
      contentType: invoiceImage.type || `image/${invoiceImageExtension}`,
      upsert: false
    });

  if (uploadError) {
    redirectWithStatus(path, "error", uploadError.message);
  }

  const { error } = await supabase.rpc("record_inspection", {
    p_kind: kind,
    p_plate_number: plateNumber,
    p_reward_recipient_name: null,
    p_notes: cleanText(formData.get("notes")),
    p_invoice_image_path: invoiceImagePath,
    p_include_comprehensive: includeComprehensive,
    p_operation_vehicle_number: operationVehicleNumber
  });

  if (error) {
    await supabase.storage.from(invoiceImageBucket).remove([invoiceImagePath]);
    redirectWithStatus(path, "error", error.message);
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/records");
  redirectWithStatus(path, "saved");
}

export async function recordExpenseAction(formData: FormData) {
  const path = nextPath(formData);
  const amount = normalizeAmountInput(formData.get("amount"));

  if (!amount) {
    redirectWithStatus(path, "error", "请输入正确金额，最多两位小数");
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirectWithStatus(path, "error", "请先登录");
    }

    try {
      recordLocalExpense({
        categoryCode: cleanText(formData.get("category_code")),
        amount,
        notes: cleanText(formData.get("notes")),
        profile
      });
    } catch (error) {
      redirectWithStatus(
        path,
        "error",
        error instanceof Error ? error.message : "记录支出失败"
      );
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/expenses");
    revalidatePath("/records");
    redirectWithStatus(path, "saved");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_cash_expense", {
    p_category_code: cleanText(formData.get("category_code")),
    p_amount: amount,
    p_notes: cleanText(formData.get("notes"))
  });

  if (error) {
    redirectWithStatus(path, "error", error.message);
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/expenses");
  revalidatePath("/records");
  redirectWithStatus(path, "saved");
}

export async function registerEmployeeAction(formData: FormData) {
  const path = nextPath(formData, "/settings");
  const email = cleanText(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const fullName = cleanText(formData.get("full_name"));

  if (!email) {
    redirectWithStatus(path, "error", "请输入邮箱");
  }

  if (!fullName) {
    redirectWithStatus(path, "error", "请输入员工姓名");
  }

  if (password.length < 6) {
    redirectWithStatus(path, "error", "密码至少6位");
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirectWithStatus(path, "error", "请先登录");
    }

    try {
      registerLocalEmployee({
        email,
        password,
        fullName,
        profile
      });
    } catch (error) {
      redirectWithStatus(
        path,
        "error",
        error instanceof Error ? error.message : "注册员工失败"
      );
    }

    revalidatePath("/settings");
    redirectWithStatus(path, "saved");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("register_employee_account", {
    p_email: email,
    p_password: password,
    p_full_name: fullName
  });

  if (error) {
    redirectWithStatus(path, "error", error.message);
  }

  revalidatePath("/settings");
  redirectWithStatus(path, "saved");
}

export async function updateCashRecordAction(formData: FormData) {
  const path = nextPath(formData, "/settings");
  const recordId = cleanText(formData.get("record_id"));
  const amount = normalizeAmountInput(formData.get("amount"));
  const occurredAt = cleanDateTime(formData.get("occurred_at"));
  const plateNumber = cleanPlateNumber(formData.get("plate_number"));

  if (!recordId) {
    redirectWithStatus(path, "error", "流水记录不存在");
  }

  if (!amount) {
    redirectWithStatus(path, "error", "请输入正确金额，最多两位小数");
  }

  if (!occurredAt) {
    redirectWithStatus(path, "error", "请选择正确发生时间");
  }

  if (plateNumber && !isValidPlateNumber(plateNumber)) {
    redirectWithStatus(path, "error", PLATE_NUMBER_HINT);
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirectWithStatus(path, "error", "请先登录");
    }

    try {
      updateLocalCashRecord({
        recordId,
        amount,
        occurredAt,
        notes: cleanText(formData.get("notes")),
        plateNumber,
        profile
      });
    } catch (error) {
      redirectWithStatus(
        path,
        "error",
        error instanceof Error ? error.message : "保存修改失败"
      );
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/expenses");
    revalidatePath("/records");
    revalidatePath("/settings");
    redirectWithStatus(path, "saved");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_cash_record", {
    p_entry_id: recordId,
    p_amount: amount,
    p_occurred_at: occurredAt,
    p_notes: cleanText(formData.get("notes")),
    p_plate_number: plateNumber
  });

  if (error) {
    redirectWithStatus(path, "error", error.message);
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/expenses");
  revalidatePath("/records");
  revalidatePath("/settings");
  redirectWithStatus(path, "saved");
}

export async function deleteCashRecordAction(formData: FormData) {
  const path = nextPath(formData, "/settings");
  const recordId = cleanText(formData.get("record_id"));

  if (!recordId) {
    redirectWithStatus(path, "error", "流水记录不存在");
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirectWithStatus(path, "error", "请先登录");
    }

    try {
      deleteLocalCashRecord({ recordId, profile });
    } catch (error) {
      redirectWithStatus(
        path,
        "error",
        error instanceof Error ? error.message : "删除记录失败"
      );
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/expenses");
    revalidatePath("/records");
    revalidatePath("/settings");
    redirectWithStatus(path, "saved");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_cash_record", {
    p_entry_id: recordId
  });

  if (error) {
    redirectWithStatus(path, "error", error.message);
  }

  const invoiceImagePaths = Array.isArray(data?.invoice_image_paths)
    ? data.invoice_image_paths.filter(
        (pathValue: unknown): pathValue is string =>
          typeof pathValue === "string" && pathValue.length > 0
      )
    : [];

  if (invoiceImagePaths.length > 0) {
    await supabase.storage.from(invoiceImageBucket).remove(invoiceImagePaths);
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/expenses");
  revalidatePath("/records");
  revalidatePath("/settings");
  redirectWithStatus(path, "saved");
}

export async function signOutAction() {
  if (isLocalDesktopMode()) {
    await signOutLocal();
    redirect("/login");
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
