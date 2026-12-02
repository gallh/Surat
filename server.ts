import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const CATEGORIES = [
  'Undangan',
  'Kegiatan',
  'Edaran',
  'Pemberitahuan',
  'Permintaan',
  'Penawaran',
] as const;

type LetterCategory = (typeof CATEGORIES)[number];

interface LetterRecord {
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

interface AttachmentPayload {
  name: string;
  mimeType: string;
  base64: string;
}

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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'letters.json');
const DRIVE_LINKS_FILE = path.join(DATA_DIR, 'drive-links.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const ARCHIVES_DIR = path.resolve(DATA_DIR, 'archives');

interface DriveLinksState {
  rootFolderUrl?: string;
  monthlyFolders: Record<string, string>;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const SEED_LETTERS: LetterRecord[] = [
  {
    id: 'seed-001',
    noUrut: 1,
    tanggalSurat: '02/01/2026',
    nomorSurat: '005/001/2026',
    alamatPengirim: 'Instansi Pengirim',
    perihalSurat: 'Contoh Surat Undangan Rapat Koordinasi',
    tindakLanjut: '1. Petugas 1   2. Petugas 2',
    keterangan: 'Rapat 5 Januari 2026',
    kategori: 'Undangan',
    createdAt: '2026-01-02T08:00:00.000Z',
    updatedAt: '2026-01-02T08:00:00.000Z',
  },
];

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(ARCHIVES_DIR)) fs.mkdirSync(ARCHIVES_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(SEED_LETTERS, null, 2), 'utf-8');
  }
}

function getMonthMeta(ddmmyyyy: string): {
  monthKey: string;
  monthLabel: string;
  folderName: string;
} {
  const match = ddmmyyyy.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const now = new Date();
  const year = match ? match[3] : String(now.getFullYear());
  const monthIdx = match
    ? Math.max(0, Math.min(11, Number(match[2]) - 1))
    : now.getMonth();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const monthName = INDONESIAN_MONTHS[monthIdx];
  const monthKey = `${year}-${mm}`;
  const monthLabel = `${monthName} ${year}`;
  return {
    monthKey,
    monthLabel,
    folderName: `${monthKey} ${monthLabel}`,
  };
}

function readLetters(): LetterRecord[] {
  ensureDirs();
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed;
}

function isSafeDriveUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com')
    );
  } catch {
    return false;
  }
}

function readDriveLinks(): DriveLinksState {
  ensureDirs();
  if (!fs.existsSync(DRIVE_LINKS_FILE)) {
    return { monthlyFolders: {} };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DRIVE_LINKS_FILE, 'utf-8')) as Partial<DriveLinksState>;
    const monthlyFolders: Record<string, string> = {};
    if (raw.monthlyFolders && typeof raw.monthlyFolders === 'object') {
      for (const [k, v] of Object.entries(raw.monthlyFolders)) {
        if (/^\d{4}-\d{2}$/.test(k) && isSafeDriveUrl(v)) {
          monthlyFolders[k] = v;
        }
      }
    }
    return {
      rootFolderUrl: isSafeDriveUrl(raw.rootFolderUrl) ? raw.rootFolderUrl : undefined,
      monthlyFolders,
    };
  } catch {
    return { monthlyFolders: {} };
  }
}

function saveDriveLinks(monthKey: string, rootFolderUrl?: string, monthFolderUrl?: string): DriveLinksState {
  const current = readDriveLinks();
  if (isSafeDriveUrl(rootFolderUrl)) {
    current.rootFolderUrl = rootFolderUrl.trim();
  }
  if (/^\d{4}-\d{2}$/.test(monthKey) && isSafeDriveUrl(monthFolderUrl)) {
    current.monthlyFolders[monthKey] = monthFolderUrl.trim();
  }
  fs.writeFileSync(DRIVE_LINKS_FILE, JSON.stringify(current, null, 2), 'utf-8');
  return current;
}

function writeLetters(letters: LetterRecord[]): void {
  ensureDirs();
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(letters, null, 2), 'utf-8');
  fs.renameSync(tempFile, DATA_FILE);

  // Maintain per-month JSON snapshots in data/archives/YYYY-MM.json
  const byMonth = new Map<string, LetterRecord[]>();
  for (const letter of letters) {
    const { monthKey } = getMonthMeta(letter.tanggalSurat);
    const group = byMonth.get(monthKey) ?? [];
    group.push(letter);
    byMonth.set(monthKey, group);
  }
  for (const [monthKey, items] of byMonth.entries()) {
    const archivePath = path.resolve(ARCHIVES_DIR, `${monthKey}.json`);
    if (archivePath.startsWith(ARCHIVES_DIR + path.sep)) {
      fs.writeFileSync(archivePath, JSON.stringify(items, null, 2), 'utf-8');
    }
  }
}

function normalizeCategory(value: unknown): LetterCategory {
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    const match = CATEGORIES.find((c) => c.toLowerCase() === trimmed);
    if (match) return match;
  }
  return 'Pemberitahuan';
}

function getNextNoUrut(letters: LetterRecord[]): number {
  if (letters.length === 0) return 1;
  return Math.max(...letters.map((l) => Number(l.noUrut) || 0)) + 1;
}

function sanitizeSafeFileName(
  noUrut: number,
  perihal: string,
  originalName: string
): string {
  const extMatch = originalName.match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'pdf';
  const safeExt = ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'pdf';
  const safeTitle = (perihal || 'surat')
    .replace(/[^a-zA-Z0-9._ -]/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 48);
  const prefix = String(noUrut).padStart(3, '0');
  const unique = Date.now().toString().slice(-5);
  return `${prefix}_${safeTitle}_${unique}.${safeExt}`;
}

function saveAttachmentLocally(
  monthKey: string,
  noUrut: number,
  perihal: string,
  attachment: AttachmentPayload
): { localFileUrl: string; savedFileName: string } | null {
  if (!ALLOWED_MIME_TYPES.has(attachment.mimeType)) {
    throw new Error('Format berkas lampiran tidak didukung.');
  }
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error('Bulan arsip tidak valid.');
  }

  ensureDirs();
  const monthDir = path.resolve(UPLOADS_DIR, monthKey);
  if (!monthDir.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Lokasi penyimpanan tidak valid.');
  }
  if (!fs.existsSync(monthDir)) {
    fs.mkdirSync(monthDir, { recursive: true });
  }

  const savedFileName = sanitizeSafeFileName(noUrut, perihal, attachment.name);
  const targetPath = path.resolve(monthDir, savedFileName);
  if (!targetPath.startsWith(monthDir + path.sep)) {
    throw new Error('Nama berkas tidak valid.');
  }

  const rawBase64 = attachment.base64.includes(',')
    ? attachment.base64.split(',')[1]
    : attachment.base64;
  const buffer = Buffer.from(rawBase64, 'base64');
  fs.writeFileSync(targetPath, buffer);

  return {
    localFileUrl: `/api/files/${monthKey}/${encodeURIComponent(savedFileName)}`,
    savedFileName,
  };
}

function isAllowedAppsScriptHost(hostname: string): boolean {
  return (
    hostname === 'script.google.com' ||
    hostname === 'script.googleusercontent.com'
  );
}

function getValidatedWebhookUrl(): { url: string | null; diagnostic?: string } {
  const raw = process.env.GOOGLE_DRIVE_WEBHOOK_URL?.trim().replace(/^["']|["']$/g, '');
  if (!raw) return { url: null };
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !isAllowedAppsScriptHost(parsed.hostname)) {
      return {
        url: null,
        diagnostic:
          'GOOGLE_DRIVE_WEBHOOK_URL harus berupa URL https://script.google.com/macros/s/.../exec.',
      };
    }

    // Normalize multi-account editor prefix /macros/u/0/s/... -> /macros/s/...
    parsed.pathname = parsed.pathname.replace(/^\/macros\/u\/\d+\/s\//, '/macros/s/');

    if (parsed.pathname.endsWith('/edit') || parsed.pathname.includes('/projects/')) {
      return {
        url: null,
        diagnostic:
          'URL pada GOOGLE_DRIVE_WEBHOOK_URL adalah tautan editor (/edit). Gunakan URL Aplikasi Web yang berakhiran /exec dari menu Terapkan > Deployment baru.',
      };
    }

    if (parsed.pathname.endsWith('/dev')) {
      return {
        url: null,
        diagnostic:
          'URL pada GOOGLE_DRIVE_WEBHOOK_URL berakhiran /dev (khusus uji coba login). Ganti dengan URL deployment Aplikasi Web yang berakhiran /exec.',
      };
    }

    return { url: parsed.toString() };
  } catch {
    return {
      url: null,
      diagnostic: 'Format URL GOOGLE_DRIVE_WEBHOOK_URL tidak valid.',
    };
  }
}

async function postAppsScriptWebhook(
  webhookUrl: string,
  bodyString: string
): Promise<{ response: Response; hops: Array<{ method: string; status: number; host: string }> }> {
  let currentUrl = webhookUrl;
  let method: 'POST' | 'GET' = 'POST';
  const hops: Array<{ method: string; status: number; host: string }> = [];

  for (let hop = 0; hop < 4; hop++) {
    const parsedHost = new URL(currentUrl).hostname;
    const res = await fetch(currentUrl, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'text/plain;charset=utf-8' } : undefined,
      body: method === 'POST' ? bodyString : undefined,
      redirect: 'manual',
    });
    hops.push({ method, status: res.status, host: parsedHost });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return { response: res, hops };
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.protocol !== 'https:' || !isAllowedAppsScriptHost(nextUrl.hostname)) {
        throw new Error('Redirect webhook mengarah ke domain di luar script.google.com.');
      }
      currentUrl = nextUrl.toString();
      // Apps Script redirects POST -> GET to script.googleusercontent.com/macros/echo
      if (res.status === 301 || res.status === 302 || res.status === 303) {
        method = 'GET';
      }
      continue;
    }

    return { response: res, hops };
  }

  throw new Error('Terlalu banyak redirect dari webhook Google Drive.');
}

async function syncToGoogleDriveWebhook(payload: {
  monthKey: string;
  monthLabel: string;
  folderName: string;
  letters: LetterRecord[];
  attachment?: {
    fileName: string;
    mimeType: string;
    base64: string;
  };
}): Promise<{
  synced: boolean;
  driveWebViewLink?: string;
  warning?: string;
  hops?: Array<{ method: string; status: number; host: string }>;
}> {
  const { url: webhookUrl, diagnostic } = getValidatedWebhookUrl();
  if (!webhookUrl) {
    return { synced: false, ...(diagnostic ? { warning: diagnostic } : {}) };
  }

  try {
    const cleanBase64 = payload.attachment?.base64.includes(',')
      ? payload.attachment.base64.split(',')[1]
      : payload.attachment?.base64;

    const bodyString = JSON.stringify({
      rootFolderName: 'Agenda Persuratan',
      monthKey: payload.monthKey,
      monthLabel: payload.monthLabel,
      monthFolderName: payload.folderName,
      letters: payload.letters,
      attachment: payload.attachment
        ? {
            fileName: payload.attachment.fileName,
            mimeType: payload.attachment.mimeType,
            base64: cleanBase64,
          }
        : null,
    });

    const { response, hops } = await postAppsScriptWebhook(webhookUrl, bodyString);

    if (response.status === 404) {
      const u = new URL(webhookUrl);
      const segments = u.pathname.split('/').filter(Boolean);
      const endsWithExec = u.pathname.endsWith('/exec');
      const isDeploymentId = Boolean(segments[2]?.startsWith('AKfycb'));
      return {
        synced: false,
        hops,
        warning: !endsWithExec
          ? 'URL GOOGLE_DRIVE_WEBHOOK_URL tidak berakhiran /exec. Pastikan menyalin URL Aplikasi Web (/exec) dari Terapkan > Deployment baru.'
          : !isDeploymentId
            ? 'ID pada GOOGLE_DRIVE_WEBHOOK_URL bukan ID deployment Aplikasi Web (ID deployment resmi diawali AKfycb...). Salin ulang URL lengkap dari Terapkan > Deployment baru > Aplikasi web.'
            : 'Webhook Google Drive mengembalikan 404. Pastikan pada Deploy > Aplikasi web bagian "Yang memiliki akses" dipilih "Siapa saja (Anyone)" (bukan "Hanya saya"), lalu uji URL /exec tersebut di tab Samaran/Incognito sebelum menyimpannya ke GOOGLE_DRIVE_WEBHOOK_URL.',
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        synced: false,
        warning:
          'Akses webhook Google Drive ditolak. Atur "Yang memiliki akses" pada deployment Web App Apps Script menjadi "Siapa saja (Anyone)".',
      };
    }

    if (!response.ok) {
      return {
        synced: false,
        warning: `Sinkronisasi Google Drive mengembalikan status ${response.status}.`,
      };
    }

    const rawText = await response.text();
    let result: {
      fileUrl?: string;
      folderUrl?: string;
      rootFolderUrl?: string;
      ok?: boolean;
      error?: string;
    } = {};
    try {
      result = JSON.parse(rawText);
    } catch {
      return {
        synced: false,
        warning:
          'Respon webhook Google Drive bukan JSON. Pastikan Apps Script di-deploy sebagai Aplikasi Web dengan akses "Siapa saja (Anyone)".',
      };
    }

    if (result.error || result.ok === false) {
      return { synced: false, warning: result.error || 'Webhook Google Drive mengembalikan gagal.' };
    }

    const cleanLink = isSafeDriveUrl(result.fileUrl) ? result.fileUrl.trim() : undefined;
    saveDriveLinks(payload.monthKey, result.rootFolderUrl, result.folderUrl);

    return {
      synced: true,
      driveWebViewLink: cleanLink,
    };
  } catch (err) {
    return {
      synced: false,
      warning:
        err instanceof Error
          ? `Gagal mengirim ke Google Drive: ${err.message}`
          : 'Gagal mengirim ke Google Drive.',
    };
  }
}

function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const EXTRACTION_CACHE = new Map<
  string,
  {
    tanggalSurat: string;
    nomorSurat: string;
    alamatPengirim: string;
    perihalSurat: string;
    tindakLanjut: string;
    keterangan: string;
    kategori: LetterCategory;
  }
>();

function isQuotaOrRateError(err: unknown): { is429: boolean; isDailyLimit: boolean; message: string } {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  const message = err instanceof Error ? err.message : String(err ?? '');
  const is429 = status === 429 || message.includes('RESOURCE_EXHAUSTED');
  const isDailyLimit =
    is429 &&
    (message.includes('PerDay') ||
      message.includes('FreeTier') ||
      message.includes('GenerateRequestsPerDay'));
  return { is429, isDailyLimit, message };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const { isDailyLimit } = isQuotaOrRateError(err);
      const retryable = !isDailyLimit && (status === 429 || status >= 500 || status === 0);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Check whether server-side zero-login Google Drive webhook is configured + stored folder URLs
  app.get('/api/drive-status', (_req, res) => {
    const links = readDriveLinks();
    res.json({
      configured: getValidatedWebhookUrl().url !== null,
      rootFolderUrl: links.rootFolderUrl,
      monthlyFolders: links.monthlyFolders,
    });
  });

  // Create local & Google Drive monthly folders immediately
  const initializeMonthFolders = async () => {
    ensureDirs();
    const letters = readLetters();
    const now = new Date();
    const currentDateStr = `01/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    const currentMeta = getMonthMeta(currentDateStr);

    const monthsMap = new Map<
      string,
      { monthKey: string; monthLabel: string; folderName: string; letters: LetterRecord[] }
    >();
    monthsMap.set(currentMeta.monthKey, { ...currentMeta, letters: [] });

    for (const letter of letters) {
      const meta = getMonthMeta(letter.tanggalSurat);
      const entry = monthsMap.get(meta.monthKey) ?? { ...meta, letters: [] };
      entry.letters.push(letter);
      monthsMap.set(meta.monthKey, entry);
    }

    // Ensure local monthly folders exist under data/uploads/YYYY-MM
    for (const { monthKey } of monthsMap.values()) {
      const localDir = path.resolve(UPLOADS_DIR, monthKey);
      if (localDir.startsWith(UPLOADS_DIR + path.sep) && !fs.existsSync(localDir)) {
        fs.mkdirSync(localDir, { recursive: true });
      }
    }

    const results: Array<{
      monthKey: string;
      folderName: string;
      synced: boolean;
      warning?: string;
      hops?: Array<{ method: string; status: number; host: string }>;
    }> = [];

    for (const entry of monthsMap.values()) {
      const syncRes = await syncToGoogleDriveWebhook({
        monthKey: entry.monthKey,
        monthLabel: entry.monthLabel,
        folderName: entry.folderName,
        letters: entry.letters,
      });
      results.push({
        monthKey: entry.monthKey,
        folderName: entry.folderName,
        synced: syncRes.synced,
        warning: syncRes.warning,
        hops: syncRes.hops,
      });
    }

    const validated = getValidatedWebhookUrl();
    const urlShape = validated.url
      ? (() => {
          const u = new URL(validated.url);
          const segments = u.pathname.split('/').filter(Boolean);
          return {
            host: u.hostname,
            segmentCount: segments.length,
            firstSegment: segments[0] ?? '',
            lastSegment: segments[segments.length - 1] ?? '',
            isDeploymentIdPrefix: Boolean(segments[2]?.startsWith('AKfycb')),
            idLength: segments[2]?.length ?? 0,
            hasQuery: Boolean(u.search),
          };
        })()
      : null;

    return {
      configured: validated.url !== null,
      urlShape,
      localMonths: Array.from(monthsMap.keys()),
      driveResults: results,
      driveLinks: readDriveLinks(),
    };
  };

  app.post('/api/drive-init', async (_req, res) => {
    try {
      const result = await initializeMonthFolders();
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Gagal membuat folder arsip.',
      });
    }
  });

  // Serve locally archived uploaded letter files safely
  app.get('/api/files/:monthKey/:filename', (req, res) => {
    const { monthKey, filename } = req.params;
    if (!/^\d{4}-\d{2}$/.test(monthKey) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Parameter berkas tidak valid.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, monthKey, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  // Get all letters
  app.get('/api/letters', (_req, res) => {
    try {
      const letters = readLetters().sort((a, b) => a.noUrut - b.noUrut);
      res.json({ letters });
    } catch (error) {
      console.error('Error reading letters:', error);
      res.status(500).json({ error: 'Gagal memuat data buku agenda surat.' });
    }
  });

  // Create a new letter (+ save uploaded file locally + sync to Drive webhook if configured)
  app.post('/api/letters', async (req, res) => {
    try {
      const body = req.body ?? {};
      const letters = readLetters();
      const parsedNo = Number(body.noUrut);
      const noUrut =
        Number.isFinite(parsedNo) && parsedNo > 0
          ? Math.floor(parsedNo)
          : getNextNoUrut(letters);
      const now = new Date().toISOString();

      const tanggalSurat = String(body.tanggalSurat ?? '').trim();
      const perihalSurat = String(body.perihalSurat ?? '').trim();
      const nomorSurat = String(body.nomorSurat ?? '').trim();
      const alamatPengirim = String(body.alamatPengirim ?? '').trim();

      if (!perihalSurat && !nomorSurat && !alamatPengirim) {
        res.status(400).json({
          error: 'Minimal isi Nomor Surat, Alamat Pengirim, atau Perihal Surat.',
        });
        return;
      }

      const monthMeta = getMonthMeta(tanggalSurat);
      let savedLocal: { localFileUrl: string; savedFileName: string } | null = null;
      const attachment = body.attachment as AttachmentPayload | undefined;

      if (attachment && attachment.base64 && attachment.mimeType && attachment.name) {
        savedLocal = saveAttachmentLocally(
          monthMeta.monthKey,
          noUrut,
          perihalSurat,
          attachment
        );
      }

      const newLetter: LetterRecord = {
        id: `srt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        noUrut,
        tanggalSurat,
        nomorSurat,
        alamatPengirim,
        perihalSurat,
        tindakLanjut: String(body.tindakLanjut ?? '').trim(),
        keterangan: String(body.keterangan ?? '').trim(),
        kategori: normalizeCategory(body.kategori),
        ...(savedLocal
          ? {
              localFileUrl: savedLocal.localFileUrl,
              driveFileName: savedLocal.savedFileName,
            }
          : {}),
        createdAt: now,
        updatedAt: now,
      };

      letters.push(newLetter);
      letters.sort((a, b) => a.noUrut - b.noUrut);

      const monthlyLetters = letters.filter(
        (l) => getMonthMeta(l.tanggalSurat).monthKey === monthMeta.monthKey
      );

      const driveResult = await syncToGoogleDriveWebhook({
        monthKey: monthMeta.monthKey,
        monthLabel: monthMeta.monthLabel,
        folderName: monthMeta.folderName,
        letters: monthlyLetters,
        attachment:
          attachment && savedLocal
            ? {
                fileName: savedLocal.savedFileName,
                mimeType: attachment.mimeType,
                base64: attachment.base64,
              }
            : undefined,
      });

      if (driveResult.driveWebViewLink) {
        newLetter.driveWebViewLink = driveResult.driveWebViewLink;
      }

      writeLetters(letters);

      res.status(201).json({
        letter: newLetter,
        letters,
        driveSynced: driveResult.synced,
        driveWarning: driveResult.warning,
        driveLinks: readDriveLinks(),
      });
    } catch (error) {
      console.error('Error creating letter:', error);
      res.status(500).json({ error: 'Gagal menyimpan entri surat.' });
    }
  });

  // Update a letter
  app.put('/api/letters/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const body = req.body ?? {};
      const letters = readLetters();
      const idx = letters.findIndex((l) => l.id === id);

      if (idx === -1) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }

      const existing = letters[idx];
      const parsedNo = Number(body.noUrut);
      const noUrut =
        Number.isFinite(parsedNo) && parsedNo > 0 ? Math.floor(parsedNo) : existing.noUrut;
      const tanggalSurat =
        body.tanggalSurat !== undefined ? String(body.tanggalSurat).trim() : existing.tanggalSurat;
      const perihalSurat =
        body.perihalSurat !== undefined ? String(body.perihalSurat).trim() : existing.perihalSurat;

      const monthMeta = getMonthMeta(tanggalSurat);
      let savedLocal: { localFileUrl: string; savedFileName: string } | null = null;
      const attachment = body.attachment as AttachmentPayload | undefined;

      if (attachment && attachment.base64 && attachment.mimeType && attachment.name) {
        savedLocal = saveAttachmentLocally(
          monthMeta.monthKey,
          noUrut,
          perihalSurat,
          attachment
        );
      }

      const updated: LetterRecord = {
        ...existing,
        noUrut,
        tanggalSurat,
        nomorSurat:
          body.nomorSurat !== undefined ? String(body.nomorSurat).trim() : existing.nomorSurat,
        alamatPengirim:
          body.alamatPengirim !== undefined
            ? String(body.alamatPengirim).trim()
            : existing.alamatPengirim,
        perihalSurat,
        tindakLanjut:
          body.tindakLanjut !== undefined ? String(body.tindakLanjut).trim() : existing.tindakLanjut,
        keterangan:
          body.keterangan !== undefined ? String(body.keterangan).trim() : existing.keterangan,
        kategori:
          body.kategori !== undefined ? normalizeCategory(body.kategori) : existing.kategori,
        localFileUrl: savedLocal ? savedLocal.localFileUrl : existing.localFileUrl,
        driveFileName: savedLocal ? savedLocal.savedFileName : existing.driveFileName,
        driveWebViewLink: existing.driveWebViewLink,
        updatedAt: new Date().toISOString(),
      };

      letters[idx] = updated;
      letters.sort((a, b) => a.noUrut - b.noUrut);

      const monthlyLetters = letters.filter(
        (l) => getMonthMeta(l.tanggalSurat).monthKey === monthMeta.monthKey
      );

      const driveResult = await syncToGoogleDriveWebhook({
        monthKey: monthMeta.monthKey,
        monthLabel: monthMeta.monthLabel,
        folderName: monthMeta.folderName,
        letters: monthlyLetters,
        attachment:
          attachment && savedLocal
            ? {
                fileName: savedLocal.savedFileName,
                mimeType: attachment.mimeType,
                base64: attachment.base64,
              }
            : undefined,
      });

      if (driveResult.driveWebViewLink) {
        updated.driveWebViewLink = driveResult.driveWebViewLink;
      }

      writeLetters(letters);

      res.json({
        letter: updated,
        letters,
        driveSynced: driveResult.synced,
        driveWarning: driveResult.warning,
        driveLinks: readDriveLinks(),
      });
    } catch (error) {
      console.error('Error updating letter:', error);
      res.status(500).json({ error: 'Gagal memperbarui data surat.' });
    }
  });

  // Delete a letter
  app.delete('/api/letters/:id', (req, res) => {
    try {
      const { id } = req.params;
      const letters = readLetters();
      const filtered = letters.filter((l) => l.id !== id);
      if (filtered.length === letters.length) {
        res.status(404).json({ error: 'Data surat tidak ditemukan.' });
        return;
      }
      writeLetters(filtered);
      res.json({ letters: filtered });
    } catch (error) {
      console.error('Error deleting letter:', error);
      res.status(500).json({ error: 'Gagal menghapus data surat.' });
    }
  });

  // Auto-extract letter fields using Gemini API (server-side)
  app.post('/api/extract-letter', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            'Kunci layanan ekstraksi (GEMINI_API_KEY) belum tersedia di server. Periksa panel Settings > Secrets.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const dispositionNote =
        typeof req.body?.dispositionNote === 'string' ? req.body.dispositionNote.trim() : '';
      const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
      const fileMimeType =
        typeof req.body?.fileMimeType === 'string' ? req.body.fileMimeType.trim() : '';

      if (!rawText && !fileBase64) {
        res.status(400).json({
          error: 'Unggah berkas surat terlebih dahulu.',
        });
        return;
      }

      if (fileBase64 && !ALLOWED_MIME_TYPES.has(fileMimeType)) {
        res.status(400).json({
          error: 'Format berkas tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.',
        });
        return;
      }

      const cacheHash = crypto
        .createHash('sha256')
        .update(`${fileMimeType}:${fileBase64}:${rawText}:${dispositionNote}`)
        .digest('hex');

      const cached = EXTRACTION_CACHE.get(cacheHash);
      if (cached) {
        res.json({ extracted: cached });
        return;
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (fileBase64) {
        const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
        parts.push({
          inlineData: {
            mimeType: fileMimeType,
            data: cleanBase64,
          },
        });
      }

      const promptLines = [
        'Ekstrak informasi surat resmi/dinas berikut untuk buku agenda persuratan Indonesia.',
        'Aturan pengisian tiap kolom:',
        '1. tanggalSurat: Format WAJIB DD/MM/YYYY (contoh: 02/01/2026). Konversi bulan bahasa Indonesia seperti "2 Januari 2026" menjadi "02/01/2026". Jika tidak ditemukan, isi string kosong "".',
        '2. nomorSurat: Nomor surat resmi persis seperti tertera. Jika tidak ada, isi "".',
        '3. alamatPengirim: Nama instansi, dinas, organisasi, atau pengirim surat.',
        '4. perihalSurat: Perihal atau pokok surat secara ringkas dan jelas.',
        '5. tindakLanjut: Nama petugas/peserta yang hadir atau ditugaskan atau arahan tindak lanjut. Jika lebih dari satu orang, format bernomor seperti "1. Nama A   2. Nama B". Jika tidak disebut, isi "".',
        '6. keterangan: Ringkasan informasi pelaksanaan seperti tanggal acara/rapat, jam, atau tempat.',
        '7. kategori: Pilih TEPAT SATU dari: "Undangan", "Kegiatan", "Edaran", "Pemberitahuan", "Permintaan", "Penawaran".',
      ];

      if (rawText) {
        promptLines.push(`\nTeks surat:\n"""\n${rawText}\n"""`);
      }

      if (dispositionNote) {
        promptLines.push(`\nCatatan disposisi:\n"""\n${dispositionNote}\n"""`);
      }

      parts.push({ text: promptLines.join('\n') });

      const ai = createGeminiClient();
      const baseConfig = {
        systemInstruction:
          'Anda adalah asisten tata usaha persuratan Indonesia yang sangat teliti dalam mengekstrak metadata surat ke dalam format JSON terstruktur.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tanggalSurat: { type: Type.STRING },
            nomorSurat: { type: Type.STRING },
            alamatPengirim: { type: Type.STRING },
            perihalSurat: { type: Type.STRING },
            tindakLanjut: { type: Type.STRING },
            keterangan: { type: Type.STRING },
            kategori: { type: Type.STRING },
          },
          required: [
            'tanggalSurat',
            'nomorSurat',
            'alamatPengirim',
            'perihalSurat',
            'tindakLanjut',
            'keterangan',
            'kategori',
          ],
        },
      };

      const callModel = (model: string, withLowThinking: boolean) =>
        generateWithRetry(() =>
          ai.models.generateContent({
            model,
            contents: { parts },
            config: withLowThinking
              ? { ...baseConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : baseConfig,
          })
        );

      let response;
      try {
        response = await callModel('gemini-4-hydrogen', true);
      } catch (primaryErr: unknown) {
        const { is429 } = isQuotaOrRateError(primaryErr);
        if (!is429) {
          throw primaryErr;
        }
        // Fallback to active Flash Lite model bucket when primary model hits quota
        response = await callModel('gemini-3.1-flash-lite', false);
      }

      const jsonText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;

      const extracted = {
        tanggalSurat: String(parsed.tanggalSurat ?? '').trim(),
        nomorSurat: String(parsed.nomorSurat ?? '').trim(),
        alamatPengirim: String(parsed.alamatPengirim ?? '').trim(),
        perihalSurat: String(parsed.perihalSurat ?? '').trim(),
        tindakLanjut: String(parsed.tindakLanjut ?? '').trim(),
        keterangan: String(parsed.keterangan ?? '').trim(),
        kategori: normalizeCategory(parsed.kategori),
      };

      if (EXTRACTION_CACHE.size >= 100) {
        const firstKey = EXTRACTION_CACHE.keys().next().value;
        if (firstKey) EXTRACTION_CACHE.delete(firstKey);
      }
      EXTRACTION_CACHE.set(cacheHash, extracted);

      res.json({ extracted });
    } catch (error: unknown) {
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : 500;
      const { is429, message } = isQuotaOrRateError(error);

      if (
        status === 403 ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('API_KEY_INVALID')
      ) {
        console.warn('Gemini auth error:', status);
        res.status(status === 403 ? 403 : 400).json({
          error:
            'Kunci API tidak valid atau tidak memiliki izin. Silakan periksa API key pada panel Settings > Secrets.',
        });
        return;
      }
      if (is429) {
        console.warn('Gemini quota exhausted on extraction models.');
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Kuota gratis pembacaan otomatis harian tercapai. Anda tetap dapat mengisi kolom secara manual lalu klik Simpan Surat (berkas tetap tersimpan & tersinkron ke Google Drive), atau periksa/tingkatkan API key pada panel Settings > Secrets.',
        });
        return;
      }
      if (status === 404 || message.includes('NOT_FOUND')) {
        console.warn('Gemini model not found:', message);
        res.status(404).json({
          error: 'Model ekstraksi tidak ditemukan atau tidak tersedia.',
        });
        return;
      }

      console.error('Gemini extraction error:', error);
      res.status(500).json({
        error: `Gagal mengekstrak isi surat: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server persuratan berjalan pada http://0.0.0.0:${port}`);
    void initializeMonthFolders();
  });
}

startServer();
