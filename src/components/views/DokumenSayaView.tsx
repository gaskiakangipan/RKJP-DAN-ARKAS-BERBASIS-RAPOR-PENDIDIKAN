import React, { useState } from 'react';
import { FileText, Calculator, FileSpreadsheet, ExternalLink } from 'lucide-react';
import type { ArkasDocument, NavSectionId, RaporUpload, RkjpDocument } from '../../types/askia';
import { formatRupiah } from '../../utils/arkasCalc';

interface DokumenSayaViewProps {
  uploads: RaporUpload[];
  rkjpDocs: RkjpDocument[];
  arkasDocs: ArkasDocument[];
  onOpenRkjp: (id: string) => void;
  onOpenArkas: (id: string) => void;
  onNavigate: (id: NavSectionId) => void;
}

export function DokumenSayaView({
  uploads,
  rkjpDocs,
  arkasDocs,
  onOpenRkjp,
  onOpenArkas,
  onNavigate,
}: DokumenSayaViewProps) {
  const [filter, setFilter] = useState<'all' | 'rkjp' | 'arkas' | 'rapor'>('all');

  const total = uploads.length + rkjpDocs.length + arkasDocs.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Dokumen Saya</h1>
          <p className="text-sm text-slate-600 mt-1">
            Arsip terpadu dokumen RKJP, ARKAS, dan unggahan Rapor Pendidikan sekolah.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            ['all', 'Semua'],
            ['rkjp', 'RKJP'],
            ['arkas', 'ARKAS'],
            ['rapor', 'Rapor'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === key ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800">Belum ada dokumen tersimpan</p>
          <p className="text-xs text-slate-500 mt-1">
            Mulai dengan mengunggah Rapor Pendidikan atau menyusun dokumen RKJP dan ARKAS baru.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" onClick={() => onNavigate('upload-rapor')} className="px-4 py-2 text-xs font-medium bg-[#0F2342] text-white rounded-lg">
              Upload Rapor
            </button>
            <button type="button" onClick={() => onNavigate('generator-rkjp')} className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg">
              Buat RKJP
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {(filter === 'all' || filter === 'rkjp') &&
            rkjpDocs.map((doc) => (
              <div key={doc.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-[#0F2342] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.judul}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      RKJP · Periode {doc.periodeMulai}–{doc.periodeSelesai} · Status: {doc.status}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRkjp(doc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2342] bg-[#E6EEF8] rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  Buka <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

          {(filter === 'all' || filter === 'arkas') &&
            arkasDocs.map((doc) => (
              <div key={doc.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60">
                <div className="flex items-center gap-3 min-w-0">
                  <Calculator className="w-5 h-5 text-blue-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.judul}</p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      ARKAS · TA {doc.tahunAnggaran} · {doc.jumlahItem} item · {formatRupiah(doc.totalAnggaran)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenArkas(doc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2342] bg-[#E6EEF8] rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  Buka <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

          {(filter === 'all' || filter === 'rapor') &&
            uploads.map((u) => (
              <div key={u.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{u.fileName}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Rapor Pendidikan {u.tahunData} · {u.totalIndicators} indikator · {u.sheetNames.length} worksheet
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('data-indikator')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Lihat Data
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
