import * as ExcelJS from "exceljs";
import type { BomRow, BomGroup, BomItem } from "./types";

export const REQUIRED_COLUMNS = [
  "TechnicalObject", "Plant", "BOMCategory", "BOMUsage",
  "Component", "Quantity", "Unit"
] as const;

export const ALL_COLUMNS = [
  ...REQUIRED_COLUMNS, "ValidFrom", "ItemCategory", "ItemDescription"
] as const;

export async function parseWorkbook(file: File): Promise<BomRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("No worksheet found in file");

  // First row is the header
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber - 1] = String(cell.value ?? "").trim();
  });

  const rows: BomRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return; // skip header
    const get = (colName: string): string => {
      const idx = headers.indexOf(colName);
      if (idx < 0) return "";
      const cell = row.getCell(idx + 1);
      const val = cell.value;
      if (val === null || val === undefined) return "";
      if (val instanceof Date) {
        return val.toISOString().slice(0, 10);
      }
      if (typeof val === "object" && "result" in val) {
        // formula cell
        return String((val as ExcelJS.CellFormulaValue).result ?? "").trim();
      }
      return String(val).trim();
    };

    rows.push({
      TechnicalObject: get("TechnicalObject"),
      Plant: get("Plant"),
      BOMCategory: get("BOMCategory"),
      BOMUsage: get("BOMUsage"),
      ValidFrom: get("ValidFrom") || undefined,
      Component: get("Component"),
      Quantity: get("Quantity"),
      Unit: get("Unit"),
      ItemCategory: get("ItemCategory") || undefined,
      ItemDescription: get("ItemDescription") || undefined,
      _rowNumber: rowNumber
    });
  });

  return rows;
}

export function getHeaderColumns(file: File): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buffer = e.target!.result as ArrayBuffer;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);
        const ws = wb.worksheets[0];
        const headers: string[] = [];
        if (ws) {
          ws.getRow(1).eachCell({ includeEmpty: false }, (cell) => {
            headers.push(String(cell.value ?? "").trim());
          });
        }
        resolve(headers);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

export function groupRows(rows: BomRow[]): BomGroup[] {
  const map = new Map<string, BomGroup>();
  for (const row of rows) {
    const key = `${row.TechnicalObject}|${row.Plant}|${row.BOMCategory}|${row.BOMUsage}`;
    if (!map.has(key)) {
      map.set(key, {
        header: {
          TechnicalObject: row.TechnicalObject,
          Plant: row.Plant,
          BillOfMaterialCategory: row.BOMCategory,
          BillOfMaterialVariantUsage: row.BOMUsage,
          HeaderValidityStartDate: row.ValidFrom
        },
        items: [],
        rowNumbers: []
      });
    }
    const group = map.get(key)!;
    const item: BomItem = {
      BillOfMaterialComponent: row.Component,
      BillOfMaterialItemQuantity: parseFloat(row.Quantity),
      BillOfMaterialItemUnit: row.Unit,
      BillOfMaterialItemCategory: row.ItemCategory ?? "L",
      BOMItemDescription: row.ItemDescription,
      _rowNumber: row._rowNumber
    };
    group.items.push(item);
    group.rowNumbers.push(row._rowNumber);
  }
  return Array.from(map.values());
}
