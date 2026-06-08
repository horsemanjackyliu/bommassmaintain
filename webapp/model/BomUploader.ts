import type { BomGroup, UploadResult } from "./types";

const SERVICE_URL = "/sap/opu/odata/sap/API_MAINTENANCEBOM";

async function fetchCsrfToken(): Promise<string> {
  const res = await fetch(`${SERVICE_URL}/BOMHeader?$top=0`, {
    method: "GET",
    headers: { "x-csrf-token": "Fetch", "Accept": "application/json" },
    credentials: "include"
  });
  const token = res.headers.get("x-csrf-token");
  if (!token) throw new Error("Could not retrieve CSRF token from SAP. Check your S/4HANA connection.");
  return token;
}

function buildBatchBody(groups: BomGroup[], batchBoundary: string): string {
  const lines: string[] = [];

  groups.forEach((group, idx) => {
    const csId = `changeset_${idx}`;
    lines.push(`--${batchBoundary}`);
    lines.push(`Content-Type: multipart/mixed; boundary=${csId}`);
    lines.push("");
    lines.push(`--${csId}`);
    lines.push("Content-Type: application/http");
    lines.push("Content-Transfer-Encoding: binary");
    lines.push("");
    lines.push("POST BOMHeader HTTP/1.1");
    lines.push("Content-Type: application/json;charset=utf-8");
    lines.push("Accept: application/json");
    lines.push("");

    const payload = {
      ...group.header,
      to_MaintBillOfMaterialItem: group.items.map(item => ({
        BillOfMaterialComponent: item.BillOfMaterialComponent,
        BillOfMaterialItemQuantity: item.BillOfMaterialItemQuantity.toString(),
        BillOfMaterialItemUnit: item.BillOfMaterialItemUnit,
        BillOfMaterialItemCategory: item.BillOfMaterialItemCategory,
        ...(item.BOMItemDescription ? { BOMItemDescription: item.BOMItemDescription } : {})
      }))
    };

    lines.push(JSON.stringify(payload));
    lines.push(`--${csId}--`);
  });

  lines.push(`--${batchBoundary}--`);
  return lines.join("\r\n");
}

function parseBatchResponse(responseText: string, groups: BomGroup[]): UploadResult[] {
  const results: UploadResult[] = [];

  // Split on change set response boundaries — each 2xx is success, 4xx/5xx is failure
  const changeSetBlocks = responseText.split(/--changeset_\d+--/).filter(b => b.includes("HTTP/1.1"));

  groups.forEach((group, idx) => {
    const block = changeSetBlocks[idx] ?? "";
    const statusMatch = block.match(/HTTP\/1\.1\s+(\d{3})/);
    const statusCode = statusMatch ? parseInt(statusMatch[1]) : 0;
    const success = statusCode >= 200 && statusCode < 300;

    let message = success ? "Created successfully" : "Unknown error";
    if (!success) {
      const jsonMatch = block.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const body = JSON.parse(jsonMatch[0]) as { error?: { message?: { value?: string } | string } };
          const errMsg = body?.error?.message;
          if (typeof errMsg === "string") {
            message = errMsg;
          } else if (errMsg && typeof errMsg === "object" && errMsg.value) {
            message = errMsg.value;
          }
        } catch {
          // leave default message
        }
      }
    }

    results.push({ group, success, message });
  });

  return results;
}

export async function uploadBoms(groups: BomGroup[]): Promise<UploadResult[]> {
  if (groups.length === 0) return [];
  const csrfToken = await fetchCsrfToken();
  const batchBoundary = `batch_${new Date().getTime()}`;
  const body = buildBatchBody(groups, batchBoundary);

  const res = await fetch(`${SERVICE_URL}/$batch`, {
    method: "POST",
    headers: {
      "Content-Type": `multipart/mixed; boundary=${batchBoundary}`,
      "Accept": "multipart/mixed",
      "x-csrf-token": csrfToken
    },
    credentials: "include",
    body
  });

  if (!res.ok && res.status !== 202) {
    throw new Error(`$batch request failed: ${res.status} ${res.statusText}`);
  }

  const responseText = await res.text();
  return parseBatchResponse(responseText, groups);
}
