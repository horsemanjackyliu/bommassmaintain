import { REQUIRED_COLUMNS } from "./BomParser";
import type { BomRow, FileValidationResult, RowValidationIssue } from "./types";

const MAX_LENGTHS: Partial<Record<keyof BomRow, number>> = {
  TechnicalObject: 40,
  Plant: 4,
  BOMCategory: 1,
  BOMUsage: 1,
  Component: 40,
  Unit: 3,
  ItemCategory: 1,
  ItemDescription: 40
};

export function validateFile(
  filename: string,
  headerColumns: string[],
  rowCount: number
): FileValidationResult {
  const errors: string[] = [];
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext !== "xlsx" && ext !== "xls") {
    errors.push("File must be .xlsx or .xls");
  }
  const missing = REQUIRED_COLUMNS.filter(col => !headerColumns.includes(col));
  if (missing.length > 0) {
    errors.push(`Missing required columns: ${missing.join(", ")}`);
  }
  if (rowCount === 0) {
    errors.push("File contains no data rows");
  }
  return { valid: errors.length === 0, errors };
}

export function validateRows(rows: BomRow[]): RowValidationIssue[] {
  const issues: RowValidationIssue[] = [];

  for (const row of rows) {
    const rn = row._rowNumber;

    // Required fields blank
    for (const field of REQUIRED_COLUMNS) {
      const val = row[field as keyof BomRow];
      if (!val || String(val).trim() === "") {
        issues.push({ rowNumber: rn, field, severity: "error", message: `${field} is required` });
      }
    }

    // Quantity must be a positive number
    const qty = parseFloat(row.Quantity);
    if (isNaN(qty) || qty <= 0) {
      issues.push({ rowNumber: rn, field: "Quantity", severity: "error", message: "Quantity must be a positive number" });
    } else {
      const qtyStr = row.Quantity.replace(",", ".");
      const parts = qtyStr.split(".");
      if (parts[0].length > 10 || (parts[1] ?? "").length > 3) {
        issues.push({ rowNumber: rn, field: "Quantity", severity: "error", message: "Quantity exceeds max precision (13 digits, 3 decimal places)" });
      }
    }

    // ValidFrom date
    if (row.ValidFrom) {
      const d = new Date(row.ValidFrom);
      if (isNaN(d.getTime())) {
        issues.push({ rowNumber: rn, field: "ValidFrom", severity: "error", message: "ValidFrom must be a valid date (YYYY-MM-DD)" });
      }
    }

    // Field length warnings
    for (const [field, maxLen] of Object.entries(MAX_LENGTHS) as [keyof BomRow, number][]) {
      const val = row[field];
      if (val && String(val).length > maxLen) {
        issues.push({ rowNumber: rn, field, severity: "warning", message: `${field} exceeds max length of ${maxLen}` });
      }
    }
  }

  return issues;
}

export function hasErrors(issues: RowValidationIssue[]): boolean {
  return issues.some(i => i.severity === "error");
}
