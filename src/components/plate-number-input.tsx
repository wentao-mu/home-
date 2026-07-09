"use client";

import { useState } from "react";

import {
  normalizePlateNumber,
  PLATE_NUMBER_HINT,
  PLATE_NUMBER_PATTERN
} from "@/lib/plate";
import { cn } from "@/lib/ui";

type PlateNumberInputProps = {
  name?: string;
  defaultValue?: string | null;
  className?: string;
  placeholder?: string;
  required?: boolean;
};

export function PlateNumberInput({
  name = "plate_number",
  defaultValue,
  className,
  placeholder = "例如 粤B12345",
  required = false
}: PlateNumberInputProps) {
  const [value, setValue] = useState(normalizePlateNumber(defaultValue ?? ""));

  return (
    <input
      name={name}
      value={value}
      onChange={(event) => setValue(normalizePlateNumber(event.target.value).slice(0, 8))}
      placeholder={placeholder}
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      maxLength={8}
      pattern={PLATE_NUMBER_PATTERN}
      title={PLATE_NUMBER_HINT}
      className={cn("uppercase", className)}
      required={required}
    />
  );
}
