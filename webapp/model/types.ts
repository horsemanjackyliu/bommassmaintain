export interface BomRow {
  TechnicalObject: string;
  Plant: string;
  BOMCategory: string;
  BOMUsage: string;
  ValidFrom?: string;
  Component: string;
  Quantity: string;
  Unit: string;
  ItemCategory?: string;
  ItemDescription?: string;
  _rowNumber: number;
}

export interface BomItem {
  BillOfMaterialComponent: string;
  BillOfMaterialItemQuantity: number;
  BillOfMaterialItemUnit: string;
  BillOfMaterialItemCategory: string;
  BOMItemDescription?: string;
  _rowNumber: number;
}

export interface BomGroup {
  header: {
    TechnicalObject: string;
    Plant: string;
    BillOfMaterialCategory: string;
    BillOfMaterialVariantUsage: string;
    HeaderValidityStartDate?: string;
  };
  items: BomItem[];
  rowNumbers: number[];
}

export type ValidationSeverity = "error" | "warning";

export interface RowValidationIssue {
  rowNumber: number;
  field: string;
  severity: ValidationSeverity;
  message: string;
}

export interface FileValidationResult {
  valid: boolean;
  errors: string[];
}

export interface UploadResult {
  group: BomGroup;
  success: boolean;
  message: string;
}
