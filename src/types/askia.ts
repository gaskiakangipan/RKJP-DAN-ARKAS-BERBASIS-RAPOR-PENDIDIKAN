export type UserRole =
  | 'super_admin'
  | 'admin_sekolah'
  | 'kepala_sekolah'
  | 'operator_sekolah';

export type SchoolRole = Exclude<UserRole, 'super_admin'>;

export type EducationLevel =
  | 'PAUD'
  | 'SD'
  | 'MI'
  | 'SMP'
  | 'MTs'
  | 'SMA'
  | 'MA'
  | 'SMK'
  | 'SLB';

export type SchoolStatus = 'Negeri' | 'Swasta';

export type NavSectionId =
  | 'dashboard'
  | 'profil-sekolah'
  | 'upload-rapor'
  | 'data-indikator'
  | 'analisis-rapor'
  | 'prioritas-pembenahan'
  | 'akar-masalah'
  | 'rekomendasi-program'
  | 'generator-rkjp'
  | 'generator-arkas'
  | 'dokumen-saya'
  | 'riwayat-aktivitas'
  | 'pengaturan';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  schoolId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolProfile {
  id: string;
  ownerId: string;
  namaSekolah: string;
  npsn: string;
  jenjang: EducationLevel;
  statusSekolah: SchoolStatus;
  alamat: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  namaKepalaSekolah: string;
  tahunPelajaran: string;
  tahunAnggaran: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolMember {
  uid: string;
  email: string;
  displayName: string;
  role: SchoolRole;
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RaporUpload {
  id: string;
  schoolId: string;
  fileName: string;
  fileSize: number;
  sheetNames: string[];
  totalIndicators: number;
  warningCount: number;
  warnings: string[];
  tahunData: string;
  uploadedBy: string;
  storagePath: string;
  status: 'verified' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RaporIndicator {
  id: string;
  schoolId: string;
  uploadId: string;
  sheetName: string;
  kodeIndikator: string;
  namaIndikator: string;
  namaSubindikator: string;
  nilaiCapaian: number | null;
  nilaiCapaianRaw: string;
  targetCapaian: number | null;
  predikat: string;
  labelWarna: string;
  tahunData: string;
  orderIndex: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrioritasItem {
  indikatorRefId: string;
  kodeIndikator: string;
  namaIndikator: string;
  peringkatPrioritas: number;
  tingkatUrgensi: 'Tinggi' | 'Sedang' | 'Rendah';
  faktaCapaian: string;
  kesenjangan: string;
  interpretasi: string;
  rekomendasiAwal: string;
}

export interface AkarMasalahItem {
  indikatorRefId: string;
  kodeIndikator: string;
  namaIndikator: string;
  masalahUtama: string;
  faktaBukti: string;
  dugaanAkarMasalah: string;
  kategoriPenyebab: string;
  tingkatKeyakinan: 'Berbasis Bukti Langsung' | 'Perlu Verifikasi Sekolah';
}

export interface RekomendasiProgramItem {
  indikatorRefId: string;
  kodeIndikator: string;
  namaProgram: string;
  kegiatanUtama: string;
  subkegiatanSaran: string;
  sasaran: string;
  indikatorKeberhasilan: string;
  targetPeningkatan: string;
  alasanPrioritas: string;
  basisSumber: string;
}

export interface AnalysisReport {
  id: string;
  schoolId: string;
  uploadId: string;
  title: string;
  ringkasanEksekutif: string;
  faktaUtama: string[];
  interpretasiUmum: string[];
  indikatorPrioritas: PrioritasItem[];
  akarMasalah: AkarMasalahItem[];
  rekomendasiProgram: RekomendasiProgramItem[];
  catatanKeterbatasan: string;
  modelUsed: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RkjpDocument {
  id: string;
  schoolId: string;
  judul: string;
  periodeMulai: string;
  periodeSelesai: string;
  status: 'draft' | 'final';
  visi: string;
  misi: string;
  analisisKondisi: string;
  analisisRapor: string;
  permasalahan: string;
  akarMasalah: string;
  tujuanStrategis: string;
  sasaranPengembangan: string;
  programPrioritas: string;
  indikatorKeberhasilan: string;
  targetCapaian: string;
  tahapanPelaksanaan: string;
  monitoringEvaluasi: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ArkasDocument {
  id: string;
  schoolId: string;
  judul: string;
  tahunAnggaran: string;
  status: 'draft' | 'final';
  totalAnggaran: number;
  jumlahItem: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ArkasItem {
  id: string;
  schoolId: string;
  arkasId: string;
  program: string;
  kegiatan: string;
  subkegiatan: string;
  kodeRekening: string;
  uraianBelanja: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  jumlahAnggaran: number;
  sumberDana: string;
  waktuPelaksanaan: string;
  referensiStatus: 'terverifikasi_referensi' | 'manual_belum_referensi';
  catatan: string;
  orderIndex: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RekeningRef {
  id: string;
  schoolId: string;
  kodeRekening: string;
  uraian: string;
  satuan: string;
  hargaStandar: number;
  sumberDokumen: string;
  tahunBerlaku: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  schoolId: string;
  actorUid: string;
  actorName: string;
  action: string;
  module: string;
  targetName: string;
  detail: string;
  createdAt?: unknown;
}

export interface ParsedSheetPreview {
  sheetName: string;
  detectedHeaders: string[];
  headerRowIndex: number;
  rowCount: number;
  indicators: Omit<RaporIndicator, 'id' | 'schoolId' | 'uploadId' | 'createdBy' | 'createdAt' | 'updatedAt'>[];
  warnings: string[];
}

export interface ParseRaporResult {
  fileName: string;
  fileSize: number;
  sheetNames: string[];
  sheets: ParsedSheetPreview[];
  indicators: Omit<RaporIndicator, 'id' | 'schoolId' | 'uploadId' | 'createdBy' | 'createdAt' | 'updatedAt'>[];
  warnings: string[];
  detectedYear: string;
}

export interface ExportTemplateConfig {
  kopInstansi: string;
  kopDinas: string;
  tempatPenetapan: string;
  jabatanPenandatangan: string;
  nipKepalaSekolah: string;
  accentColorHex: string;
}
