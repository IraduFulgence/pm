import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { cellText, type ReportFile } from "./reportFile";

const MARGIN = 14;
const INK = "#111827";
const MUTED = "#6b7280";
const ACCENT = "#4f46e5";

/** The fonts built into PDF have no č, ć, ł or €, so the app's own font goes into the file. */
async function addFont(doc: jsPDF, file: string, style: "normal" | "bold") {
  const res = await fetch(`/fonts/${file}`);
  if (!res.ok) throw new Error(`Couldn't load ${file}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  doc.addFileToVFS(file, btoa(binary));
  doc.addFont(file, "Geist", style);
}

export async function downloadPdf(file: ReportFile) {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", compress: true });
  await Promise.all([addFont(doc, "Geist-Regular.ttf", "normal"), addFont(doc, "Geist-SemiBold.ttf", "bold")]);
  const width = doc.internal.pageSize.getWidth() - 2 * MARGIN;
  const bottom = doc.internal.pageSize.getHeight() - MARGIN;
  const write = (text: string, x: number, y: number, size: number, color: string, style: "normal" | "bold" = "normal") =>
    doc.setFont("Geist", style).setFontSize(size).setTextColor(color).text(text.replace(/\s/g, " "), x, y);
  doc.setProperties({ title: file.title });

  write(file.title, MARGIN, 20, 18, INK, "bold");
  let y = 28;
  for (const [label, value] of file.facts) {
    write(label, MARGIN, y, 9, MUTED);
    write(value, MARGIN + 28, y, 9, INK);
    y += 5;
  }

  // Key figures in one row
  y += 4;
  const step = width / file.summary.length;
  file.summary.forEach(([label, value, kind], i) => {
    const x = MARGIN + i * step;
    doc.setDrawColor("#e3e6eb").roundedRect(x, y, step - 4, 18, 2, 2);
    write(label, x + 4, y + 6, 8, MUTED);
    write(cellText(value, kind, file.currency), x + 4, y + 14, 14, INK, "bold");
  });
  y += 30;

  for (const table of file.tables) {
    // Keep a heading together with the first rows below it
    if (y > bottom - 35) {
      doc.addPage();
      y = 20;
    }
    write(table.title, MARGIN, y, 12, INK, "bold");
    if (table.note) write(table.note, MARGIN, y + 5, 8, MUTED);
    const chars = table.columns.reduce((total, c) => total + c.width, 0);
    autoTable(doc, {
      startY: y + (table.note ? 8 : 4),
      margin: { left: MARGIN, right: MARGIN, top: 16, bottom: 16 },
      head: [table.columns.map((c) => c.label)],
      body: table.rows.length
        ? table.rows.map((row) => row.map((value, i) => cellText(value, table.columns[i]!.kind, file.currency).replace(/\s/g, " ")))
        : [[{ content: "Nothing to show.", colSpan: table.columns.length }]],
      theme: "plain",
      rowPageBreak: "avoid",
      styles: { font: "Geist", fontSize: 8, cellPadding: 1.8, textColor: INK, lineColor: "#e3e6eb", lineWidth: { bottom: 0.1 }, overflow: "linebreak" },
      headStyles: { fontStyle: "bold", textColor: "#ffffff", fillColor: ACCENT },
      columnStyles: Object.fromEntries(table.columns.map((c, i) => [i, { cellWidth: (c.width / chars) * width }])),
      didParseCell: ({ section, column, cell }) => {
        const kind = table.columns[column.index]?.kind;
        if ((section === "head" || table.rows.length) && kind !== "text" && kind !== "date") cell.styles.halign = "right";
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    write(file.title, MARGIN, bottom + 6, 8, MUTED);
    doc.text(`Page ${page} of ${pages}`, MARGIN + width, bottom + 6, { align: "right" });
  }
  await doc.save(`${file.name}.pdf`, { returnPromise: true });
}
