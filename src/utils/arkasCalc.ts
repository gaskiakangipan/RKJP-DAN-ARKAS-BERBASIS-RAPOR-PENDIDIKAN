import type { ArkasItem, RekeningRef } from '../types/askia';

export function calculateLineTotal(volume: number, hargaSatuan: number): number {
  const safeVol = Number.isFinite(volume) && volume >= 0 ? volume : 0;
  const safeHarga = Number.isFinite(hargaSatuan) && hargaSatuan >= 0 ? hargaSatuan : 0;
  return Math.round(safeVol * safeHarga);
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function summarizeArkas(items: Pick<ArkasItem, 'program' | 'sumberDana' | 'jumlahAnggaran' | 'referensiStatus'>[]) {
  const byProgram: Record<string, number> = {};
  const bySumberDana: Record<string, number> = {};
  let totalAnggaran = 0;
  let verifiedCount = 0;
  let manualCount = 0;

  for (const item of items) {
    const val = Number.isFinite(item.jumlahAnggaran) ? item.jumlahAnggaran : 0;
    totalAnggaran += val;
    const prog = item.program.trim() || 'Tanpa Program';
    const sd = item.sumberDana.trim() || 'Belum Ditentukan';
    byProgram[prog] = (byProgram[prog] || 0) + val;
    bySumberDana[sd] = (bySumberDana[sd] || 0) + val;
    if (item.referensiStatus === 'terverifikasi_referensi') {
      verifiedCount += 1;
    } else {
      manualCount += 1;
    }
  }

  return {
    totalAnggaran,
    byProgram,
    bySumberDana,
    verifiedCount,
    manualCount,
  };
}

export function validateArkasItemLinkage(
  item: Pick<ArkasItem, 'program' | 'kegiatan' | 'uraianBelanja' | 'volume' | 'hargaSatuan' | 'kodeRekening'>,
  refs: RekeningRef[],
): string[] {
  const issues: string[] = [];
  if (!item.program.trim()) issues.push('Nama program wajib diisi.');
  if (!item.kegiatan.trim()) issues.push('Nama kegiatan wajib diisi agar terhubung dengan program.');
  if (!item.uraianBelanja.trim()) issues.push('Uraian belanja wajib diisi.');
  if (!Number.isFinite(item.volume) || item.volume <= 0) issues.push('Volume harus lebih besar dari 0.');
  if (!Number.isFinite(item.hargaSatuan) || item.hargaSatuan < 0) issues.push('Harga satuan tidak valid.');
  if (item.kodeRekening.trim() && refs.length > 0) {
    const match = refs.find((r) => r.kodeRekening.trim() === item.kodeRekening.trim());
    if (!match) {
      issues.push(`Kode rekening "${item.kodeRekening}" belum ada di daftar referensi resmi yang Anda impor.`);
    } else if (match.hargaStandar > 0 && item.hargaSatuan > match.hargaStandar) {
      issues.push(`Harga satuan melebihi standar referensi (${formatRupiah(match.hargaStandar)}).`);
    }
  }
  return issues;
}
