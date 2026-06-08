import * as ExcelJS from "exceljs";

const COLUMNS = [
  "TechnicalObject", "Plant", "BOMCategory", "BOMUsage", "ValidFrom",
  "Component", "Quantity", "Unit", "ItemCategory", "ItemDescription"
];

const EXAMPLE_ROWS = [
  ["MAT-001", "1000", "M", "1", "2026-01-01", "COMP-A", "2", "EA", "L", "Component A"],
  ["MAT-001", "1000", "M", "1", "2026-01-01", "COMP-B", "5", "KG", "L", "Component B"],
  ["MAT-002", "2000", "M", "1", "", "COMP-C", "1", "PC", "L", "Component C"]
];

export async function downloadTemplate(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BOM Upload");

  // Header row
  ws.addRow(COLUMNS);
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true };
  headerRow.commit();

  // Example rows in grey italic
  for (const rowData of EXAMPLE_ROWS) {
    const row = ws.addRow(rowData);
    row.font = { italic: true, color: { argb: "FF888888" } };
    row.commit();
  }

  // Column widths
  ws.columns = COLUMNS.map(col => ({
    header: col,
    key: col,
    width: Math.max(col.length + 4, 18)
  }));

  // Trigger browser download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "BOM_Upload_Template.xlsx";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
