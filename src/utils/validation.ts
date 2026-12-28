// Validation constants synchronized with firebase-blueprint.json

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const NPSN_REGEX = /^[0-9]{8}$/;

export const SCHOOL_LIMITS = {
  namaSekolah: { min: 2, max: 200 },
  npsn: { exact: 8 },
  alamat: { min: 3, max: 400 },
  desaKelurahan: { min: 2, max: 120 },
  kecamatan: { min: 2, max: 120 },
  kabupatenKota: { min: 2, max: 120 },
  provinsi: { min: 2, max: 120 },
  namaKepalaSekolah: { min: 2, max: 150 },
  tahunPelajaran: { min: 4, max: 20 },
  tahunAnggaran: { min: 4, max: 10 },
} as const;

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  admin_sekolah: 'Admin Sekolah',
  kepala_sekolah: 'Kepala Sekolah',
  operator_sekolah: 'Operator Sekolah',
};

export interface SchoolFormInput {
  namaSekolah: string;
  npsn: string;
  jenjang: string;
  statusSekolah: string;
  alamat: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  namaKepalaSekolah: string;
  tahunPelajaran: string;
  tahunAnggaran: string;
}

export function validateSchoolForm(input: SchoolFormInput): Record<string, string> {
  const errors: Record<string, string> = {};

  const checkLen = (key: keyof SchoolFormInput, label: string, min: number, max: number) => {
    const val = (input[key] || '').trim();
    if (val.length < min) {
      errors[key] = `${label} wajib diisi minimal ${min} karakter.`;
    } else if (val.length > max) {
      errors[key] = `${label} maksimal ${max} karakter.`;
    }
  };

  checkLen('namaSekolah', 'Nama sekolah', SCHOOL_LIMITS.namaSekolah.min, SCHOOL_LIMITS.namaSekolah.max);
  const npsn = (input.npsn || '').trim();
  if (!NPSN_REGEX.test(npsn)) {
    errors.npsn = 'NPSN harus terdiri dari tepat 8 digit angka.';
  }
  if (!['PAUD', 'SD', 'MI', 'SMP', 'MTs', 'SMA', 'MA', 'SMK', 'SLB'].includes(input.jenjang)) {
    errors.jenjang = 'Pilih jenjang pendidikan yang valid.';
  }
  if (!['Negeri', 'Swasta'].includes(input.statusSekolah)) {
    errors.statusSekolah = 'Pilih status sekolah (Negeri atau Swasta).';
  }
  checkLen('alamat', 'Alamat', SCHOOL_LIMITS.alamat.min, SCHOOL_LIMITS.alamat.max);
  checkLen('desaKelurahan', 'Desa/kelurahan', SCHOOL_LIMITS.desaKelurahan.min, SCHOOL_LIMITS.desaKelurahan.max);
  checkLen('kecamatan', 'Kecamatan', SCHOOL_LIMITS.kecamatan.min, SCHOOL_LIMITS.kecamatan.max);
  checkLen('kabupatenKota', 'Kabupaten/kota', SCHOOL_LIMITS.kabupatenKota.min, SCHOOL_LIMITS.kabupatenKota.max);
  checkLen('provinsi', 'Provinsi', SCHOOL_LIMITS.provinsi.min, SCHOOL_LIMITS.provinsi.max);
  checkLen('namaKepalaSekolah', 'Nama kepala sekolah', SCHOOL_LIMITS.namaKepalaSekolah.min, SCHOOL_LIMITS.namaKepalaSekolah.max);
  checkLen('tahunPelajaran', 'Tahun pelajaran', SCHOOL_LIMITS.tahunPelajaran.min, SCHOOL_LIMITS.tahunPelajaran.max);
  checkLen('tahunAnggaran', 'Tahun anggaran', SCHOOL_LIMITS.tahunAnggaran.min, SCHOOL_LIMITS.tahunAnggaran.max);

  return errors;
}

export function sanitizeString(value: unknown, maxLength: number): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, maxLength);
}

export function sanitizeSafeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 120);
  return cleaned || `doc-${Date.now()}`;
}

export function canEditDocuments(role?: string): boolean {
  return ['super_admin', 'admin_sekolah', 'kepala_sekolah', 'operator_sekolah'].includes(role || '');
}

export function canManageMembers(role?: string): boolean {
  return ['super_admin', 'admin_sekolah'].includes(role || '');
}
