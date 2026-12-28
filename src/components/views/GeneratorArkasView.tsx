import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Download, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createOrUpdateArkasDoc,
  deleteArkasDoc,
  deleteArkasItem,
  fetchArkasItems,
  saveArkasItem,
} from '../../services/db';
import type {
  ArkasDocument,
  ArkasItem,
  ExportTemplateConfig,
  NavSectionId,
  RekeningRef,
  RekomendasiProgramItem,
  SchoolProfile,
} from '../../types/askia';
import {
  calculateLineTotal,
  formatRupiah,
  summarizeArkas,
  validateArkasItemLinkage,
} from '../../utils/arkasCalc';
import { exportArkasExcel, exportArkasPdf, exportArkasWord } from '../../utils/exportDocs';

interface GeneratorArkasViewProps {
  school: SchoolProfile | null;
  arkasDocs: ArkasDocument[];
  rekeningRefs: RekeningRef[];
  initialDocId?: string | null;
  prefillProgram?: RekomendasiProgramItem | null;
  onClearPrefill?: () => void;
  templateConfig: ExportTemplateConfig;
  onSaved: () => Promise<void>;
  onNavigate: (id: NavSectionId) => void;
}

const SUMBER_DANA_OPTIONS = ['BOSP Reguler', 'BOSP Kinerja', 'BOSDA', 'Komite / Lainnya'];
const WAKTU_OPTIONS = ['Triwulan 1', 'Triwulan 2', 'Triwulan 3', 'Triwulan 4', 'Januari–Juni', 'Juli–Desember', 'Tahunan'];

export function GeneratorArkasView({
  school,
  arkasDocs,
  rekeningRefs,
  initialDocId,
  prefillProgram,
  onClearPrefill,
  templateConfig,
  onSaved,
  onNavigate,
}: GeneratorArkasViewProps) {
  const { firebaseUser, profile } = useAuth();
  const [selectedArkasId, setSelectedArkasId] = useState<string | null>(initialDocId || arkasDocs[0]?.id || null);
  const [judul, setJudul] = useState('');
  const [tahunAnggaran, setTahunAnggaran] = useState(school?.tahunAnggaran || '2026');
  const [status, setStatus] = useState<'draft' | 'final'>('draft');
  const [items, setItems] = useState<ArkasItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Item editor state
  const [itemForm, setItemForm] = useState({
    id: '' as string,
    program: '',
    kegiatan: '',
    subkegiatan: '',
    kodeRekening: '',
    uraianBelanja: '',
    volume: 1,
    satuan: 'paket',
    hargaSatuan: 0,
    sumberDana: 'BOSP Reguler',
    waktuPelaksanaan: 'Triwulan 1',
    catatan: '',
  });

  useEffect(() => {
    if (initialDocId) setSelectedArkasId(initialDocId);
  }, [initialDocId]);

  useEffect(() => {
    if (prefillProgram) {
      setItemForm((prev) => ({
        ...prev,
        id: '',
        program: prefillProgram.namaProgram,
        kegiatan: prefillProgram.kegiatanUtama,
        subkegiatan: prefillProgram.subkegiatanSaran,
        uraianBelanja: prefillProgram.kegiatanUtama,
        catatan: `Basis Rapor: ${prefillProgram.kodeIndikator}`,
      }));
      onClearPrefill?.();
    }
  }, [prefillProgram]);

  useEffect(() => {
    if (!school) return;
    if (!selectedArkasId) {
      setJudul(`ARKAS ${school.namaSekolah} TA ${school.tahunAnggaran}`);
      setTahunAnggaran(school.tahunAnggaran);
      setStatus('draft');
      setItems([]);
      return;
    }
    const found = arkasDocs.find((d) => d.id === selectedArkasId);
    if (found) {
      setJudul(found.judul);
      setTahunAnggaran(found.tahunAnggaran);
      setStatus(found.status);
    }
    setLoadingItems(true);
    fetchArkasItems(school.id, selectedArkasId)
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoadingItems(false));
  }, [school, selectedArkasId, arkasDocs]);

  if (!school) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-6">
        <p className="text-base font-semibold text-slate-900">Profil Sekolah Belum Lengkap</p>
        <p className="text-sm text-slate-600 mt-2">Isi Profil Sekolah terlebih dahulu sebelum menyusun anggaran ARKAS.</p>
        <button type="button" onClick={() => onNavigate('profil-sekolah')} className="mt-5 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg">
          Isi Profil Sekolah
        </button>
      </div>
    );
  }

  const summary = summarizeArkas(items);
  const currentTotal = calculateLineTotal(itemForm.volume, itemForm.hargaSatuan);
  const formValidationIssues = validateArkasItemLinkage(
    {
      program: itemForm.program,
      kegiatan: itemForm.kegiatan,
      uraianBelanja: itemForm.uraianBelanja,
      volume: itemForm.volume,
      hargaSatuan: itemForm.hargaSatuan,
      kodeRekening: itemForm.kodeRekening,
    },
    rekeningRefs,
  );

  const handleSaveHeader = async () => {
    if (!firebaseUser || !profile) return;
    if (!judul.trim()) {
      setNotice({ type: 'error', text: 'Judul dokumen ARKAS wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const saved = await createOrUpdateArkasDoc(
        school.id,
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        selectedArkasId,
        {
          judul,
          tahunAnggaran,
          status,
          totalAnggaran: summary.totalAnggaran,
          jumlahItem: items.length,
        },
      );
      setSelectedArkasId(saved.id);
      await onSaved();
      setNotice({ type: 'success', text: 'Header dokumen ARKAS berhasil disimpan.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menyimpan header ARKAS.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddOrUpdateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    if (!itemForm.program.trim() || !itemForm.kegiatan.trim() || !itemForm.uraianBelanja.trim()) {
      setNotice({ type: 'error', text: 'Program, Kegiatan, dan Uraian Belanja wajib diisi.' });
      return;
    }
    if (itemForm.volume <= 0 || itemForm.hargaSatuan < 0) {
      setNotice({ type: 'error', text: 'Volume harus > 0 dan Harga Satuan tidak boleh negatif.' });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      let targetArkasId = selectedArkasId;
      if (!targetArkasId) {
        const createdHeader = await createOrUpdateArkasDoc(
          school.id,
          firebaseUser.uid,
          profile.displayName || firebaseUser.email || 'Pengguna',
          null,
          { judul: judul || `ARKAS ${school.namaSekolah}`, tahunAnggaran, status: 'draft', totalAnggaran: 0, jumlahItem: 0 },
        );
        targetArkasId = createdHeader.id;
        setSelectedArkasId(targetArkasId);
      }

      const refMatch = itemForm.kodeRekening.trim()
        ? rekeningRefs.find((r) => r.kodeRekening.trim() === itemForm.kodeRekening.trim())
        : undefined;

      const savedItem = await saveArkasItem(
        school.id,
        targetArkasId,
        firebaseUser.uid,
        itemForm.id || null,
        {
          program: itemForm.program,
          kegiatan: itemForm.kegiatan,
          subkegiatan: itemForm.subkegiatan,
          kodeRekening: itemForm.kodeRekening,
          uraianBelanja: itemForm.uraianBelanja,
          volume: itemForm.volume,
          satuan: itemForm.satuan,
          hargaSatuan: itemForm.hargaSatuan,
          jumlahAnggaran: currentTotal,
          sumberDana: itemForm.sumberDana,
          waktuPelaksanaan: itemForm.waktuPelaksanaan,
          referensiStatus: refMatch ? 'terverifikasi_referensi' : 'manual_belum_referensi',
          catatan: itemForm.catatan,
          orderIndex: itemForm.id
            ? items.find((x) => x.id === itemForm.id)?.orderIndex ?? items.length
            : items.length,
        },
      );

      const nextItems = itemForm.id
        ? items.map((x) => (x.id === savedItem.id ? savedItem : x))
        : [...items, savedItem];
      setItems(nextItems);

      const nextSum = summarizeArkas(nextItems);
      await createOrUpdateArkasDoc(
        school.id,
        firebaseUser.uid,
        profile.displayName || 'Pengguna',
        targetArkasId,
        { judul, tahunAnggaran, status, totalAnggaran: nextSum.totalAnggaran, jumlahItem: nextItems.length },
      );

      setItemForm({
        id: '',
        program: itemForm.program,
        kegiatan: itemForm.kegiatan,
        subkegiatan: '',
        kodeRekening: '',
        uraianBelanja: '',
        volume: 1,
        satuan: 'paket',
        hargaSatuan: 0,
        sumberDana: itemForm.sumberDana,
        waktuPelaksanaan: itemForm.waktuPelaksanaan,
        catatan: '',
      });
      await onSaved();
      setNotice({ type: 'success', text: 'Rincian belanja berhasil disimpan.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menyimpan item belanja.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: ArkasItem) => {
    if (!selectedArkasId || !firebaseUser || !profile) return;
    try {
      await deleteArkasItem(school.id, selectedArkasId, item.id);
      const nextItems = items.filter((i) => i.id !== item.id);
      setItems(nextItems);
      const nextSum = summarizeArkas(nextItems);
      await createOrUpdateArkasDoc(
        school.id,
        firebaseUser.uid,
        profile.displayName || 'Pengguna',
        selectedArkasId,
        { judul, tahunAnggaran, status, totalAnggaran: nextSum.totalAnggaran, jumlahItem: nextItems.length },
      );
      await onSaved();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus item.' });
    }
  };

  const currentHeaderObj: ArkasDocument = {
    id: selectedArkasId || 'draft',
    schoolId: school.id,
    judul,
    tahunAnggaran,
    status,
    totalAnggaran: summary.totalAnggaran,
    jumlahItem: items.length,
    createdBy: firebaseUser?.uid || '',
    updatedBy: firebaseUser?.uid || '',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Generator ARKAS</h1>
          <p className="text-sm text-slate-600 mt-1">
            Perhitungan otomatis volume × harga satuan. Kode rekening &amp; standar harga merujuk hanya pada data resmi yang Anda impor di Pengaturan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedArkasId(null)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            ARKAS Baru
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => exportArkasExcel(school, currentHeaderObj, items, templateConfig)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => exportArkasWord(school, currentHeaderObj, items, templateConfig)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Word
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => exportArkasPdf(school, currentHeaderObj, items, templateConfig)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* Document Header Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-3">
          <label htmlFor="arkas-switcher" className="block text-xs font-medium text-slate-600 mb-1.5">
            Dokumen ARKAS
          </label>
          <select
            id="arkas-switcher"
            value={selectedArkasId || ''}
            onChange={(e) => setSelectedArkasId(e.target.value || null)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">-- Buat ARKAS Baru --</option>
            {arkasDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.judul} ({d.tahunAnggaran})
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-4">
          <label htmlFor="arkas-judul" className="block text-xs font-medium text-slate-600 mb-1.5">
            Judul Dokumen
          </label>
          <input
            id="arkas-judul"
            type="text"
            value={judul}
            onChange={(e) => setJudul(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="arkas-ta" className="block text-xs font-medium text-slate-600 mb-1.5">
            Tahun Anggaran
          </label>
          <input
            id="arkas-ta"
            type="text"
            maxLength={10}
            value={tahunAnggaran}
            onChange={(e) => setTahunAnggaran(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono tabular-nums"
          />
        </div>
        <div className="md:col-span-3 flex items-center gap-2">
          <select
            aria-label="Status dokumen ARKAS"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'final')}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="draft">Draft</option>
            <option value="final">Final</option>
          </select>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveHeader}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2342] text-white rounded-lg hover:bg-[#16325C] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan
          </button>
          {selectedArkasId && (
            <button
              type="button"
              aria-label="Hapus dokumen ARKAS"
              onClick={async () => {
                if (!firebaseUser || !profile) return;
                await deleteArkasDoc(school.id, firebaseUser.uid, profile.displayName || 'Pengguna', selectedArkasId, judul);
                setSelectedArkasId(null);
                await onSaved();
              }}
              className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Anggaran</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#0F2342] mt-1">
            {formatRupiah(summary.totalAnggaran)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jumlah Rincian Belanja</p>
          <p className="text-xl font-semibold tabular-nums text-[#0F172A] mt-1">
            {items.length} baris
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Keterverifikasian Referensi Resmi</p>
          <p className="text-xs text-slate-700 mt-2">
            <strong className="font-mono">{summary.verifiedCount}</strong> cocok referensi ·{' '}
            <strong className="font-mono">{summary.manualCount}</strong> input manual
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Add / Edit Item Form */}
      <form onSubmit={handleAddOrUpdateItem} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            {itemForm.id ? 'Edit Rincian Belanja' : 'Tambah Rincian Kegiatan & Belanja'}
          </h2>
          {rekeningRefs.length > 0 && (
            <select
              aria-label="Pilih dari referensi resmi SSH"
              defaultValue=""
              onChange={(e) => {
                const ref = rekeningRefs.find((r) => r.id === e.target.value);
                if (ref) {
                  setItemForm((prev) => ({
                    ...prev,
                    kodeRekening: ref.kodeRekening,
                    uraianBelanja: ref.uraian,
                    satuan: ref.satuan || prev.satuan,
                    hargaSatuan: ref.hargaStandar,
                  }));
                }
              }}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 text-slate-700 max-w-xs"
            >
              <option value="">Isi cepat dari Referensi SSH ({rekeningRefs.length})</option>
              {rekeningRefs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kodeRekening} — {r.uraian}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Program</label>
            <input
              type="text"
              required
              value={itemForm.program}
              onChange={(e) => setItemForm({ ...itemForm, program: e.target.value })}
              placeholder="Contoh: Pengembangan Standar Proses"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Kegiatan</label>
            <input
              type="text"
              required
              value={itemForm.kegiatan}
              onChange={(e) => setItemForm({ ...itemForm, kegiatan: e.target.value })}
              placeholder="Nama kegiatan"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Subkegiatan</label>
            <input
              type="text"
              value={itemForm.subkegiatan}
              onChange={(e) => setItemForm({ ...itemForm, subkegiatan: e.target.value })}
              placeholder="Opsional"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Kode Rekening (Sesuai Ref. Resmi)</label>
            <input
              type="text"
              value={itemForm.kodeRekening}
              onChange={(e) => setItemForm({ ...itemForm, kodeRekening: e.target.value })}
              placeholder="Kosongkan jika belum dirujuk"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">Uraian Belanja</label>
            <input
              type="text"
              required
              value={itemForm.uraianBelanja}
              onChange={(e) => setItemForm({ ...itemForm, uraianBelanja: e.target.value })}
              placeholder="Uraian barang/jasa yang dibelanjakan"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Volume</label>
            <input
              type="number"
              min="0"
              step="any"
              required
              value={itemForm.volume}
              onChange={(e) => setItemForm({ ...itemForm, volume: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Satuan</label>
            <input
              type="text"
              required
              value={itemForm.satuan}
              onChange={(e) => setItemForm({ ...itemForm, satuan: e.target.value })}
              placeholder="paket, unit, org, rim"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Harga Satuan (Rp)</label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={itemForm.hargaSatuan}
              onChange={(e) => setItemForm({ ...itemForm, hargaSatuan: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Sumber Dana</label>
            <select
              value={itemForm.sumberDana}
              onChange={(e) => setItemForm({ ...itemForm, sumberDana: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {SUMBER_DANA_OPTIONS.map((sd) => (
                <option key={sd} value={sd}>
                  {sd}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Waktu Pelaksanaan</label>
            <select
              value={itemForm.waktuPelaksanaan}
              onChange={(e) => setItemForm({ ...itemForm, waktuPelaksanaan: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {WAKTU_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Jumlah Otomatis (Vol × Harga)</label>
            <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums font-semibold text-[#0F2342]">
              {formatRupiah(currentTotal)}
            </div>
          </div>
        </div>

        {formValidationIssues.length > 0 && itemForm.uraianBelanja.trim() && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              {formValidationIssues.map((msg, i) => (
                <p key={i}>{msg}</p>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          {itemForm.id && (
            <button
              type="button"
              onClick={() =>
                setItemForm({
                  id: '',
                  program: '',
                  kegiatan: '',
                  subkegiatan: '',
                  kodeRekening: '',
                  uraianBelanja: '',
                  volume: 1,
                  satuan: 'paket',
                  hargaSatuan: 0,
                  sumberDana: 'BOSP Reguler',
                  waktuPelaksanaan: 'Triwulan 1',
                  catatan: '',
                })
              }
              className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Batal Edit
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2342] text-white rounded-lg hover:bg-[#16325C] disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            {itemForm.id ? 'Perbarui Baris' : 'Tambahkan ke ARKAS'}
          </button>
        </div>
      </form>

      {/* Line Items Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loadingItems ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat rincian anggaran...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada rincian belanja pada dokumen ARKAS ini. Tambahkan item menggunakan formulir di atas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 font-medium text-slate-600">Program / Kegiatan</th>
                  <th className="py-3 px-3 font-medium text-slate-600">Kode Rek.</th>
                  <th className="py-3 px-3 font-medium text-slate-600">Uraian Belanja</th>
                  <th className="py-3 px-3 font-medium text-slate-600 text-right">Volume</th>
                  <th className="py-3 px-3 font-medium text-slate-600 text-right">Harga Satuan</th>
                  <th className="py-3 px-3 font-medium text-slate-600 text-right">Jumlah</th>
                  <th className="py-3 px-3 font-medium text-slate-600">Sumber / Waktu</th>
                  <th className="py-3 px-3 font-medium text-slate-600 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-3 min-w-[200px]">
                      <p className="font-medium text-slate-900">{item.program}</p>
                      <p className="text-slate-500 mt-0.5">{item.kegiatan}</p>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {item.kodeRekening || '-'}
                      <p className="text-[11px] font-sans text-slate-400">
                        {item.referensiStatus === 'terverifikasi_referensi' ? 'Sesuai Ref.' : 'Manual'}
                      </p>
                    </td>
                    <td className="py-3 px-3 min-w-[180px] text-slate-800">{item.uraianBelanja}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {item.volume} {item.satuan}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatRupiah(item.hargaSatuan)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F2342] whitespace-nowrap">
                      {formatRupiah(item.jumlahAnggaran)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                      <p>{item.sumberDana}</p>
                      <p className="text-slate-400">{item.waktuPelaksanaan}</p>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setItemForm({
                            id: item.id,
                            program: item.program,
                            kegiatan: item.kegiatan,
                            subkegiatan: item.subkegiatan,
                            kodeRekening: item.kodeRekening,
                            uraianBelanja: item.uraianBelanja,
                            volume: item.volume,
                            satuan: item.satuan,
                            hargaSatuan: item.hargaSatuan,
                            sumberDana: item.sumberDana,
                            waktuPelaksanaan: item.waktuPelaksanaan,
                            catatan: item.catatan,
                          })
                        }
                        className="text-blue-700 hover:underline mr-2.5"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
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
