import React, { useRef, useState } from 'react';
import { Calendar, Check, FileText, Loader2, RotateCcw, Upload, X } from 'lucide-react';
import {
  LETTER_CATEGORIES,
  type LetterCategory,
  type LetterFormValues,
  type PendingLetterAttachment,
} from '../types/letter';
import {
  ddmmyyyyToIso,
  formatNumberedAttendees,
  isoToDDMMYYYY,
} from '../utils/formatters';

interface LetterUploadFormProps {
  form: LetterFormValues;
  isEditing: boolean;
  isSaving: boolean;
  isDriveConnected: boolean;
  autoSaveOnUpload: boolean;
  onToggleAutoSave: (value: boolean) => void;
  onChangeForm: (updater: (prev: LetterFormValues) => LetterFormValues) => void;
  onSubmit: (e: React.FormEvent, attachment: PendingLetterAttachment | null) => void;
  onAutoExtractedSave: (
    values: LetterFormValues,
    attachment: PendingLetterAttachment | null
  ) => Promise<void>;
  onReset: () => void;
  onCancelEdit: () => void;
}

export const LetterUploadForm: React.FC<LetterUploadFormProps> = ({
  form,
  isEditing,
  isSaving,
  isDriveConnected,
  autoSaveOnUpload,
  onToggleAutoSave,
  onChangeForm,
  onSubmit,
  onAutoExtractedSave,
  onReset,
  onCancelEdit,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    mimeType: string;
    sizeLabel: string;
    base64: string;
    previewUrl?: string;
  } | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractStatus, setExtractStatus] = useState<string | null>(null);

  const updateField = <K extends keyof LetterFormValues>(
    field: K,
    value: LetterFormValues[K]
  ) => {
    onChangeForm((prev) => ({ ...prev, [field]: value }));
  };

  const processFileUpload = async (file: File) => {
    setExtractError(null);
    setExtractStatus(null);

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setExtractError('Format berkas tidak didukung. Gunakan file PDF, JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setExtractError('Ukuran file maksimal 15 MB.');
      return;
    }

    const sizeKb = file.size / 1024;
    const sizeLabel =
      sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${Math.round(sizeKb)} KB`;

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });

    const nextFileState = {
      name: file.name,
      mimeType: file.type,
      sizeLabel,
      base64,
      previewUrl: file.type.startsWith('image/') ? base64 : undefined,
    };
    setUploadedFile(nextFileState);

    setIsExtracting(true);
    try {
      const response = await fetch('/api/extract-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64,
          fileMimeType: file.type,
          fileName: file.name,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 429) {
          const fallbackTitle = file.name.replace(/\.[^.]+$/, '');
          onChangeForm((prev) => ({
            ...prev,
            perihalSurat: prev.perihalSurat || fallbackTitle,
          }));
        }
        throw new Error(data.error || 'Gagal membaca isi surat.');
      }

      const ext = data.extracted;
      const fallbackTitle = file.name.replace(/\.[^.]+$/, '');
      const hasAnyMainField = Boolean(
        ext.perihalSurat || ext.nomorSurat || ext.alamatPengirim
      );

      const filledValues: LetterFormValues = {
        noUrut: form.noUrut,
        tanggalSurat: ext.tanggalSurat || form.tanggalSurat,
        nomorSurat: ext.nomorSurat || '',
        alamatPengirim: ext.alamatPengirim || '',
        perihalSurat: hasAnyMainField ? ext.perihalSurat || '' : fallbackTitle,
        tindakLanjut: ext.tindakLanjut || '',
        keterangan: ext.keterangan || '',
        kategori: ext.kategori || 'Undangan',
      };

      onChangeForm(() => filledValues);

      const attachment: PendingLetterAttachment = {
        name: file.name,
        mimeType: file.type,
        base64,
      };

      if (autoSaveOnUpload && !isEditing) {
        await onAutoExtractedSave(filledValues, attachment);
        setExtractStatus('Surat berhasil dibaca dan langsung disimpan.');
        setUploadedFile(null);
      } else {
        setExtractStatus(
          isDriveConnected
            ? 'Kolom terisi otomatis. Klik Simpan Surat untuk menyimpan data & file ke folder bulan Google Drive.'
            : 'Kolom terisi otomatis. Periksa lalu klik Simpan Surat.'
        );
      }
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Gagal mengekstrak file surat.');
    } finally {
      setIsExtracting(false);
    }
  };

  const isoDateValue = ddmmyyyyToIso(form.tanggalSurat);

  const pendingAttachment: PendingLetterAttachment | null = uploadedFile
    ? {
        name: uploadedFile.name,
        mimeType: uploadedFile.mimeType,
        base64: uploadedFile.base64,
      }
    : null;

  return (
    <section
      id="upload-surat"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Top Upload Dropzone */}
      <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50/50">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEditing
                ? `Ubah Data Surat (No. ${form.noUrut})`
                : 'Formulir Pencatatan Surat'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah berkas surat (PDF, JPG, PNG) untuk pengisian kolom atau isi langsung pada formulir di bawah.
              {isDriveConnected && ' Berkas juga otomatis tersimpan ke folder bulan Google Drive.'}
            </p>
          </div>

          <div className="flex items-center gap-4">
            {!isEditing && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSaveOnUpload}
                  onChange={(e) => onToggleAutoSave(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                Langsung simpan & sinkron saat upload
              </label>
            )}
            {isEditing && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                Batal Ubah
              </button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void processFileUpload(file);
            }
            e.target.value = '';
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) {
              void processFileUpload(dropped);
            }
          }}
          onClick={() => !isExtracting && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isExtracting) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border border-dashed rounded-lg px-5 py-5 transition-colors cursor-pointer ${
            isDragging
              ? 'border-blue-700 bg-blue-50/70'
              : 'border-slate-300 bg-white hover:border-blue-600'
          }`}
        >
          {isExtracting ? (
            <div className="flex items-center justify-center gap-3 py-2 text-sm font-medium text-blue-700">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Sedang membaca file surat dan mengisi kolom otomatis...</span>
            </div>
          ) : uploadedFile ? (
            <div
              className="flex items-center justify-between gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 min-w-0">
                {uploadedFile.previewUrl ? (
                  <img
                    src={uploadedFile.previewUrl}
                    alt={uploadedFile.name}
                    className="w-11 h-11 rounded object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-600">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {uploadedFile.name}
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {uploadedFile.sizeLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  Ganti File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFile(null);
                    setExtractStatus(null);
                    setExtractError(null);
                  }}
                  aria-label="Hapus preview file"
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <div className="w-10 h-10 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    Seret file surat ke sini atau klik untuk upload
                  </p>
                  <p className="text-xs text-slate-500">
                    Mendukung PDF, JPG, PNG, WEBP (maksimal 15 MB)
                  </p>
                </div>
              </div>
              <span className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0">
                Pilih File Surat
              </span>
            </div>
          )}
        </div>

        {extractError && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {extractError}
          </div>
        )}

        {extractStatus && (
          <div className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-1.5">
            <Check className="w-4 h-4 shrink-0" />
            <span>{extractStatus}</span>
          </div>
        )}
      </div>

      {/* 8 Fields Form */}
      <form
        onSubmit={(e) => {
          onSubmit(e, pendingAttachment);
          if (!isEditing) {
            setUploadedFile(null);
            setExtractStatus(null);
          }
        }}
        className="p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="field-no-urut"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              No urut
            </label>
            <input
              id="field-no-urut"
              type="number"
              min={1}
              required
              value={form.noUrut}
              onChange={(e) =>
                updateField('noUrut', Math.max(1, Number(e.target.value) || 1))
              }
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="field-tanggal-surat"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tanggal Surat
            </label>
            <div className="relative flex items-center">
              <input
                id="field-tanggal-surat"
                type="text"
                placeholder="DD/MM/YYYY"
                value={form.tanggalSurat}
                onChange={(e) => updateField('tanggalSurat', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white pl-3 pr-9 py-2 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
              <label
                title="Pilih tanggal"
                className="absolute right-2 text-slate-500 hover:text-slate-800 cursor-pointer p-1"
              >
                <Calendar className="w-4 h-4" />
                <input
                  type="date"
                  aria-label="Pilih tanggal dari kalender"
                  value={isoDateValue}
                  onChange={(e) => {
                    const formatted = isoToDDMMYYYY(e.target.value);
                    if (formatted) updateField('tanggalSurat', formatted);
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="field-nomor-surat"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Nomor Surat
            </label>
            <input
              id="field-nomor-surat"
              type="text"
              placeholder="Contoh: 005/123/2026"
              value={form.nomorSurat}
              onChange={(e) => updateField('nomorSurat', e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="field-alamat-pengirim"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Alamat Pengirim
            </label>
            <input
              id="field-alamat-pengirim"
              type="text"
              placeholder="Nama instansi atau pengirim surat"
              value={form.alamatPengirim}
              onChange={(e) => updateField('alamatPengirim', e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="field-perihal-surat"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Perihal Surat
            </label>
            <input
              id="field-perihal-surat"
              type="text"
              required
              placeholder="Perihal atau pokok isi surat"
              value={form.perihalSurat}
              onChange={(e) => updateField('perihalSurat', e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-4">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="field-tindak-lanjut"
                className="block text-xs font-medium text-slate-700"
              >
                Tindak Lanjut / Hadir
              </label>
              <button
                type="button"
                onClick={() =>
                  updateField('tindakLanjut', formatNumberedAttendees(form.tindakLanjut))
                }
                className="text-xs text-blue-700 hover:text-blue-800 font-medium cursor-pointer"
              >
                Format 1. 2.
              </button>
            </div>
            <input
              id="field-tindak-lanjut"
              type="text"
              placeholder="Nama petugas yang hadir atau ditugaskan"
              value={form.tindakLanjut}
              onChange={(e) => updateField('tindakLanjut', e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="field-keterangan"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Keterangan
            </label>
            <input
              id="field-keterangan"
              type="text"
              placeholder="Catatan jadwal, lokasi, atau keterangan"
              value={form.keterangan}
              onChange={(e) => updateField('keterangan', e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="sm:col-span-12">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Kategori
            </span>
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md w-fit max-w-full">
              {LETTER_CATEGORIES.map((category: LetterCategory) => {
                const active = form.kategori === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => updateField('kategori', category)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setUploadedFile(null);
              setExtractError(null);
              setExtractStatus(null);
              onReset();
            }}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEditing ? 'Simpan Perubahan' : 'Simpan Surat'}
          </button>
        </div>
      </form>
    </section>
  );
};
