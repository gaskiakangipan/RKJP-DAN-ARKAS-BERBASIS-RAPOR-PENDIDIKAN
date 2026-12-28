import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import type {
  ActivityLog,
  AnalysisReport,
  ArkasDocument,
  ArkasItem,
  RaporIndicator,
  RaporUpload,
  RekeningRef,
  RkjpDocument,
  SchoolMember,
  SchoolProfile,
  UserProfile,
} from '../types/askia';
import { sanitizeSafeId, sanitizeString } from '../utils/validation';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeSafeId(`${prefix}-${Date.now()}-${rand}`);
}

/** Log user activity (non-blocking best-effort after main write succeeds) */
export async function logActivity(
  schoolId: string,
  actorUid: string,
  actorName: string,
  action: string,
  module: string,
  targetName: string,
  detail: string,
): Promise<void> {
  if (!schoolId || !actorUid) return;
  const logId = genId('log');
  const path = `schools/${schoolId}/activityLogs/${logId}`;
  try {
    await setDoc(doc(db, 'schools', schoolId, 'activityLogs', logId), {
      id: logId,
      schoolId,
      actorUid,
      actorName: sanitizeString(actorName, 120),
      action: sanitizeString(action, 80),
      module: sanitizeString(module, 80),
      targetName: sanitizeString(targetName, 250),
      detail: sanitizeString(detail, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Gagal mencatat log aktivitas:', path, err);
  }
}

export async function getOrCreateUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoURL: string,
  isSuperAdminEmail: boolean,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid,
      email: sanitizeString(email, 200),
      displayName: sanitizeString(displayName || email.split('@')[0] || 'Pengguna ASKIA', 120),
      photoURL: sanitizeString(photoURL, 500),
      role: isSuperAdminEmail ? 'super_admin' : 'admin_sekolah',
      schoolId: '',
    };
    await setDoc(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserSchools(uid: string, isSuperAdmin: boolean): Promise<SchoolProfile[]> {
  const path = 'schools';
  try {
    const q = isSuperAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SchoolProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSchoolProfile(
  uid: string,
  actorName: string,
  existingSchoolId: string | null,
  data: Omit<SchoolProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<SchoolProfile> {
  const schoolId = existingSchoolId ? sanitizeSafeId(existingSchoolId) : genId('sch');
  const path = `schools/${schoolId}`;
  try {
    const payload = {
      namaSekolah: sanitizeString(data.namaSekolah, 200),
      npsn: sanitizeString(data.npsn, 8),
      jenjang: data.jenjang,
      statusSekolah: data.statusSekolah,
      alamat: sanitizeString(data.alamat, 400),
      desaKelurahan: sanitizeString(data.desaKelurahan, 120),
      kecamatan: sanitizeString(data.kecamatan, 120),
      kabupatenKota: sanitizeString(data.kabupatenKota, 120),
      provinsi: sanitizeString(data.provinsi, 120),
      namaKepalaSekolah: sanitizeString(data.namaKepalaSekolah, 150),
      tahunPelajaran: sanitizeString(data.tahunPelajaran, 20),
      tahunAnggaran: sanitizeString(data.tahunAnggaran, 10),
    };

    if (existingSchoolId) {
      await updateDoc(doc(db, 'schools', schoolId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await logActivity(schoolId, uid, actorName, 'Memperbarui', 'Profil Sekolah', payload.namaSekolah, `NPSN ${payload.npsn}`);
      const updated = await getDoc(doc(db, 'schools', schoolId));
      return updated.data() as SchoolProfile;
    } else {
      await setDoc(doc(db, 'schools', schoolId), {
        id: schoolId,
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid), {
        schoolId,
        updatedAt: serverTimestamp(),
      });
      await logActivity(schoolId, uid, actorName, 'Membuat', 'Profil Sekolah', payload.namaSekolah, `Registrasi sekolah baru NPSN ${payload.npsn}`);
      return { id: schoolId, ownerId: uid, ...payload };
    }
  } catch (err) {
    handleFirestoreError(err, existingSchoolId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateActiveSchoolId(uid: string, schoolId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      schoolId: sanitizeString(schoolId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchSchoolById(schoolId: string): Promise<SchoolProfile | null> {
  const path = `schools/${schoolId}`;
  try {
    const snap = await getDoc(doc(db, 'schools', schoolId));
    return snap.exists() ? (snap.data() as SchoolProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// ---- Rapor Pendidikan Uploads & Indicators ----
export async function fetchRaporUploads(schoolId: string): Promise<RaporUpload[]> {
  const path = `schools/${schoolId}/raporUploads`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RaporUpload);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchIndicators(schoolId: string, uploadId?: string): Promise<RaporIndicator[]> {
  const path = `schools/${schoolId}/indicators`;
  try {
    const q = uploadId
      ? query(collection(db, path), where('uploadId', '==', uploadId), limit(500))
      : query(collection(db, path), orderBy('orderIndex', 'asc'), limit(500));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as RaporIndicator);
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveParsedRaporUpload(
  schoolId: string,
  uid: string,
  actorName: string,
  file: File | null,
  meta: {
    fileName: string;
    fileSize: number;
    sheetNames: string[];
    warnings: string[];
    tahunData: string;
  },
  rows: Omit<RaporIndicator, 'id' | 'schoolId' | 'uploadId' | 'createdBy' | 'createdAt' | 'updatedAt'>[],
): Promise<{ upload: RaporUpload; indicators: RaporIndicator[] }> {
  const uploadId = genId('upl');
  let storagePath = '';

  // Try uploading original Excel to Firebase Storage (non-fatal if Storage rules aren't configured yet)
  if (file) {
    try {
      const targetPath = `schools/${schoolId}/rapor/${uploadId}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const storageRef = ref(storage, targetPath);
      await uploadBytes(storageRef, file);
      storagePath = targetPath;
    } catch {
      storagePath = '';
    }
  }

  const uploadPath = `schools/${schoolId}/raporUploads/${uploadId}`;
  try {
    const uploadDoc: RaporUpload = {
      id: uploadId,
      schoolId,
      fileName: sanitizeString(meta.fileName, 255),
      fileSize: Math.min(Math.max(0, meta.fileSize), 50000000),
      sheetNames: meta.sheetNames.slice(0, 50).map((s) => sanitizeString(s, 120)),
      totalIndicators: rows.length,
      warningCount: meta.warnings.length,
      warnings: meta.warnings.slice(0, 50).map((w) => sanitizeString(w, 400)),
      tahunData: sanitizeString(meta.tahunData, 20),
      uploadedBy: uid,
      storagePath: sanitizeString(storagePath, 400),
      status: 'verified',
    };

    await setDoc(doc(db, 'schools', schoolId, 'raporUploads', uploadId), {
      ...uploadDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Save indicators in Firestore batches (max 400 per batch)
    const savedIndicators: RaporIndicator[] = [];
    const chunkSize = 350;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((row, idx) => {
        const indId = sanitizeSafeId(`ind-${uploadId}-${i + idx}`);
        const docData: RaporIndicator = {
          id: indId,
          schoolId,
          uploadId,
          sheetName: sanitizeString(row.sheetName, 120),
          kodeIndikator: sanitizeString(row.kodeIndikator, 60),
          namaIndikator: sanitizeString(row.namaIndikator, 300),
          namaSubindikator: sanitizeString(row.namaSubindikator, 400),
          nilaiCapaian: typeof row.nilaiCapaian === 'number' && Number.isFinite(row.nilaiCapaian) ? row.nilaiCapaian : null,
          nilaiCapaianRaw: sanitizeString(row.nilaiCapaianRaw || '-', 100),
          targetCapaian: typeof row.targetCapaian === 'number' && Number.isFinite(row.targetCapaian) ? row.targetCapaian : null,
          predikat: sanitizeString(row.predikat, 120),
          labelWarna: sanitizeString(row.labelWarna, 60),
          tahunData: sanitizeString(row.tahunData, 20),
          orderIndex: i + idx,
          createdBy: uid,
        };
        savedIndicators.push(docData);
        batch.set(doc(db, 'schools', schoolId, 'indicators', indId), {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    await logActivity(
      schoolId,
      uid,
      actorName,
      'Mengunggah',
      'Rapor Pendidikan',
      uploadDoc.fileName,
      `${rows.length} indikator tersimpan (${meta.warnings.length} peringatan).`,
    );

    return { upload: uploadDoc, indicators: savedIndicators };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, uploadPath);
  }
}

// ---- AI Analyses ----
export async function fetchAnalyses(schoolId: string): Promise<AnalysisReport[]> {
  const path = `schools/${schoolId}/analyses`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AnalysisReport);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAnalysisReport(
  schoolId: string,
  uid: string,
  actorName: string,
  report: Omit<AnalysisReport, 'id' | 'schoolId' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<AnalysisReport> {
  const id = genId('anl');
  const path = `schools/${schoolId}/analyses/${id}`;
  try {
    const docData: AnalysisReport = {
      id,
      schoolId,
      uploadId: sanitizeString(report.uploadId, 128),
      title: sanitizeString(report.title, 200),
      ringkasanEksekutif: sanitizeString(report.ringkasanEksekutif, 6000),
      faktaUtama: (report.faktaUtama || []).slice(0, 40).map((s) => sanitizeString(s, 800)),
      interpretasiUmum: (report.interpretasiUmum || []).slice(0, 40).map((s) => sanitizeString(s, 800)),
      indikatorPrioritas: (report.indikatorPrioritas || []).slice(0, 40),
      akarMasalah: (report.akarMasalah || []).slice(0, 40),
      rekomendasiProgram: (report.rekomendasiProgram || []).slice(0, 40),
      catatanKeterbatasan: sanitizeString(report.catatanKeterbatasan, 2000),
      modelUsed: sanitizeString(report.modelUsed, 80),
      createdBy: uid,
    };
    await setDoc(doc(db, 'schools', schoolId, 'analyses', id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity(schoolId, uid, actorName, 'Membuat Analisis AI', 'Analisis Rapor', docData.title, `Berbasis ${docData.indikatorPrioritas.length} prioritas.`);
    return docData;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---- RKJP ----
export async function fetchRkjpDocs(schoolId: string): Promise<RkjpDocument[]> {
  const path = `schools/${schoolId}/rkjp`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RkjpDocument);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveRkjpDoc(
  schoolId: string,
  uid: string,
  actorName: string,
  existingId: string | null,
  data: Omit<RkjpDocument, 'id' | 'schoolId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
): Promise<RkjpDocument> {
  const id = existingId ? sanitizeSafeId(existingId) : genId('rkjp');
  const path = `schools/${schoolId}/rkjp/${id}`;
  try {
    const body = {
      judul: sanitizeString(data.judul, 250),
      periodeMulai: sanitizeString(data.periodeMulai, 10),
      periodeSelesai: sanitizeString(data.periodeSelesai, 10),
      status: data.status,
      visi: sanitizeString(data.visi, 3000),
      misi: sanitizeString(data.misi, 5000),
      analisisKondisi: sanitizeString(data.analisisKondisi, 8000),
      analisisRapor: sanitizeString(data.analisisRapor, 8000),
      permasalahan: sanitizeString(data.permasalahan, 8000),
      akarMasalah: sanitizeString(data.akarMasalah, 8000),
      tujuanStrategis: sanitizeString(data.tujuanStrategis, 6000),
      sasaranPengembangan: sanitizeString(data.sasaranPengembangan, 6000),
      programPrioritas: sanitizeString(data.programPrioritas, 10000),
      indikatorKeberhasilan: sanitizeString(data.indikatorKeberhasilan, 8000),
      targetCapaian: sanitizeString(data.targetCapaian, 8000),
      tahapanPelaksanaan: sanitizeString(data.tahapanPelaksanaan, 8000),
      monitoringEvaluasi: sanitizeString(data.monitoringEvaluasi, 8000),
      updatedBy: uid,
    };
    if (existingId) {
      await updateDoc(doc(db, 'schools', schoolId, 'rkjp', id), {
        ...body,
        updatedAt: serverTimestamp(),
      });
      await logActivity(schoolId, uid, actorName, 'Memperbarui', 'Generator RKJP', body.judul, `Periode ${body.periodeMulai}–${body.periodeSelesai}`);
      return { id, schoolId, createdBy: uid, ...body };
    } else {
      await setDoc(doc(db, 'schools', schoolId, 'rkjp', id), {
        id,
        schoolId,
        createdBy: uid,
        ...body,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(schoolId, uid, actorName, 'Membuat', 'Generator RKJP', body.judul, `Periode ${body.periodeMulai}–${body.periodeSelesai}`);
      return { id, schoolId, createdBy: uid, ...body };
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRkjpDoc(schoolId: string, uid: string, actorName: string, docId: string, title: string): Promise<void> {
  const path = `schools/${schoolId}/rkjp/${docId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'rkjp', docId));
    await logActivity(schoolId, uid, actorName, 'Menghapus', 'Generator RKJP', title, 'Dokumen RKJP dihapus.');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---- ARKAS & Line Items ----
export async function fetchArkasDocs(schoolId: string): Promise<ArkasDocument[]> {
  const path = `schools/${schoolId}/arkas`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ArkasDocument);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchArkasItems(schoolId: string, arkasId: string): Promise<ArkasItem[]> {
  const path = `schools/${schoolId}/arkas/${arkasId}/items`;
  try {
    const q = query(collection(db, path), orderBy('orderIndex', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ArkasItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOrUpdateArkasDoc(
  schoolId: string,
  uid: string,
  actorName: string,
  existingId: string | null,
  data: { judul: string; tahunAnggaran: string; status: 'draft' | 'final'; totalAnggaran: number; jumlahItem: number },
): Promise<ArkasDocument> {
  const id = existingId ? sanitizeSafeId(existingId) : genId('arkas');
  const path = `schools/${schoolId}/arkas/${id}`;
  try {
    const body = {
      judul: sanitizeString(data.judul, 250),
      tahunAnggaran: sanitizeString(data.tahunAnggaran, 10),
      status: data.status,
      totalAnggaran: Math.max(0, Math.round(data.totalAnggaran)),
      jumlahItem: Math.max(0, Math.round(data.jumlahItem)),
      updatedBy: uid,
    };
    if (existingId) {
      await updateDoc(doc(db, 'schools', schoolId, 'arkas', id), {
        ...body,
        updatedAt: serverTimestamp(),
      });
      return { id, schoolId, createdBy: uid, ...body };
    } else {
      await setDoc(doc(db, 'schools', schoolId, 'arkas', id), {
        id,
        schoolId,
        createdBy: uid,
        ...body,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(schoolId, uid, actorName, 'Membuat', 'Generator ARKAS', body.judul, `Tahun Anggaran ${body.tahunAnggaran}`);
      return { id, schoolId, createdBy: uid, ...body };
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveArkasItem(
  schoolId: string,
  arkasId: string,
  uid: string,
  existingId: string | null,
  data: Omit<ArkasItem, 'id' | 'schoolId' | 'arkasId' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<ArkasItem> {
  const id = existingId ? sanitizeSafeId(existingId) : genId('itm');
  const path = `schools/${schoolId}/arkas/${arkasId}/items/${id}`;
  const volume = Number.isFinite(data.volume) && data.volume >= 0 ? data.volume : 0;
  const hargaSatuan = Number.isFinite(data.hargaSatuan) && data.hargaSatuan >= 0 ? data.hargaSatuan : 0;
  const jumlahAnggaran = Math.round(volume * hargaSatuan);
  try {
    const body = {
      program: sanitizeString(data.program, 250),
      kegiatan: sanitizeString(data.kegiatan, 250),
      subkegiatan: sanitizeString(data.subkegiatan, 250),
      kodeRekening: sanitizeString(data.kodeRekening, 80),
      uraianBelanja: sanitizeString(data.uraianBelanja, 300),
      volume,
      satuan: sanitizeString(data.satuan, 60),
      hargaSatuan,
      jumlahAnggaran,
      sumberDana: sanitizeString(data.sumberDana, 100),
      waktuPelaksanaan: sanitizeString(data.waktuPelaksanaan, 100),
      referensiStatus: data.referensiStatus,
      catatan: sanitizeString(data.catatan, 500),
      orderIndex: Math.max(0, Math.round(data.orderIndex)),
    };
    if (existingId) {
      await updateDoc(doc(db, 'schools', schoolId, 'arkas', arkasId, 'items', id), {
        ...body,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'schools', schoolId, 'arkas', arkasId, 'items', id), {
        id,
        schoolId,
        arkasId,
        ...body,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, schoolId, arkasId, createdBy: uid, ...body };
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteArkasItem(schoolId: string, arkasId: string, itemId: string): Promise<void> {
  const path = `schools/${schoolId}/arkas/${arkasId}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'arkas', arkasId, 'items', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteArkasDoc(schoolId: string, uid: string, actorName: string, arkasId: string, title: string): Promise<void> {
  const path = `schools/${schoolId}/arkas/${arkasId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'arkas', arkasId));
    await logActivity(schoolId, uid, actorName, 'Menghapus', 'Generator ARKAS', title, 'Dokumen ARKAS dihapus.');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---- Official Rekening & SSH References ----
export async function fetchRekeningRefs(schoolId: string): Promise<RekeningRef[]> {
  const path = `schools/${schoolId}/rekeningRefs`;
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RekeningRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveRekeningRef(
  schoolId: string,
  uid: string,
  data: Omit<RekeningRef, 'id' | 'schoolId' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<RekeningRef> {
  const id = genId('ref');
  const path = `schools/${schoolId}/rekeningRefs/${id}`;
  try {
    const body: RekeningRef = {
      id,
      schoolId,
      kodeRekening: sanitizeString(data.kodeRekening, 80),
      uraian: sanitizeString(data.uraian, 300),
      satuan: sanitizeString(data.satuan, 60),
      hargaStandar: Math.max(0, Math.round(data.hargaStandar || 0)),
      sumberDokumen: sanitizeString(data.sumberDokumen, 200),
      tahunBerlaku: sanitizeString(data.tahunBerlaku, 10),
      createdBy: uid,
    };
    await setDoc(doc(db, 'schools', schoolId, 'rekeningRefs', id), {
      ...body,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---- School Members ----
export async function fetchSchoolMembers(schoolId: string): Promise<SchoolMember[]> {
  const path = `schools/${schoolId}/members`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SchoolMember);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSchoolMember(
  schoolId: string,
  addedByUid: string,
  data: { uid: string; email: string; displayName: string; role: 'admin_sekolah' | 'kepala_sekolah' | 'operator_sekolah' },
): Promise<SchoolMember> {
  const cleanUid = sanitizeSafeId(data.uid);
  const path = `schools/${schoolId}/members/${cleanUid}`;
  try {
    const body: SchoolMember = {
      uid: cleanUid,
      email: sanitizeString(data.email, 200),
      displayName: sanitizeString(data.displayName, 120),
      role: data.role,
      addedBy: addedByUid,
    };
    await setDoc(doc(db, 'schools', schoolId, 'members', cleanUid), {
      ...body,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeSchoolMember(schoolId: string, memberUid: string): Promise<void> {
  const path = `schools/${schoolId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'members', memberUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---- Activity Logs ----
export async function fetchActivityLogs(schoolId: string): Promise<ActivityLog[]> {
  const path = `schools/${schoolId}/activityLogs`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ActivityLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
