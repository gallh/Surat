import { LETTER_CATEGORIES, type LetterCategory, type LetterFormValues, type LetterRecord } from '../types/letter';

/**
 * Format today's date as DD/MM/YYYY
 */
export function getTodayDDMMYYYY(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Convert DD/MM/YYYY to YYYY-MM-DD for native date input
 */
export function ddmmyyyyToIso(value: string): string {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  const dd = match[1].padStart(2, '0');
  const mm = match[2].padStart(2, '0');
  const yyyy = match[3];
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Convert YYYY-MM-DD to DD/MM/YYYY
 */
export function isoToDDMMYYYY(iso: string): string {
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Parse DD/MM/YYYY to numeric timestamp for sorting
 */
export function parseDDMMYYYYToTime(value: string): number {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return 0;
  const dd = Number(match[1]);
  const mm = Number(match[2]) - 1;
  const yyyy = Number(match[3]);
  return new Date(yyyy, mm, dd).getTime();
}

/**
 * Format comma/newline separated names into "1. Nama A   2. Nama B"
 */
export function formatNumberedAttendees(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // If already numbered like "1. Nama", keep normalized spacing
  if (/^\d+\.\s+/.test(trimmed)) {
    return trimmed.replace(/\s+/g, ' ').replace(/\s+(\d+\.)/g, '   $1');
  }
  const items = trimmed
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) return '';
  if (items.length === 1) return `1. ${items[0]}`;
  return items.map((name, i) => `${i + 1}. ${name}`).join('   ');
}

export function normalizeCategory(value: string): LetterCategory {
  const clean = value.trim().toLowerCase();
  const found = LETTER_CATEGORIES.find((c) => c.toLowerCase() === clean);
  return found ?? 'Pemberitahuan';
}

export function letterToTSVRow(letter: LetterRecord): string {
  const cols = [
    String(letter.noUrut),
    letter.tanggalSurat,
    letter.nomorSurat,
    letter.alamatPengirim,
    letter.perihalSurat,
    letter.tindakLanjut,
    letter.keterangan,
    letter.kategori,
  ].map((v) => v.replace(/[\t\r\n]+/g, ' ').trim());
  return cols.join('\t');
}

export function lettersToTSV(letters: LetterRecord[], includeHeader = true): string {
  const header = [
    'No urut',
    'Tanggal Surat',
    'Nomor Surat',
    'Alamat Pengirim',
    'Perihal Surat',
    'Tindak Lanjut / Hadir',
    'Keterangan',
    'Kategori',
  ].join('\t');
  const rows = letters.map(letterToTSVRow);
  return includeHeader ? [header, ...rows].join('\n') : rows.join('\n');
}

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, ' ').trim();
  if (/[",;]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export function lettersToCSV(letters: LetterRecord[]): string {
  const header = [
    'No urut',
    'Tanggal Surat',
    'Nomor Surat',
    'Alamat Pengirim',
    'Perihal Surat',
    'Tindak Lanjut / Hadir',
    'Keterangan',
    'Kategori',
  ].join(',');
  const rows = letters.map((letter) =>
    [
      String(letter.noUrut),
      letter.tanggalSurat,
      letter.nomorSurat,
      letter.alamatPengirim,
      letter.perihalSurat,
      letter.tindakLanjut,
      letter.keterangan,
      letter.kategori,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  // Prepend UTF-8 BOM so Microsoft Excel reads Indonesian characters cleanly
  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

/**
 * Parse pasted TSV/spreadsheet rows into LetterFormValues array
 */
export function parsePastedSpreadsheetRows(raw: string): LetterFormValues[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const parsed: LetterFormValues[] = [];
  for (const line of lines) {
    const cells = line.split('\t').map((c) => c.trim());
    if (cells.length < 3) continue;
    // Skip header row if detected
    const firstLower = cells[0].toLowerCase();
    if (firstLower === 'no' || firstLower === 'no urut' || firstLower === 'no.') {
      continue;
    }

    const maybeNo = Number(cells[0]);
    const hasNoColumn = Number.isFinite(maybeNo) && maybeNo > 0 && /^\d+$/.test(cells[0]);
    const offset = hasNoColumn ? 1 : 0;

    const tanggalSurat = cells[offset] ?? '';
    const nomorSurat = cells[offset + 1] ?? '';
    const alamatPengirim = cells[offset + 2] ?? '';
    const perihalSurat = cells[offset + 3] ?? '';
    const tindakLanjut = cells[offset + 4] ?? '';
    const keterangan = cells[offset + 5] ?? '';
    const kategoriRaw = cells[offset + 6] ?? 'Pemberitahuan';

    if (!nomorSurat && !alamatPengirim && !perihalSurat) continue;

    parsed.push({
      noUrut: hasNoColumn ? Math.floor(maybeNo) : 0,
      tanggalSurat,
      nomorSurat,
      alamatPengirim,
      perihalSurat,
      tindakLanjut,
      keterangan,
      kategori: normalizeCategory(kategoriRaw),
    });
  }
  return parsed;
}
