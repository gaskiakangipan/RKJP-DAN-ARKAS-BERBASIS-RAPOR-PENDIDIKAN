import React, { useEffect, useState } from 'react';
import { Save, BrainCircuit, Download, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getAuthBearerHeader } from '../../services/firebase';
import { deleteRkjpDoc, saveRkjpDoc } from '../../services/db';
import type {
  AnalysisReport,
  ExportTemplateConfig,
  NavSectionId,
  RkjpDocument,
  SchoolProfile,
} from '../../types/askia';
import { exportRkjpExcel, exportRkjpPdf, exportRkjpWord } from '../../utils/exportDocs';
import { streamNdjsonFetch } from '../../utils/http';

interface GeneratorRkjpViewProps {
  school: SchoolProfile | null;
  analyses: AnalysisReport[];
  rkjpDocs: RkjpDocument[];
  initialDocId?: string | null;
  templateConfig: ExportTemplateConfig;
  onSaved: () => Promise<void>;
  onNavigate: (id: NavSectionId) => void;
}

const EMPTY_RKJP = {
  judul: 'Rencana Kerja Jangka Panjang (RKJP)',
  periodeMulai: '2026',
  periodeSelesai: '2034',
  status: 'draft' as 'draft' | 'final',
  visi: '',
  misi: '',
  analisisKondisi: '',
  analisisRapor: '',
  permasalahan: '',
  akarMasalah: '',
  tujuanStrategis: '',
  sasaranPengembangan: '',
  programPrioritas: '',
  indikatorKeberhasilan: '',
  targetCapaian: '',
  tahapanPelaksanaan: '',
  monitoringEvaluasi: '',
};

export function GeneratorRkjpView({
  school,
  analyses,
  rkjpDocs,
  initialDocId,
  templateConfig,
  onSaved,
  onNavigate,
}: GeneratorRkjpViewProps) {
  const { firebaseUser, profile } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(initialDocId || null);
  const [form, setForm] = useState(EMPTY_RKJP);
  const [saving, setSaving] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const targetId = initialDocId ?? editingId;
    if (targetId) {
      const found = rkjpDocs.find((d) => d.id === targetId);
      if (found) {
        setEditingId(found.id);
        setForm({
          judul: found.judul,
          periodeMulai: found.periodeMulai,
          periodeSelesai: found.periodeSelesai,
          status: found.status,
          visi: found.visi,
          misi: found.misi,
          analisisKondisi: found.analisisKondisi,
          analisisRapor: found.analisisRapor,
          permasalahan: found.permasalahan,
          akarMasalah: found.akarMasalah,
          tujuanStrategis: found.tujuanStrategis,
          sasaranPengembangan: found.sasaranPengembangan,
          programPrioritas: found.programPrioritas,
          indikatorKeberhasilan: found.indikatorKeberhasilan,
          targetCapaian: found.targetCapaian,
          tahapanPelaksanaan: found.tahapanPelaksanaan,
          monitoringEvaluasi: found.monitoringEvaluasi,
        });
      }
    }
  }, [initialDocId, rkjpDocs]);

  const handleNew = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_RKJP,
      judul: school ? `RKJP ${school.namaSekolah}` : 'Rencana Kerja Jangka Panjang (RKJP)',
    });
    setNotice(null);
  };

  const handleGenerateDraftFromAi = async () => {
    if (!school) return;
    const latest = analyses[0];
    if (!latest) {
      setNotice({ type: 'error', text: 'Belum ada hasil Analisis AI Rapor Pendidikan. Jalankan Analisis AI terlebih dahulu.' });
      return;
    }
    setDrafting(true);
    setNotice(null);
    try {
      const headers = await getAuthBearerHeader();
      const payload = await streamNdjsonFetch<{ error?: string; draft?: Partial<typeof EMPTY_RKJP> }>(
        '/api/ai/rkjp-draft',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            school: {
              namaSekolah: school.namaSekolah,
              npsn: school.npsn,
              jenjang: school.jenjang,
              statusSekolah: school.statusSekolah,
              kabupatenKota: school.kabupatenKota,
              provinsi: school.provinsi,
              tahunPelajaran: school.tahunPelajaran,
            },
            periodeMulai: form.periodeMulai,
            periodeSelesai: form.periodeSelesai,
            ringkasanAnalisis: latest.ringkasanEksekutif,
            prioritas: latest.indikatorPrioritas.map((p) => `${p.kodeIndikator}: ${p.namaIndikator} — ${p.kesenjangan}`),
            akarMasalah: latest.akarMasalah.map((a) => `${a.kodeIndikator}: ${a.masalahUtama} (${a.dugaanAkarMasalah})`),
            rekomendasi: latest.rekomendasiProgram.map((r) => `${r.namaProgram}: ${r.kegiatanUtama}`),
          }),
        },
      );
      if (!payload.draft) {
        throw new Error(payload.error || 'Gagal menyusun draf RKJP.');
      }
      setForm((prev) => ({ ...prev, ...payload.draft }));
      setNotice({ type: 'success', text: 'Draf RKJP berhasil diisi dari analisis AI. Silakan tinjau, lengkapi, dan simpan.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal membuat draf RKJP.' });
    } finally {
      setDrafting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school || !firebaseUser || !profile) return;
    if (!form.judul.trim()) {
      setNotice({ type: 'error', text: 'Judul dokumen RKJP wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const saved = await saveRkjpDoc(
        school.id,
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        editingId,
        form,
      );
      setEditingId(saved.id);
      setNotice({ type: 'success', text: 'Dokumen RKJP berhasil disimpan ke basis data.' });
      await onSaved();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menyimpan dokumen RKJP.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!school || !firebaseUser || !profile || !editingId) return;
    try {
      await deleteRkjpDoc(school.id, firebaseUser.uid, profile.displayName || 'Pengguna', editingId, form.judul);
      handleNew();
      await onSaved();
      setNotice({ type: 'success', text: 'Dokumen RKJP dihapus.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus dokumen.' });
    }
  };

  const currentDocObj: RkjpDocument | null = school
    ? {
        id: editingId || 'draft',
        schoolId: school.id,
        ...form,
        createdBy: firebaseUser?.uid || '',
        updatedBy: firebaseUser?.uid || '',
      }
    : null;

  if (!school) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-6">
        <p className="text-base font-semibold text-slate-900">Profil Sekolah Belum Lengkap</p>
        <p className="text-sm text-slate-600 mt-2">Silakan isi Profil Sekolah sebelum menyusun dokumen RKJP.</p>
        <button type="button" onClick={() => onNavigate('profil-sekolah')} className="mt-5 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg">
          Isi Profil Sekolah
        </button>
      </div>
    );
  }

  const textareas: { key: keyof typeof EMPTY_RKJP; label: string; rows?: number }[] = [
    { key: 'visi', label: '01. Visi Sekolah', rows: 3 },
    { key: 'misi', label: '02. Misi Sekolah', rows: 4 },
    { key: 'analisisKondisi', label: '03. Analisis Kondisi Sekolah', rows: 4 },
    { key: 'analisisRapor', label: '04. Analisis Rapor Pendidikan', rows: 4 },
    { key: 'permasalahan', label: '05. Permasalahan', rows: 4 },
    { key: 'akarMasalah', label: '06. Akar Masalah', rows: 4 },
    { key: 'tujuanStrategis', label: '07. Tujuan Strategis', rows: 3 },
    { key: 'sasaranPengembangan', label: '08. Sasaran Pengembangan', rows: 3 },
    { key: 'programPrioritas', label: '09. Program Prioritas', rows: 5 },
    { key: 'indikatorKeberhasilan', label: '10. Indikator Keberhasilan', rows: 4 },
    { key: 'targetCapaian', label: '11. Target Capaian', rows: 4 },
    { key: 'tahapanPelaksanaan', label: '12. Tahapan Pelaksanaan', rows: 4 },
    { key: 'monitoringEvaluasi', label: '13. Monitoring dan Evaluasi', rows: 4 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Generator RKJP</h1>
          <p className="text-sm text-slate-600 mt-1">
            Susun, edit, simpan, dan ekspor dokumen Rencana Kerja Jangka Panjang dengan periode yang dapat dikonfigurasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNew}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Dokumen Baru
          </button>
          <button
            type="button"
            disabled={drafting}
            onClick={handleGenerateDraftFromAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#E6EEF8] text-[#0F2342] hover:bg-blue-100 rounded-lg disabled:opacity-60"
          >
            <BrainCircuit className="w-4 h-4" />
            {drafting ? 'Menyusun Draf...' : 'Buat Draf dari Analisis AI'}
          </button>
        </div>
      </div>

      {/* Switcher + Exports */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="rkjp-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Dokumen Tersimpan:
          </label>
          <select
            id="rkjp-select"
            value={editingId || ''}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) handleNew();
              else {
                const found = rkjpDocs.find((d) => d.id === id);
                if (found) {
                  setEditingId(found.id);
                  setForm({
                    judul: found.judul,
                    periodeMulai: found.periodeMulai,
                    periodeSelesai: found.periodeSelesai,
                    status: found.status,
                    visi: found.visi,
                    misi: found.misi,
                    analisisKondisi: found.analisisKondisi,
                    analisisRapor: found.analisisRapor,
                    permasalahan: found.permasalahan,
                    akarMasalah: found.akarMasalah,
                    tujuanStrategis: found.tujuanStrategis,
                    sasaranPengembangan: found.sasaranPengembangan,
                    programPrioritas: found.programPrioritas,
                    indikatorKeberhasilan: found.indikatorKeberhasilan,
                    targetCapaian: found.targetCapaian,
                    tahapanPelaksanaan: found.tahapanPelaksanaan,
                    monitoringEvaluasi: found.monitoringEvaluasi,
                  });
                }
              }
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 max-w-xs"
          >
            <option value="">-- Buat Draf Baru --</option>
            {rkjpDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.judul} ({d.periodeMulai}–{d.periodeSelesai})
              </option>
            ))}
          </select>
        </div>

        {currentDocObj && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportRkjpExcel(school, currentDocObj)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportRkjpWord(school, currentDocObj, templateConfig)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              onClick={() => exportRkjpPdf(school, currentDocObj, templateConfig)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        )}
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

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {/* Header Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pb-5 border-b border-slate-100">
          <div className="md:col-span-6">
            <label htmlFor="rkjp-judul" className="block text-xs font-medium text-slate-700 mb-1.5">
              Judul Dokumen RKJP
            </label>
            <input
              id="rkjp-judul"
              type="text"
              value={form.judul}
              onChange={(e) => setForm({ ...form, judul: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="rkjp-mulai" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tahun Mulai
            </label>
            <input
              id="rkjp-mulai"
              type="text"
              maxLength={10}
              value={form.periodeMulai}
              onChange={(e) => setForm({ ...form, periodeMulai: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="rkjp-selesai" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tahun Selesai
            </label>
            <input
              id="rkjp-selesai"
              type="text"
              maxLength={10}
              value={form.periodeSelesai}
              onChange={(e) => setForm({ ...form, periodeSelesai: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="rkjp-status" className="block text-xs font-medium text-slate-700 mb-1.5">
              Status
            </label>
            <select
              id="rkjp-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'final' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="draft">Draft</option>
              <option value="final">Final</option>
            </select>
          </div>
        </div>

        {/* 13 Sections */}
        <div className="space-y-5">
          {textareas.map((f) => (
            <div key={f.key}>
              <label htmlFor={`rkjp-${f.key}`} className="block text-xs font-semibold text-slate-800 mb-1.5">
                {f.label}
              </label>
              <textarea
                id={`rkjp-${f.key}`}
                rows={f.rows || 4}
                value={String(form[f.key] || '')}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={`Tuliskan ${f.label.toLowerCase()}...`}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 leading-relaxed"
              />
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {editingId ? (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Dokumen
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Dokumen RKJP'}
          </button>
        </div>
      </form>
    </div>
  );
}
