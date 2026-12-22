// Import players from Excel (.xlsx), CSV or pasted spreadsheet rows into /kelola.
// Files are read in the browser only; nothing is uploaded.

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 1000;
/** Largest total unpacked size accepted for an .xlsx file (zip-bomb guard). */
const MAX_UNPACKED_BYTES = 20 * 1024 * 1024;

export type ImportField = "name" | "region" | "age" | "ptm" | "division";

export type ImportRow = {
  /** Row number as shown in the spreadsheet (1-based). */
  row: number;
  name: string;
  region: string;
  age: string;
  ptm: string;
  division: string;
};

export type ParsedTable = { rows: ImportRow[]; hasHeader: boolean; tooManyRows: boolean };

const HEADERS: Record<ImportField, string[]> = {
  name: ["nama", "nama pemain", "nama peserta", "name", "player", "player name", "peserta", "pemain"],
  region: ["wilayah", "kota", "kota/kabupaten", "kota / kabupaten", "kabupaten", "daerah", "region", "city"],
  age: ["umur", "usia", "age"],
  ptm: ["ptm", "klub", "club", "ptm/klub", "ptm / klub", "ptm (klub)", "ptm (club)", "club name", "nama klub", "nama ptm"],
  division: ["divisi", "divisi (opsional)", "divisi(opsional)", "kelas", "kategori", "division", "division (optional)", "category", "class"],
};

const headerKey = (v: string) => v.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*\*$/, "");

function headerMap(cells: string[]): Partial<Record<ImportField, number>> | null {
  const map: Partial<Record<ImportField, number>> = {};
  cells.forEach((c, i) => {
    const k = headerKey(c);
    if (!k) return;
    for (const f of Object.keys(HEADERS) as ImportField[]) {
      if (map[f] === undefined && HEADERS[f].includes(k)) map[f] = i;
    }
  });
  return map.name !== undefined ? map : null;
}

const cellText = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return "";
  return String(v).replace(/\s+/g, " ").trim();
};

/** Turns raw table cells into import rows, using the header row when there is one. */
export function tableToRows(table: unknown[][]): ParsedTable {
  const numbered = table.map((cells, i) => ({ row: i + 1, cells: cells.map(cellText) }));
  const nonEmpty = numbered.filter((r) => r.cells.some((c) => c !== ""));
  if (nonEmpty.length === 0) return { rows: [], hasHeader: false, tooManyRows: false };
  const map = headerMap(nonEmpty[0].cells);
  const body = map ? nonEmpty.slice(1) : nonEmpty;
  const cols: Record<ImportField, number> = map
    ? { name: map.name ?? 0, region: map.region ?? -1, age: map.age ?? -1, ptm: map.ptm ?? -1, division: map.division ?? -1 }
    : { name: 0, region: 1, age: 2, ptm: 3, division: 4 };
  const tooManyRows = body.length > IMPORT_MAX_ROWS;
  const rows = body.slice(0, IMPORT_MAX_ROWS).map((r) => {
    const get = (i: number) => (i >= 0 ? r.cells[i] ?? "" : "");
    return { row: r.row, name: get(cols.name), region: get(cols.region), age: get(cols.age), ptm: get(cols.ptm), division: get(cols.division) };
  });
  return { rows, hasHeader: map !== null, tooManyRows };
}

/** Detects the delimiter of delimited text: tab, semicolon or comma. */
function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const counts: [string, number][] = ["\t", ";", ","].map((d) => [d, first.split(d).length - 1]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

/** Parses CSV / TSV text, honouring quoted fields and doubled quotes. */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const d = detectDelimiter(src);
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === d) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    out.push(row);
  }
  return out;
}

/** Reads the ZIP central directory and rejects archives that unpack to too much data. */
export function checkXlsxArchive(buf: ArrayBuffer): "ok" | "invalid" | "tooLarge" {
  const v = new DataView(buf);
  const len = v.byteLength;
  if (len < 22 || v.getUint32(0, true) !== 0x04034b50) return "invalid";
  let eocd = -1;
  for (let i = len - 22; i >= Math.max(0, len - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return "invalid";
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > len || v.getUint32(p, true) !== 0x02014b50) return "invalid";
    const flags = v.getUint16(p + 8, true);
    if (flags & 0x1) return "invalid"; // encrypted entries are not supported
    total += v.getUint32(p + 24, true);
    if (total > MAX_UNPACKED_BYTES) return "tooLarge";
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return "ok";
}

/**
 * Decodes CSV text: UTF-8 when valid, otherwise Windows-1252, which Excel on Windows often uses.
 */
export function decodeText(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

export type ReadResult = { ok: true; table: unknown[][] } | { ok: false; reason: "tooLarge" | "unreadable" | "unsupported" };

/** Reads an .xlsx or .csv file into raw rows. */
export async function readImportFile(file: File): Promise<ReadResult> {
  if (file.size > IMPORT_MAX_BYTES) return { ok: false, reason: "tooLarge" };
  const lower = file.name.toLowerCase();
  try {
    if (lower.endsWith(".csv") || lower.endsWith(".txt") || file.type === "text/csv") {
      return { ok: true, table: parseDelimited(decodeText(await file.arrayBuffer())) };
    }
    if (lower.endsWith(".xlsx")) {
      const buf = await file.arrayBuffer();
      const check = checkXlsxArchive(buf);
      if (check === "tooLarge") return { ok: false, reason: "tooLarge" };
      if (check === "invalid") return { ok: false, reason: "unreadable" };
      const { readSheet } = await import("read-excel-file/browser");
      const table = await readSheet(buf);
      return { ok: true, table };
    }
    return { ok: false, reason: "unsupported" };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}

/** Builds and downloads the Excel template with the given header and example rows. */
export async function downloadTemplate(headers: string[], examples: (string | number)[][], fileName: string): Promise<void> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  // Plain strings are written as text cells, never as formulas.
  const data = [
    headers.map((h) => ({ value: h, fontWeight: "bold" as const })),
    ...examples.map((r) => r.map((c) => (typeof c === "number" ? { value: c, type: Number } : { value: c, type: String }))),
  ];
  const blob = await writeXlsxFile(data, {
    sheet: "Pemain",
    columns: [{ width: 26 }, { width: 22 }, { width: 8 }, { width: 26 }, { width: 20 }],
  }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
