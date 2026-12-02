import React, { useState } from 'react';
import {
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { LETTER_CATEGORIES, type LetterRecord } from '../types/letter';
import { getMonthInfoFromKey } from '../utils/months';

interface LetterTableProps {
  letters: LetterRecord[];
  totalCount: number;
  isLoading: boolean;
  searchQuery: string;
  activeCategory: string;
  activeMonthFilter: string;
  availableMonths: string[];
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onMonthFilterChange: (monthKey: string) => void;
  onEdit: (letter: LetterRecord) => void;
  onDelete: (id: string) => void;
  onDownloadExcel: () => void;
  onDownloadPDF: () => void;
  onClearFilters: () => void;
}

export const LetterTable: React.FC<LetterTableProps> = ({
  letters,
  totalCount,
  isLoading,
  searchQuery,
  activeCategory,
  activeMonthFilter,
  availableMonths,
  onSearchChange,
  onCategoryChange,
  onMonthFilterChange,
  onEdit,
  onDelete,
  onDownloadExcel,
  onDownloadPDF,
  onClearFilters,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <section id="daftar-surat" className="bg-white border border-slate-200 rounded-lg">
      {/* Toolbar */}
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari nomor, pengirim, perihal..."
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <select
            aria-label="Filter bulan surat"
            value={activeMonthFilter}
            onChange={(e) => onMonthFilterChange(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="Semua">Semua Bulan</option>
            {availableMonths.map((monthKey) => (
              <option key={monthKey} value={monthKey}>
                {getMonthInfoFromKey(monthKey).monthLabel}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter kategori surat"
            value={activeCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="Semua">Semua Kategori</option>
            {LETTER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onDownloadExcel}
            disabled={letters.length === 0}
            className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Download Excel
          </button>

          <button
            type="button"
            onClick={onDownloadPDF}
            disabled={letters.length === 0}
            className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <FileDown className="w-4 h-4" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-6 pr-3 w-16 whitespace-nowrap">No urut</th>
              <th className="py-3 px-3 whitespace-nowrap">Tanggal Surat</th>
              <th className="py-3 px-3 whitespace-nowrap">Nomor Surat</th>
              <th className="py-3 px-3 min-w-[180px]">Alamat Pengirim</th>
              <th className="py-3 px-3 min-w-[200px]">Perihal Surat</th>
              <th className="py-3 px-3 min-w-[160px]">Tindak Lanjut / Hadir</th>
              <th className="py-3 px-3 min-w-[150px]">Keterangan</th>
              <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
              <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Aksi</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-sm text-slate-800">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <tr key={idx} className="h-[44px]">
                  <td className="py-3 pl-6 pr-3">
                    <div className="h-4 w-6 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-40 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-44 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 pl-3 pr-6">
                    <div className="h-4 w-14 ml-auto bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : letters.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 px-6 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    {totalCount === 0
                      ? 'Belum ada surat yang dicatat.'
                      : 'Tidak ada surat yang cocok dengan filter.'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {totalCount === 0
                      ? 'Unggah berkas surat di atas untuk mengisi kolom secara otomatis.'
                      : 'Reset pencarian atau tampilkan semua bulan & kategori.'}
                  </p>
                  {totalCount > 0 && (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-3 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                    >
                      Tampilkan Semua ({totalCount})
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              letters.map((letter) => {
                const isConfirming = confirmDeleteId === letter.id;
                const fileHref = letter.driveWebViewLink || letter.localFileUrl;

                return (
                  <tr
                    key={letter.id}
                    className="hover:bg-slate-50/90 transition-colors align-top"
                  >
                    <td className="py-3 pl-6 pr-3 font-mono tabular-nums text-slate-900 font-medium whitespace-nowrap">
                      {letter.noUrut}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {letter.tanggalSurat || '-'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-900 whitespace-nowrap pt-3.5">
                      {letter.nomorSurat || '-'}
                    </td>
                    <td className="py-3 px-3 text-slate-800">
                      {letter.alamatPengirim || '-'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">
                        {letter.perihalSurat || '-'}
                      </div>
                      {fileHref && (
                        <a
                          href={fileHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                        >
                          <span>
                            {letter.driveWebViewLink
                              ? 'Buka di Google Drive'
                              : letter.driveFileName || 'Lihat Berkas'}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-pre-wrap">
                      {letter.tindakLanjut || '-'}
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      {letter.keterangan || '-'}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-800 whitespace-nowrap pt-3.5">
                      {letter.kategori}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(letter.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors cursor-pointer"
                          >
                            Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(letter)}
                            title="Ubah"
                            className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(letter.id)}
                            title="Hapus"
                            className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="tabular-nums">
          Menampilkan {letters.length} dari {totalCount} surat
          {activeMonthFilter !== 'Semua'
            ? ` · Bulan: ${getMonthInfoFromKey(activeMonthFilter).monthLabel}`
            : ''}
        </span>
        <span>Siap diunduh sebagai Excel (.xlsx) dan PDF (.pdf)</span>
      </div>
    </section>
  );
};
