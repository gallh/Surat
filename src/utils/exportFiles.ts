import writeXlsxFile, { type SheetData } from 'write-excel-file/browser';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { type LetterRecord } from '../types/letter';

function getTodayFileSlug(): string {
  return new Date().toISOString().slice(0, 10);
}

const COLUMN_WIDTHS = [
  { width: 10 },
  { width: 16 },
  { width: 28 },
  { width: 32 },
  { width: 36 },
  { width: 28 },
  { width: 26 },
  { width: 16 },
];

function buildSheetData(letters: LetterRecord[]): SheetData {
  const headerRow = [
    { value: 'No urut', fontWeight: 'bold' as const },
    { value: 'Tanggal Surat', fontWeight: 'bold' as const },
    { value: 'Nomor Surat', fontWeight: 'bold' as const },
    { value: 'Alamat Pengirim', fontWeight: 'bold' as const },
    { value: 'Perihal Surat', fontWeight: 'bold' as const },
    { value: 'Tindak Lanjut / Hadir', fontWeight: 'bold' as const },
    { value: 'Keterangan', fontWeight: 'bold' as const },
    { value: 'Kategori', fontWeight: 'bold' as const },
  ];

  const dataRows = letters.map((letter) => [
    { type: Number, value: letter.noUrut, align: 'center' as const },
    { type: String, value: letter.tanggalSurat || '-' },
    { type: String, value: letter.nomorSurat || '-' },
    { type: String, value: letter.alamatPengirim || '-' },
    { type: String, value: letter.perihalSurat || '-' },
    { type: String, value: letter.tindakLanjut || '-' },
    { type: String, value: letter.keterangan || '-' },
    { type: String, value: letter.kategori },
  ]);

  return [headerRow, ...dataRows];
}

export async function buildExcelBlob(letters: LetterRecord[]): Promise<Blob> {
  const sheetData = buildSheetData(letters);
  return writeXlsxFile(sheetData, {
    columns: COLUMN_WIDTHS,
    sheet: 'Agenda Surat',
    stickyRowsCount: 1,
  }).toBlob();
}

export async function downloadExcel(
  letters: LetterRecord[],
  filenameSuffix?: string
): Promise<void> {
  const slug = filenameSuffix ?? getTodayFileSlug();
  const sheetData = buildSheetData(letters);
  await writeXlsxFile(sheetData, {
    columns: COLUMN_WIDTHS,
    sheet: 'Agenda Surat',
    stickyRowsCount: 1,
  }).toFile(`agenda-surat-${slug}.xlsx`);
}

export function downloadPDF(
  letters: LetterRecord[],
  filenameSuffix?: string,
  subtitle?: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFontSize(13);
  doc.text('BUKU AGENDA PERSURATAN', 14, 15);

  doc.setFontSize(9);
  doc.setTextColor(80);
  const dateStr = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  const prefix = subtitle ? `${subtitle}  |  ` : '';
  doc.text(`${prefix}Dicetak: ${dateStr}  |  Total: ${letters.length} surat`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [
      [
        'No urut',
        'Tanggal Surat',
        'Nomor Surat',
        'Alamat Pengirim',
        'Perihal Surat',
        'Tindak Lanjut / Hadir',
        'Keterangan',
        'Kategori',
      ],
    ],
    body: letters.map((letter) => [
      String(letter.noUrut),
      letter.tanggalSurat || '-',
      letter.nomorSurat || '-',
      letter.alamatPengirim || '-',
      letter.perihalSurat || '-',
      letter.tindakLanjut || '-',
      letter.keterangan || '-',
      letter.kategori,
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 15, halign: 'center' },
      1: { cellWidth: 24 },
      2: { cellWidth: 42 },
      7: { cellWidth: 25 },
    },
  });

  const slug = filenameSuffix ?? getTodayFileSlug();
  doc.save(`agenda-surat-${slug}.pdf`);
}
