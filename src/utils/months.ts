const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface MonthInfo {
  monthKey: string;
  monthLabel: string;
  folderName: string;
}

export function extractMonthKeyFromDate(ddmmyyyy: string): string {
  const match = ddmmyyyy.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const mm = match[2].padStart(2, '0');
    const yyyy = match[3];
    if (Number(mm) >= 1 && Number(mm) <= 12) {
      return `${yyyy}-${mm}`;
    }
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthInfoFromKey(monthKey: string): MonthInfo {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  const year = match ? match[1] : String(now.getFullYear());
  const monthIdx = match
    ? Math.max(0, Math.min(11, Number(match[2]) - 1))
    : now.getMonth();
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const monthName = INDONESIAN_MONTHS[monthIdx];
  const monthLabel = `${monthName} ${year}`;
  const normalizedKey = `${year}-${monthNum}`;

  return {
    monthKey: normalizedKey,
    monthLabel,
    folderName: `${normalizedKey} ${monthLabel}`,
  };
}
