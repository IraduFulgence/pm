import writeExcelFile, { type CellObject, type Row } from "write-excel-file/browser";
import type { Cell, Kind, ReportFile, Table } from "./reportFile";
import { parseDate } from "./utils";

const HEADER = { fontWeight: "bold", textColor: "#ffffff", backgroundColor: "#4f46e5", alignVertical: "center", height: 20 } as const;

/** Numbers and dates stay numbers and dates, so they can be sorted, filtered and summed. */
function cell(value: Cell, kind: Kind): CellObject | null {
  if (value === null || value === "") return null;
  if (typeof value === "string") {
    if (kind !== "date") return { value, type: String };
    const d = parseDate(value)!;
    // The file stores dates in UTC; without this, zones ahead of it would show the day before
    return { value: new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), type: Date, format: "dd mmm yyyy", align: "left" };
  }
  if (kind === "percent") return { value: value / 100, type: Number, format: "0%" };
  return { value, type: Number, format: { hours: "#,##0.0", money: "#,##0.00", number: "#,##0" }[kind as string] };
}

const isText = (kind: Kind) => kind === "text" || kind === "date";

function tableSheet(table: Table, currency: string) {
  const header: Row = table.columns.map((c) => ({
    value: c.kind === "money" ? `${c.label} (${currency})` : c.label,
    type: String,
    align: isText(c.kind) ? "left" : "right",
    ...HEADER,
  }));
  return {
    sheet: table.title,
    data: [header, ...table.rows.map((row) => row.map((value, i) => cell(value, table.columns[i]!.kind)))],
    columns: table.columns.map((c) => ({ width: c.width + 3 })),
    stickyRowsCount: 1,
    ...(table.rows.length && { autoFilter: { from: { row: 1, column: 1 }, to: { row: table.rows.length + 1, column: table.columns.length } } }),
    orientation: "landscape" as const,
  };
}

/** One workbook: a summary sheet, then a sheet per table. */
export async function downloadExcel(file: ReportFile) {
  const bold = (value: string): CellObject => ({ value, type: String, fontWeight: "bold" });
  const summary: Row[] = [
    [{ value: file.title, type: String, fontWeight: "bold", fontSize: 16, height: 26 }],
    [],
    ...file.facts.map(([label, value]): Row => [bold(label), { value, type: String }]),
    [],
    ...file.summary.map(([label, value, kind]): Row => [bold(label), { ...(cell(value, kind) ?? { value: "–", type: String }), align: "left" } as CellObject]),
    [],
    ...file.tables.filter((t) => t.note).map((t): Row => [bold(t.title), { value: t.note!, type: String }]),
  ];
  await writeExcelFile([{ sheet: "Summary", data: summary, columns: [{ width: 22 }, { width: 60 }] }, ...file.tables.map((t) => tableSheet(t, file.currency))]).toFile(`${file.name}.xlsx`);
}
