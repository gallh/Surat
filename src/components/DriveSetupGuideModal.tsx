import React, { useState } from 'react';
import { Check, Copy, ExternalLink, FolderOpen, X } from 'lucide-react';

interface DriveSetupGuideModalProps {
  isOpen: boolean;
  isConfigured: boolean;
  driveFolderUrl: string;
  onClose: () => void;
}

const APPS_SCRIPT_CODE = `function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, message: 'Webhook Agenda Persuratan aktif.' })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var rootName = data.rootFolderName || 'Agenda Persuratan';
    var monthName = data.monthFolderName || data.monthKey || 'Arsip';

    var rootIter = DriveApp.getFoldersByName(rootName);
    var rootFolder = rootIter.hasNext()
      ? rootIter.next()
      : DriveApp.createFolder(rootName);

    var monthIter = rootFolder.getFoldersByName(monthName);
    var monthFolder = monthIter.hasNext()
      ? monthIter.next()
      : rootFolder.createFolder(monthName);

    var fileUrl = '';
    if (data.attachment && data.attachment.base64) {
      var bytes = Utilities.base64Decode(data.attachment.base64);
      var blob = Utilities.newBlob(
        bytes,
        data.attachment.mimeType || 'application/pdf',
        data.attachment.fileName || 'surat.pdf'
      );
      var savedFile = monthFolder.createFile(blob);
      fileUrl = savedFile.getUrl();
    }

    if (Array.isArray(data.letters)) {
      var jsonName = 'daftar_surat_' + (data.monthKey || 'arsip') + '.json';
      var existing = monthFolder.getFilesByName(jsonName);
      var jsonContent = JSON.stringify(data.letters, null, 2);
      if (existing.hasNext()) {
        existing.next().setContent(jsonContent);
      } else {
        monthFolder.createFile(jsonName, jsonContent, MimeType.PLAIN_TEXT);
      }
    }

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        fileUrl: fileUrl,
        folderUrl: monthFolder.getUrl(),
        rootFolderUrl: rootFolder.getUrl(),
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}`;

export const DriveSetupGuideModal: React.FC<DriveSetupGuideModalProps> = ({
  isOpen,
  isConfigured,
  driveFolderUrl,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="drive-guide-title"
              className="text-base font-semibold text-slate-900"
            >
              Lokasi & Sinkronisasi Google Drive (Tanpa Login)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isConfigured
                ? 'Webhook Google Drive sudah aktif di server. File unggahan otomatis masuk ke folder Agenda Persuratan.'
                : 'Ikuti 4 langkah berikut untuk mengisi GOOGLE_DRIVE_WEBHOOK_URL agar file langsung tersimpan ke Google Drive Anda.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm text-slate-700">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Lokasi Folder di Google Drive Anda
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Folder utama: <span className="font-mono text-slate-900">Agenda Persuratan</span> / subfolder per bulan (<span className="font-mono text-slate-900">YYYY-MM NamaBulan</span>)
              </p>
            </div>
            <a
              href={driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Buka Google Drive
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="space-y-2.5 text-xs leading-relaxed">
            <h3 className="text-sm font-semibold text-slate-900">
              Cara Mengisi GOOGLE_DRIVE_WEBHOOK_URL
            </h3>
            <ol className="list-decimal pl-5 space-y-1.5 text-slate-700">
              <li>
                Buka{' '}
                <a
                  href="https://script.google.com/home/start"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 font-medium hover:underline inline-flex items-center gap-0.5"
                >
                  script.google.com
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                menggunakan akun Google pemilik Drive, lalu klik <strong>Project baru</strong>.
              </li>
              <li>
                Hapus isi bawaan editor, lalu salin dan tempel skrip di bawah ini.
              </li>
              <li>
                Klik <strong>Terapkan (Deploy) &rarr; Deployment baru</strong>, pilih jenis <strong>Aplikasi web (Web app)</strong>, atur <em>Jalankan sebagai</em>: <strong>Saya (Me)</strong> dan <em>Yang memiliki akses</em>: <strong>Siapa saja (Anyone)</strong>, lalu izinkan akses Google Drive.
              </li>
              <li>
                Salin <strong>URL Aplikasi web</strong> (<span className="font-mono">https://script.google.com/macros/s/.../exec</span>), buka menu <strong>Settings &rarr; Secrets</strong> di AI Studio, tambahkan key <span className="font-mono font-semibold text-slate-900">GOOGLE_DRIVE_WEBHOOK_URL</span> dengan URL tersebut, lalu simpan.
              </li>
            </ol>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Kode Google Apps Script (Code.gs)
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Salin Kode
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 rounded-md bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-56 leading-relaxed">
              {APPS_SCRIPT_CODE}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
