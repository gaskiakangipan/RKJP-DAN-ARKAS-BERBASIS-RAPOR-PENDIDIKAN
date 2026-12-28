import React, { useEffect, useState } from 'react';
import { Save, Plus, Building2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveSchoolProfile } from '../../services/db';
import type { EducationLevel, SchoolStatus } from '../../types/askia';
import { validateSchoolForm, type SchoolFormInput } from '../../utils/validation';

const LEVELS: EducationLevel[] = ['PAUD', 'SD', 'MI', 'SMP', 'MTs', 'SMA', 'MA', 'SMK', 'SLB'];

const EMPTY_FORM: SchoolFormInput = {
  namaSekolah: '',
  npsn: '',
  jenjang: 'SD',
  statusSekolah: 'Negeri',
  alamat: '',
  desaKelurahan: '',
  kecamatan: '',
  kabupatenKota: '',
  provinsi: '',
  namaKepalaSekolah: '',
  tahunPelajaran: '2026/2027',
  tahunAnggaran: '2026',
};

export function ProfilSekolahView({ onSaved }: { onSaved?: () => void }) {
  const { firebaseUser, profile, schools, activeSchool, refreshSchools, selectSchool } = useAuth();
  const [creatingNew, setCreatingNew] = useState(!activeSchool);
  const [form, setForm] = useState<SchoolFormInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (activeSchool && !creatingNew) {
      setForm({
        namaSekolah: activeSchool.namaSekolah,
        npsn: activeSchool.npsn,
        jenjang: activeSchool.jenjang,
        statusSekolah: activeSchool.statusSekolah,
        alamat: activeSchool.alamat,
        desaKelurahan: activeSchool.desaKelurahan,
        kecamatan: activeSchool.kecamatan,
        kabupatenKota: activeSchool.kabupatenKota,
        provinsi: activeSchool.provinsi,
        namaKepalaSekolah: activeSchool.namaKepalaSekolah,
        tahunPelajaran: activeSchool.tahunPelajaran,
        tahunAnggaran: activeSchool.tahunAnggaran,
      });
    } else if (creatingNew) {
      setForm(EMPTY_FORM);
    }
  }, [activeSchool, creatingNew]);

  const handleChange = (key: keyof SchoolFormInput, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const valErrors = validateSchoolForm(form);
    if (Object.keys(valErrors).length > 0) {
      setErrors(valErrors);
      setNotice({ type: 'error', text: 'Mohon periksa kembali kolom yang ditandai merah.' });
      return;
    }
    if (!firebaseUser || !profile) return;

    setSaving(true);
    try {
      const targetId = creatingNew ? null : activeSchool?.id || null;
      const saved = await saveSchoolProfile(
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        targetId,
        {
          namaSekolah: form.namaSekolah,
          npsn: form.npsn,
          jenjang: form.jenjang as EducationLevel,
          statusSekolah: form.statusSekolah as SchoolStatus,
          alamat: form.alamat,
          desaKelurahan: form.desaKelurahan,
          kecamatan: form.kecamatan,
          kabupatenKota: form.kabupatenKota,
          provinsi: form.provinsi,
          namaKepalaSekolah: form.namaKepalaSekolah,
          tahunPelajaran: form.tahunPelajaran,
          tahunAnggaran: form.tahunAnggaran,
        },
      );
      setCreatingNew(false);
      await refreshSchools(saved.id);
      setNotice({ type: 'success', text: 'Profil sekolah berhasil disimpan ke basis data.' });
      onSaved?.();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah.',
      });
    } finally {
      setSaving(false);
    }
  };

  const field = (
    key: keyof SchoolFormInput,
    label: string,
    placeholder: string,
    opts?: { maxLength?: number; mono?: boolean; colSpan?: string },
  ) => (
    <div className={opts?.colSpan || ''}>
      <label htmlFor={`school-${key}`} className="block text-xs font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      <input
        id={`school-${key}`}
        type="text"
        value={form[key]}
        maxLength={opts?.maxLength}
        placeholder={placeholder}
        onChange={(e) => handleChange(key, e.target.value)}
        className={`w-full px-3.5 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
          errors[key] ? 'border-red-400' : 'border-slate-300'
        } ${opts?.mono ? 'font-mono tabular-nums' : ''}`}
      />
      {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Profil Sekolah</h1>
          <p className="text-sm text-slate-600 mt-1">
            Identitas resmi satuan pendidikan yang digunakan pada kop dokumen RKJP, ARKAS, dan analisis AI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {schools.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCreatingNew(!creatingNew);
                setNotice(null);
                setErrors({});
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {creatingNew ? (
                <>
                  <Building2 className="w-3.5 h-3.5" />
                  Kembali ke Sekolah Aktif
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Sekolah Baru
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Multi-school selector if user manages > 1 school */}
      {schools.length > 1 && !creatingNew && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <label htmlFor="select-active-school" className="text-xs font-medium text-slate-700 whitespace-nowrap">
            Pilih Sekolah Aktif:
          </label>
          <select
            id="select-active-school"
            value={activeSchool?.id || ''}
            onChange={(e) => selectSchool(e.target.value)}
            className="flex-1 max-w-md px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.namaSekolah} (NPSN {s.npsn})
              </option>
            ))}
          </select>
        </div>
      )}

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

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {field('namaSekolah', 'Nama Sekolah', 'Contoh: SDN Harapan Bangsa 01', { maxLength: 200 })}
          {field('npsn', 'NPSN (8 digit angka)', 'Contoh: 20219876', { maxLength: 8, mono: true })}

          <div>
            <label htmlFor="school-jenjang" className="block text-xs font-medium text-slate-700 mb-1.5">
              Jenjang Pendidikan
            </label>
            <select
              id="school-jenjang"
              value={form.jenjang}
              onChange={(e) => handleChange('jenjang', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="school-status" className="block text-xs font-medium text-slate-700 mb-1.5">
              Status Sekolah
            </label>
            <select
              id="school-status"
              value={form.statusSekolah}
              onChange={(e) => handleChange('statusSekolah', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="Negeri">Negeri</option>
              <option value="Swasta">Swasta</option>
            </select>
          </div>

          {field('alamat', 'Alamat Lengkap', 'Nama jalan, RT/RW, nomor', { maxLength: 400, colSpan: 'md:col-span-2' })}
          {field('desaKelurahan', 'Desa / Kelurahan', 'Masukkan nama desa atau kelurahan', { maxLength: 120 })}
          {field('kecamatan', 'Kecamatan', 'Masukkan nama kecamatan', { maxLength: 120 })}
          {field('kabupatenKota', 'Kabupaten / Kota', 'Contoh: Kabupaten Bandung', { maxLength: 120 })}
          {field('provinsi', 'Provinsi', 'Contoh: Jawa Barat', { maxLength: 120 })}
          {field('namaKepalaSekolah', 'Nama Kepala Sekolah', 'Beserta gelar lengkap', { maxLength: 150, colSpan: 'md:col-span-2' })}
          {field('tahunPelajaran', 'Tahun Pelajaran', 'Contoh: 2026/2027', { maxLength: 20, mono: true })}
          {field('tahunAnggaran', 'Tahun Anggaran', 'Contoh: 2026', { maxLength: 10, mono: true })}
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F2342] hover:bg-[#16325C] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : creatingNew ? 'Daftarkan & Simpan Sekolah' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  );
}
