import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ExternalLink, FolderOpen, Upload } from 'lucide-react';
import { LetterCharts } from './components/LetterCharts';
import { LetterTable } from './components/LetterTable';
import { LetterUploadForm } from './components/LetterUploadForm';
import {
  type LetterFormValues,
  type LetterRecord,
  type PendingLetterAttachment,
} from './types/letter';
import { downloadExcel, downloadPDF } from './utils/exportFiles';
import { getTodayDDMMYYYY } from './utils/formatters';
import { extractMonthKeyFromDate, getMonthInfoFromKey } from './utils/months';

function createEmptyForm(nextNoUrut: number): LetterFormValues {
  return {
    noUrut: nextNoUrut,
    tanggalSurat: getTodayDDMMYYYY(),
    nomorSurat: '',
    alamatPengirim: '',
    perihalSurat: '',
    tindakLanjut: '',
    keterangan: '',
    kategori: 'Undangan',
  };
}

export default function App() {
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [autoSaveOnUpload, setAutoSaveOnUpload] = useState(true);
  const [isDriveWebhookConfigured, setIsDriveWebhookConfigured] = useState(false);
  const [driveLinks, setDriveLinks] = useState<{
    rootFolderUrl?: string;
    monthlyFolders: Record<string, string>;
  }>({ monthlyFolders: {} });
  const [form, setForm] = useState<LetterFormValues>(() => createEmptyForm(1));

  const [activeCategory, setActiveCategory] = useState<string>('Semua');
  const [activeMonthFilter, setActiveMonthFilter] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const computeNextNo = useCallback((list: LetterRecord[]): number => {
    if (list.length === 0) return 1;
    return Math.max(...list.map((l) => Number(l.noUrut) || 0)) + 1;
  }, []);

  const fetchInitialData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [lettersRes, driveRes] = await Promise.all([
        fetch('/api/letters'),
        fetch('/api/drive-status'),
      ]);
      const data = await lettersRes.json();
      if (!lettersRes.ok) throw new Error(data.error || 'Gagal memuat data.');
      const list: LetterRecord[] = Array.isArray(data.letters) ? data.letters : [];
      setLetters(list);
      setForm(createEmptyForm(computeNextNo(list)));

      if (driveRes.ok) {
        const driveData = await driveRes.json();
        setIsDriveWebhookConfigured(Boolean(driveData.configured));
        setDriveLinks({
          rootFolderUrl: driveData.rootFolderUrl,
          monthlyFolders: driveData.monthlyFolders ?? {},
        });
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat data surat.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [computeNextNo, showToast]);

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    letters.forEach((l) => {
      keys.add(extractMonthKeyFromDate(l.tanggalSurat));
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [letters]);

  const filteredLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return letters
      .filter((l) => {
        if (
          activeMonthFilter !== 'Semua' &&
          extractMonthKeyFromDate(l.tanggalSurat) !== activeMonthFilter
        ) {
          return false;
        }
        if (activeCategory !== 'Semua' && l.kategori !== activeCategory) {
          return false;
        }
        if (!q) return true;
        return (
          String(l.noUrut).includes(q) ||
          l.tanggalSurat.toLowerCase().includes(q) ||
          l.nomorSurat.toLowerCase().includes(q) ||
          l.alamatPengirim.toLowerCase().includes(q) ||
          l.perihalSurat.toLowerCase().includes(q) ||
          l.tindakLanjut.toLowerCase().includes(q) ||
          l.keterangan.toLowerCase().includes(q) ||
          l.kategori.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.noUrut - b.noUrut);
  }, [letters, activeMonthFilter, activeCategory, searchQuery]);

  const handleResetForm = () => {
    setEditingId(null);
    setForm(createEmptyForm(computeNextNo(letters)));
  };

  const saveNewLetter = async (
    values: LetterFormValues,
    attachment: PendingLetterAttachment | null
  ) => {
    const res = await fetch('/api/letters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, attachment }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Gagal menyimpan surat.');
    }
    const updatedList: LetterRecord[] = data.letters;
    setLetters(updatedList);
    setForm(createEmptyForm(computeNextNo(updatedList)));
    if (data.driveLinks) {
      setDriveLinks({
        rootFolderUrl: data.driveLinks.rootFolderUrl,
        monthlyFolders: data.driveLinks.monthlyFolders ?? {},
      });
    }
    return data as { driveSynced?: boolean; driveWarning?: string };
  };

  const handleSubmitForm = async (
    e: React.FormEvent,
    attachment: PendingLetterAttachment | null
  ) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (editingId) {
        const res = await fetch(`/api/letters/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...form, attachment }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memperbarui surat.');
        const updatedList: LetterRecord[] = data.letters;
        setLetters(updatedList);
        setEditingId(null);
        setForm(createEmptyForm(computeNextNo(updatedList)));
        if (data.driveLinks) {
          setDriveLinks({
            rootFolderUrl: data.driveLinks.rootFolderUrl,
            monthlyFolders: data.driveLinks.monthlyFolders ?? {},
          });
        }
        showToast(
          data.driveWarning ? 'error' : 'success',
          data.driveWarning ||
            (data.driveSynced
              ? 'Perubahan surat disimpan dan disinkronkan ke Google Drive.'
              : 'Perubahan surat disimpan.')
        );
      } else {
        const result = await saveNewLetter(form, attachment);
        showToast(
          result.driveWarning ? 'error' : 'success',
          result.driveWarning ||
            (result.driveSynced
              ? 'Surat & berkas tersimpan serta otomatis disinkronkan ke Google Drive.'
              : 'Surat berhasil disimpan ke daftar.')
        );
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menyimpan surat.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditLetter = (letter: LetterRecord) => {
    setEditingId(letter.id);
    setForm({
      noUrut: letter.noUrut,
      tanggalSurat: letter.tanggalSurat,
      nomorSurat: letter.nomorSurat,
      alamatPengirim: letter.alamatPengirim,
      perihalSurat: letter.perihalSurat,
      tindakLanjut: letter.tindakLanjut,
      keterangan: letter.keterangan,
      kategori: letter.kategori,
    });
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteLetter = async (id: string) => {
    try {
      const res = await fetch(`/api/letters/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus surat.');
      const updatedList: LetterRecord[] = data.letters;
      setLetters(updatedList);
      if (editingId === id) {
        setEditingId(null);
        setForm(createEmptyForm(computeNextNo(updatedList)));
      } else if (!editingId) {
        setForm((prev) => ({ ...prev, noUrut: computeNextNo(updatedList) }));
      }
      showToast('success', 'Surat dihapus dari daftar.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menghapus surat.');
    }
  };

  const handleDownloadExcel = async () => {
    try {
      const suffix = activeMonthFilter !== 'Semua' ? activeMonthFilter : undefined;
      await downloadExcel(filteredLetters, suffix);
      showToast('success', 'File Excel (.xlsx) berhasil diunduh.');
    } catch {
      showToast('error', 'Gagal membuat file Excel.');
    }
  };

  const handleDownloadPDF = () => {
    const suffix = activeMonthFilter !== 'Semua' ? activeMonthFilter : undefined;
    const subtitle =
      activeMonthFilter !== 'Semua'
        ? `Bulan: ${getMonthInfoFromKey(activeMonthFilter).monthLabel}`
        : undefined;
    downloadPDF(filteredLetters, suffix, subtitle);
    showToast('success', 'File PDF (.pdf) berhasil diunduh.');
  };

  const scrollToUpload = () => {
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 exact zones with 1 nav link */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8">
        <a
          href="#daftar-surat"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Agenda Surat
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#daftar-surat"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Daftar Surat
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={scrollToUpload}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Tambah Surat
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Buku Agenda Persuratan
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Catat surat secara langsung tanpa perlu login, simpan arsip berkas per bulan, dan unduh Excel atau PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-slate-500 font-mono tabular-nums mr-1">
              Total tercatat: {letters.length} surat
            </span>
            <a
              href={
                activeMonthFilter !== 'Semua' &&
                driveLinks.monthlyFolders[activeMonthFilter]
                  ? driveLinks.monthlyFolders[activeMonthFilter]
                  : driveLinks.rootFolderUrl ||
                    'https://drive.google.com/drive/search?q=%22Agenda%20Persuratan%22'
              }
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-700" />
              Buka Google Drive
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
          </div>
        </div>

        <div ref={uploadSectionRef}>
          <LetterUploadForm
            form={form}
            isEditing={editingId !== null}
            isSaving={isSaving}
            isDriveConnected={isDriveWebhookConfigured}
            autoSaveOnUpload={autoSaveOnUpload}
            onToggleAutoSave={setAutoSaveOnUpload}
            onChangeForm={setForm}
            onSubmit={handleSubmitForm}
            onAutoExtractedSave={async (values, attachment) => {
              const result = await saveNewLetter(values, attachment);
              showToast(
                result.driveWarning ? 'error' : 'success',
                result.driveWarning ||
                  (result.driveSynced
                    ? 'Surat & berkas tersimpan serta otomatis disinkronkan ke Google Drive.'
                    : 'Surat dibaca dan otomatis tersimpan ke tabel.')
              );
            }}
            onReset={handleResetForm}
            onCancelEdit={handleResetForm}
          />
        </div>

        <LetterTable
          letters={filteredLetters}
          totalCount={letters.length}
          isLoading={isLoading}
          searchQuery={searchQuery}
          activeCategory={activeCategory}
          activeMonthFilter={activeMonthFilter}
          availableMonths={availableMonths}
          onSearchChange={setSearchQuery}
          onCategoryChange={setActiveCategory}
          onMonthFilterChange={setActiveMonthFilter}
          onEdit={handleEditLetter}
          onDelete={handleDeleteLetter}
          onDownloadExcel={handleDownloadExcel}
          onDownloadPDF={handleDownloadPDF}
          onClearFilters={() => {
            setActiveCategory('Semua');
            setActiveMonthFilter('Semua');
            setSearchQuery('');
          }}
        />

        <LetterCharts
          letters={letters}
          isLoading={isLoading}
          activeCategory={activeCategory}
          activeMonthFilter={activeMonthFilter}
          onSelectCategory={setActiveCategory}
          onSelectMonth={setActiveMonthFilter}
        />
      </main>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg border shadow-sm text-xs font-medium flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.type === 'success' && (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
