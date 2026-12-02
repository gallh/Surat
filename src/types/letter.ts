export const LETTER_CATEGORIES = [
  'Undangan',
  'Kegiatan',
  'Edaran',
  'Pemberitahuan',
  'Permintaan',
  'Penawaran',
] as const;

export type LetterCategory = (typeof LETTER_CATEGORIES)[number];

export interface LetterRecord {
  id: string;
  noUrut: number;
  tanggalSurat: string;
  nomorSurat: string;
  alamatPengirim: string;
  perihalSurat: string;
  tindakLanjut: string;
  keterangan: string;
  kategori: LetterCategory;
  localFileUrl?: string;
  driveWebViewLink?: string;
  driveFileName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LetterFormValues {
  noUrut: number;
  tanggalSurat: string;
  nomorSurat: string;
  alamatPengirim: string;
  perihalSurat: string;
  tindakLanjut: string;
  keterangan: string;
  kategori: LetterCategory;
}

export interface PendingLetterAttachment {
  name: string;
  mimeType: string;
  base64: string;
}
