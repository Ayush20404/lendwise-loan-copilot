import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const output = resolve(dirname(fileURLToPath(import.meta.url)), "synthetic-business-bank-statement.pdf");
const linesByPage = [
  [
    "Synthetic SME Business Bank Statement",
    "TRAINING SAMPLE ONLY - FICTIONAL DATA",
    "",
    "Business: Northstar Components Ltd",
    "Account ending: 4821",
    "Statement period: 01 Oct - 31 Dec 2025",
    "Currency: Indian Rupees (INR)",
    "",
    "Opening balance: INR 1,250,000",
    "15 Oct | Customer invoice settlement | Credit INR 850,000",
    "03 Nov | Customer invoice settlement | Credit INR 920,000",
    "05 Dec | Customer invoice settlement | Credit INR 780,000",
    "22 Oct | Raw material supplier | Debit INR 400,000",
    "18 Nov | Payroll | Debit INR 850,000",
    "12 Dec | Equipment supplier | Debit INR 700,000",
    "28 Dec | Utilities | Debit INR 150,000",
    "31 Dec | Bank service fee | Debit INR 6,000",
    "Closing balance: INR 1,694,000"
  ],
  [
    "Statement notes",
    "TRAINING SAMPLE ONLY - FICTIONAL DATA",
    "",
    "All names, dates, and balances in this sample are invented.",
    "The listed credits are fictional customer invoice payments.",
    "The closing balance is provided for document search practice.",
    "No real account or customer information is included."
  ]
];

function pdfString(value) {
  return `(${value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)")})`;
}

function pageStream(lines) {
  const commands = ["BT", "/F1 16 Tf", "50 755 Td"];
  for (let index = 0; index < lines.length; index += 1) {
    if (index === 1) commands.push("/F1 10 Tf");
    if (index > 0) commands.push("0 -32 Td");
    commands.push(`${pdfString(lines[index])} Tj`);
  }
  commands.push("ET");
  return commands.join("\n");
}

const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 7 0 R >>",
  null,
  null
];

for (let index = 0; index < linesByPage.length; index += 1) {
  const stream = pageStream(linesByPage[index]);
  const length = Buffer.byteLength(stream, "ascii");
  objects[5 + index] = `<< /Length ${length} >>\nstream\n${stream}\nendstream`;
}

let pdf = "%PDF-1.4\n% synthetic training document\n";
const offsets = [0];
for (let index = 0; index < objects.length; index += 1) {
  offsets.push(Buffer.byteLength(pdf, "ascii"));
  pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
}
const xrefOffset = Buffer.byteLength(pdf, "ascii");
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

await mkdir(dirname(output), { recursive: true });
await writeFile(output, Buffer.from(pdf, "ascii"));
console.log(`Created ${output}`);
