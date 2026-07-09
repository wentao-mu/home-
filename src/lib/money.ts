const EMPTY_AMOUNT = "0.00";

export function formatRmb(amount: string | null | undefined) {
  const raw = (amount || EMPTY_AMOUNT).trim().replace(/,/g, "");
  const sign = raw.startsWith("-") ? "-" : "";
  const unsigned = sign ? raw.slice(1) : raw;
  const [integerRaw, decimalRaw = "00"] = unsigned.split(".");
  const integer = integerRaw.replace(/^0+(?=\d)/, "") || "0";
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimal = `${decimalRaw}00`.slice(0, 2);

  return `${sign}¥${grouped}.${decimal}`;
}

export function formatCompactRmb(amount: string | null | undefined) {
  const full = formatRmb(amount);
  return full.endsWith(".00") ? full.slice(0, -3) : full;
}

export function normalizeAmountInput(value: FormDataEntryValue | null) {
  const raw = String(value ?? "")
    .trim()
    .replace(/[¥￥,\s]/g, "");

  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw)) {
    return null;
  }

  return raw.includes(".") ? raw : `${raw}.00`;
}
