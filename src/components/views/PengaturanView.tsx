import React, { useEffect, useState } from 'react';
import { Save, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchSchoolMembers,
  removeSchoolMember,
  saveRekeningRef,
  saveSchoolMember,
} from '../../services/db';
import type {
  ExportTemplateConfig,
  RekeningRef,
  SchoolMember,
  SchoolProfile,
} from '../../types/askia';
import { canManageMembers, ROLE_LABELS } from '../../utils/validation';
import { formatRupiah } from '../../utils/arkasCalc';

interface PengaturanViewProps {
  school: SchoolProfile | null;
  rekeningRefs: RekeningRef[];
  templateConfig: ExportTemplateConfig;
  onUpdateTemplate: (cfg: ExportTemplateConfig) => void;
  onRefsChanged: () => Promise<void>;
}

export function PengaturanView({
  school,
  rekeningRefs,
  templateConfig,
  onUpdateTemplate,
  onRefsChanged,
}: PengaturanViewProps) {
  const { firebaseUser, profile } = useAuth();
  const [members, setMembers] = useState<SchoolMember[]>([]);
  const [tpl, setTpl] = useState<ExportTemplateConfig>(templateConfig);
  const [notice, setNotice] = useState<string | null>(null);

  const [newRef, setNewRef] = useState({
    kodeRekening: '',
    uraian: '',
    satuan: 'paket',
    hargaStandar: 0,
    sumberDokumen: '',
    tahunBerlaku: school?.tahunAnggaran || '2026',
  });

  const [memberForm, setMemberForm] = useState({
    uid: '',
    email: '',
    displayName: '',
    role: 'operator_sekolah' as 'admin_sekolah' | 'kepala_sekolah' | 'operator_sekolah',
  });

  useEffect(() => {
    setTpl(templateConfig);
  }, [templateConfig]);

  useEffect(() => {
    if (!school) return;
    fetchSchoolMembers(school.id)
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [school]);

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTemplate(tpl);
    setNotice('Pengaturan template ekspor dokumen berhasil diperbarui.');
  };

  const handleAddRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school || !firebaseUser) return;
    if (!newRef.kodeRekening.trim() || !newRef.uraian.trim() || !newRef.sumberDokumen.trim()) return;
    await saveRekeningRef(school.id, firebaseUser.uid, newRef);
    setNewRef({
      kodeRekening: '',
      uraian: '',
      satuan: 'paket',
      hargaStandar: 0,
      sumberDokumen: '',
      tahunBerlaku: school.tahunAnggaran,
    });
    await onRefsChanged();
    setNotice('Referensi kode rekening & standar harga resmi berhasil ditambahkan.');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!school || !firebaseUser) return;
    if (!memberForm.uid.trim() || !memberForm.email.trim()) return;
    await saveSchoolMember(school.id, firebaseUser.uid, memberForm);
    const updated = await fetchSchoolMembers(school.id);
    setMembers(updated);
    setMemberForm({ uid: '', email: '', displayName: '', role: 'operator_sekolah' });
    setNotice('Anggota tim sekolah berhasil ditambahkan.');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-xl font-semibold text-[#0F172A]">Pengaturan</h1>
        <p className="text-sm text-slate-600 mt-1">
          Kelola template kop dokumen ekspor, referensi resmi kode rekening/SSH, dan hak akses tim sekolah.
        </p>
      </div>

      {notice && (
        <div role="status" className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Template Ekspor */}
      <form onSubmit={handleSaveTemplate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">Template Kop &amp; Penandatangan Ekspor</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Diterapkan pada file ekspor Excel, Word, dan PDF dokumen RKJP serta ARKAS.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Kop Instansi</label>
            <input
              type="text"
              value={tpl.kopInstansi}
              onChange={(e) => setTpl({ ...tpl, kopInstansi: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Kop Dinas</label>
            <input
              type="text"
              value={tpl.kopDinas}
              onChange={(e) => setTpl({ ...tpl, kopDinas: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Tempat Penetapan</label>
            <input
              type="text"
              value={tpl.tempatPenetapan}
              onChange={(e) => setTpl({ ...tpl, tempatPenetapan: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">NIP Kepala Sekolah (Opsional)</label>
            <input
              type="text"
              value={tpl.nipKepalaSekolah}
              onChange={(e) => setTpl({ ...tpl, nipKepalaSekolah: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2342] text-white rounded-lg hover:bg-[#16325C]"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Template
          </button>
        </div>
      </form>

      {/* Referensi Rekening & SSH Resmi */}
      {school && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Referensi Resmi Kode Rekening &amp; Standar Harga (SSH)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Masukkan hanya kode rekening dan harga standar resmi dari regulasi daerah/Kemendikbud. Generator ARKAS akan memvalidasi input terhadap daftar ini.
            </p>
          </div>
          <form onSubmit={handleAddRef} className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Kode rekening"
              value={newRef.kodeRekening}
              onChange={(e) => setNewRef({ ...newRef, kodeRekening: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              required
              placeholder="Uraian rekening/barang"
              value={newRef.uraian}
              onChange={(e) => setNewRef({ ...newRef, uraian: e.target.value })}
              className="md:col-span-2 px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="number"
              min="0"
              placeholder="Harga standar (Rp)"
              value={newRef.hargaStandar}
              onChange={(e) => setNewRef({ ...newRef, hargaStandar: Number(e.target.value) })}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
            />
            <input
              type="text"
              required
              placeholder="Sumber dokumen resmi"
              value={newRef.sumberDokumen}
              onChange={(e) => setNewRef({ ...newRef, sumberDokumen: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#0F2342] text-white font-medium rounded-lg hover:bg-[#16325C]"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </form>

          {rekeningRefs.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada referensi resmi yang dimasukkan.</p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-medium text-slate-600">Kode</th>
                    <th className="py-2.5 px-3 font-medium text-slate-600">Uraian</th>
                    <th className="py-2.5 px-3 font-medium text-slate-600 text-right">Harga Standar</th>
                    <th className="py-2.5 px-3 font-medium text-slate-600">Sumber Dokumen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rekeningRefs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{r.kodeRekening}</td>
                      <td className="py-2.5 px-3 text-slate-900">{r.uraian}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatRupiah(r.hargaStandar)}</td>
                      <td className="py-2.5 px-3 text-slate-500">{r.sumberDokumen} ({r.tahunBerlaku})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Multi-User Role Management */}
      {school && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Manajemen Hak Akses Tim Sekolah</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Peran Anda saat ini: <strong className="text-slate-800">{ROLE_LABELS[profile?.role || ''] || 'Admin Sekolah'}</strong> · UID Anda:{' '}
              <span className="font-mono text-slate-700">{firebaseUser?.uid}</span>
            </p>
          </div>

          {canManageMembers(profile?.role) && (
            <form onSubmit={handleAddMember} className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="UID Firebase pengguna"
                value={memberForm.uid}
                onChange={(e) => setMemberForm({ ...memberForm, uid: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <input
                type="email"
                required
                placeholder="Email pengguna"
                value={memberForm.email}
                onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Nama lengkap"
                value={memberForm.displayName}
                onChange={(e) => setMemberForm({ ...memberForm, displayName: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={memberForm.role}
                onChange={(e) =>
                  setMemberForm({
                    ...memberForm,
                    role: e.target.value as 'admin_sekolah' | 'kepala_sekolah' | 'operator_sekolah',
                  })
                }
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="admin_sekolah">Admin Sekolah</option>
                <option value="kepala_sekolah">Kepala Sekolah</option>
                <option value="operator_sekolah">Operator Sekolah</option>
              </select>
              <button
                type="submit"
                className="px-3 py-2 bg-[#0F2342] text-white font-medium rounded-lg hover:bg-[#16325C]"
              >
                Tambah Anggota
              </button>
            </form>
          )}

          {members.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada anggota tambahan di luar pemilik sekolah.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {members.map((m) => (
                <div key={m.uid} className="p-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-medium text-slate-900">{m.displayName} ({m.email})</p>
                    <p className="text-slate-500 font-mono">{ROLE_LABELS[m.role]} · UID: {m.uid}</p>
                  </div>
                  {canManageMembers(profile?.role) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await removeSchoolMember(school.id, m.uid);
                        setMembers((prev) => prev.filter((x) => x.uid !== m.uid));
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                      aria-label={`Hapus ${m.displayName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
