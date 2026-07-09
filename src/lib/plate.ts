export const PLATE_NUMBER_PATTERN =
  "[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Za-z][A-Za-z0-9]{5,6}";

export const PLATE_NUMBER_HINT = "请输入规范车牌号，例如 粤B12345 或 粤BD12345";

const plateNumberRegex = new RegExp(`^${PLATE_NUMBER_PATTERN}$`);

export function normalizePlateNumber(value: FormDataEntryValue | string | null) {
  return String(value ?? "")
    .trim()
    .replace(/\s/g, "")
    .toUpperCase();
}

export function isValidPlateNumber(value: string | null | undefined) {
  return plateNumberRegex.test(value ?? "");
}
