import React, { useRef, useState } from 'react';
import { Upload, Download, AlertTriangle, CheckCircle2, FileSpreadsheet, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveParsedRaporUpload } from '../../services/db';
import type { NavSectionId, ParseRaporResult, RaporUpload } from '../../types/askia';
import { parseRaporExcelFile } from '../../utils/raporParser';
import { downloadRaporTemplateExcel } from '../../utils/exportDocs';

interface UploadRaporViewProps {
  uploads: RaporUpload[];
  onSaved: () => Promise<void>;
  onNavigate: (id: NavSectionId) => void;
}

export function UploadRaporView({ uploads, onSaved, onNavigate }: UploadRaporViewProps) {
  const { firebaseUser, profile, activeSchool } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<ParseRaporResult | null>(null);
  const [tahunData, setTahunData] = useState(activeSchool?.tahunAnggaran || '2026');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setSuccessMsg(null);
    const ext = file.name.toLowerCase().split('.').pop();
    if (ext !== 'xlsx' && ext !== 'xls') {
      setError('Format file tidak didukung. Unggah file Excel dengan ekstensi .xlsx atau .xls.');
      return;
    }
    setParsing(true);
    setSelectedFile(file);
    try {
      const result = await parseRaporExcelFile(file, tahunData);
      setPreview(result);
      if (result.detectedYear) setTahunData(result.detectedYear);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file Excel Rapor Pendidikan.');
      setPreview(null);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview || !activeSchool || !firebaseUser || !profile) return;
    if (preview.indicators.length === 0) {
      setError('Tidak ada indikator yang terbaca untuk disimpan.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveParsedRaporUpload(
        activeSchool.id,
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        selectedFile,
        {
          fileName: preview.fileName,
          fileSize: preview.fileSize,
          sheetNames: preview.sheetNames,
          warnings: preview.warnings,
          tahunData,
        },
        preview.indicators.map((ind) => ({
          ...ind,
          tahunData: ind.tahunData || tahunData,
        })),
      );
      setSuccessMsg(
        `Berhasil menyimpan ${preview.indicators.length} baris indikator asli dari "${preview.fileName}" ke basis data sekolah.`,
      );
      setPreview(null);
      setSelectedFile(null);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil pembacaan Rapor Pendidikan.');
    } finally {
      setSaving(false);
    }
  };

  if (!activeSchool) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-6">
        <p className="text-base font-semibold text-slate-900">Profil Sekolah Belum Tersedia</p>
        <p className="text-sm text-slate-600 mt-2">
          Silakan lengkapi dan simpan identitas sekolah terlebih dahulu sebelum mengunggah file Rapor Pendidikan.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('profil-sekolah')}
          className="mt-5 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C]"
        >
          Buka Profil Sekolah
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Upload Rapor Pendidikan</h1>
          <p className="text-sm text-slate-600 mt-1">
            Unggah file Excel (.xlsx / .xls) Rapor Pendidikan asli. Sistem membaca seluruh worksheet tanpa mengubah nilai sumber.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadRaporTemplateExcel()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Unduh Template Excel
        </button>
      </div>

      {/* Upload Dropzone */}
      <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <div className="mx-auto w-12 h-12 rounded-lg bg-[#E6EEF8] text-[#0F2342] flex items-center justify-center mb-3">
          <Upload className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-900">
          Pilih file Excel Rapor Pendidikan (.xlsx atau .xls)
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Semua worksheet akan dipindai otomatis. Anda dapat memeriksa pratinjau sebelum data disimpan permanen.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={parsing}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C] disabled:opacity-60 transition-colors"
          >
            {parsing ? 'Membaca file...' : 'Pilih File Excel'}
          </button>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="tahun-rapor">Tahun Data:</label>
            <input
              id="tahun-rapor"
              type="text"
              maxLength={10}
              value={tahunData}
              onChange={(e) => setTahunData(e.target.value)}
              className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div role="status" className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('data-indikator')}
            className="font-medium underline whitespace-nowrap"
          >
            Lihat Data Indikator
          </button>
        </div>
      )}

      {/* Preview Before Saving */}
      {preview && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Pratinjau Pembacaan: {preview.fileName}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {preview.sheetNames.length} worksheet · {preview.indicators.length} baris indikator terbaca · {preview.warnings.length} peringatan
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setSelectedFile(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Batalkan
              </button>
              <button
                type="button"
                disabled={saving || preview.indicators.length === 0}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2342] text-white rounded-lg hover:bg-[#16325C] disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Konfirmasi & Simpan ke Database'}
              </button>
            </div>
          </div>

          {preview.warnings.length > 0 && (
            <div className="p-4 bg-amber-50 border-b border-amber-200 space-y-1.5">
              <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Peringatan Pembacaan File
              </p>
              <ul className="list-disc pl-5 space-y-0.5 text-xs text-amber-800">
                {preview.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Worksheet summary strip */}
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
            {preview.sheets.map((s) => (
              <span key={s.sheetName}>
                <strong className="text-slate-800">{s.sheetName}</strong>: {s.indicators.length} baris
              </span>
            ))}
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Worksheet</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Kode</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Indikator</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Subindikator</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600 text-right">Nilai Asli</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Predikat</th>
                  <th className="py-2.5 px-3 font-medium text-slate-600">Label Warna</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.indicators.slice(0, 150).map((ind, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{ind.sheetName}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{ind.kodeIndikator || '-'}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 min-w-[200px]">{ind.namaIndikator}</td>
                    <td className="py-2.5 px-3 text-slate-600 min-w-[180px]">{ind.namaSubindikator || '-'}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {ind.nilaiCapaianRaw}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{ind.predikat || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{ind.labelWarna || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.indicators.length > 150 && (
            <div className="px-5 py-2.5 text-xs text-slate-500 border-t border-slate-100">
              Menampilkan 150 dari {preview.indicators.length} baris pertama untuk pratinjau. Seluruh baris tetap akan disimpan saat dikonfirmasi.
            </div>
          )}
        </div>
      )}

      {/* Upload History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-[#0F172A]">Riwayat File Terunggah</h2>
        </div>
        {uploads.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada file Rapor Pendidikan yang disimpan untuk sekolah ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-medium text-slate-600">Nama File</th>
                  <th className="py-2.5 px-4 font-medium text-slate-600">Tahun</th>
                  <th className="py-2.5 px-4 font-medium text-slate-600 text-right">Indikator</th>
                  <th className="py-2.5 px-4 font-medium text-slate-600 text-right">Peringatan</th>
                  <th className="py-2.5 px-4 font-medium text-slate-600">Worksheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {uploads.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900 flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{u.fileName}</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{u.tahunData}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{u.totalIndicators}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">{u.warningCount}</td>
                    <td className="py-3 px-4 text-slate-500">{u.sheetNames.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
