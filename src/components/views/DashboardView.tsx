import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  Building2,
  Upload,
  BrainCircuit,
  FileText,
  Calculator,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import type {
  AnalysisReport,
  ArkasDocument,
  NavSectionId,
  RaporIndicator,
  RaporUpload,
  RkjpDocument,
  SchoolProfile,
} from '../../types/askia';
import { formatRupiah } from '../../utils/arkasCalc';

interface DashboardViewProps {
  school: SchoolProfile | null;
  uploads: RaporUpload[];
  indicators: RaporIndicator[];
  analyses: AnalysisReport[];
  rkjpDocs: RkjpDocument[];
  arkasDocs: ArkasDocument[];
  onNavigate: (id: NavSectionId) => void;
}

export function DashboardView({
  school,
  uploads,
  indicators,
  analyses,
  rkjpDocs,
  arkasDocs,
  onNavigate,
}: DashboardViewProps) {
  const numericIndicators = indicators.filter((i) => typeof i.nilaiCapaian === 'number');
  const avgScore =
    numericIndicators.length > 0
      ? numericIndicators.reduce((s, i) => s + (i.nilaiCapaian || 0), 0) / numericIndicators.length
      : null;

  const totalArkasBudget = arkasDocs.reduce((s, d) => s + (d.totalAnggaran || 0), 0);
  const latestAnalysis = analyses[0] || null;

  // Prepare top chart data (max 10 numeric indicators for crisp legibility)
  const chartData = numericIndicators.slice(0, 10).map((ind) => {
    const label = ind.kodeIndikator
      ? `${ind.kodeIndikator}`
      : ind.namaIndikator.slice(0, 16) + (ind.namaIndikator.length > 16 ? '…' : '');
    return {
      name: label,
      fullName: ind.namaIndikator,
      nilai: Number((ind.nilaiCapaian || 0).toFixed(2)),
      warna: ind.labelWarna.toLowerCase(),
    };
  });

  // Distribution by predikat/labelWarna
  const distMap: Record<string, number> = {};
  indicators.forEach((i) => {
    const key = i.predikat || i.labelWarna || 'Belum dikategorikan';
    distMap[key] = (distMap[key] || 0) + 1;
  });
  const distEntries = Object.entries(distMap).sort((a, b) => b[1] - a[1]).slice(0, 6);

  const steps = [
    {
      label: 'Lengkapi Profil Sekolah',
      done: Boolean(school?.namaSekolah && school?.npsn),
      target: 'profil-sekolah' as NavSectionId,
    },
    {
      label: 'Upload File Rapor Pendidikan (XLSX/XLS)',
      done: uploads.length > 0,
      target: 'upload-rapor' as NavSectionId,
    },
    {
      label: 'Jalankan Analisis AI Rapor Pendidikan',
      done: analyses.length > 0,
      target: 'analisis-rapor' as NavSectionId,
    },
    {
      label: 'Susun Dokumen RKJP',
      done: rkjpDocs.length > 0,
      target: 'generator-rkjp' as NavSectionId,
    },
    {
      label: 'Susun Anggaran ARKAS',
      done: arkasDocs.length > 0,
      target: 'generator-arkas' as NavSectionId,
    },
  ];

  const getBarColor = (warna: string) => {
    if (warna.includes('hijau')) return '#16A34A';
    if (warna.includes('kuning')) return '#D97706';
    if (warna.includes('merah')) return '#DC2626';
    return '#1D4176';
  };

  return (
    <div className="space-y-6">
      {/* Greeting / Context Banner */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">Ringkasan Perencanaan Sekolah</p>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight mt-1">
            {school ? school.namaSekolah : 'Selamat Datang di ASKIA'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {school
              ? `NPSN ${school.npsn} · ${school.jenjang} ${school.statusSekolah} · TA ${school.tahunAnggaran} · TP ${school.tahunPelajaran}`
              : 'Lengkapi identitas sekolah untuk mulai mengunggah Rapor Pendidikan serta menyusun RKJP dan ARKAS.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!school ? (
            <button
              type="button"
              onClick={() => onNavigate('profil-sekolah')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C] transition-colors whitespace-nowrap"
            >
              <Building2 className="w-4 h-4" />
              Isi Profil Sekolah
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('upload-rapor')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Upload Rapor
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analisis-rapor')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C] transition-colors whitespace-nowrap"
              >
                <BrainCircuit className="w-4 h-4" />
                Analisis AI
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Stat Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Indikator Tersimpan</p>
          <p className="text-2xl font-semibold text-[#0F172A] tabular-nums mt-2">
            {indicators.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {uploads.length > 0 ? `Dari ${uploads.length} berkas unggahan` : 'Belum ada unggahan'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Nilai Numerik</p>
          <p className="text-2xl font-semibold text-[#0F172A] tabular-nums mt-2">
            {avgScore !== null ? avgScore.toFixed(2) : '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {numericIndicators.length > 0
              ? `Berdasarkan ${numericIndicators.length} indikator bernilai angka`
              : 'Menunggu data Rapor Pendidikan'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Dokumen RKJP</p>
          <p className="text-2xl font-semibold text-[#0F172A] tabular-nums mt-2">
            {rkjpDocs.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {latestAnalysis ? `${latestAnalysis.indikatorPrioritas.length} prioritas teranalisis` : 'Belum ada analisis AI'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Anggaran ARKAS</p>
          <p className="text-xl font-semibold text-[#0F172A] tabular-nums font-mono mt-2 truncate">
            {arkasDocs.length > 0 ? formatRupiah(totalArkasBudget) : 'Rp 0'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {arkasDocs.length} dokumen anggaran aktif
          </p>
        </div>
      </div>

      {/* Charts + Workflow Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Visualisasi Capaian Indikator</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menampilkan hingga 10 indikator numerik pertama dari data asli yang diunggah.
              </p>
            </div>
            {indicators.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('data-indikator')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Lihat Semua
              </button>
            )}
          </div>

          {chartData.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">Belum ada data indikator untuk divisualisasikan</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Unggah file Excel (.xlsx atau .xls) Rapor Pendidikan sekolah Anda agar grafik capaian tampil otomatis berdasarkan nilai asli.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('upload-rapor')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2342] text-white text-xs font-medium rounded-lg hover:bg-[#16325C] transition-colors"
              >
                Upload Rapor Pendidikan
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val) => [val ?? '-', 'Nilai Capaian']}
                    labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={{ borderRadius: 8, borderColor: '#CBD5E1', fontSize: 12 }}
                  />
                  <Bar dataKey="nilai" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell key={`bar-${idx}`} fill={getBarColor(entry.warna)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {distEntries.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
              {distEntries.map(([label, count]) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-900 tabular-nums">{count}</span>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Readiness Checklist */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-[#0F172A]">Alur Kerja Penyusunan</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Tahapan penyusunan perencanaan dan anggaran sekolah berbasis data.
          </p>
          <ul className="space-y-2 flex-1">
            {steps.map((step) => (
              <li key={step.label}>
                <button
                  type="button"
                  onClick={() => onNavigate(step.target)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors text-left"
                >
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                  <span className={`text-xs flex-1 ${step.done ? 'text-slate-700 font-medium' : 'text-slate-600'}`}>
                    {step.label}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('generator-rkjp')}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2342] bg-[#E6EEF8] hover:bg-blue-100 rounded-lg transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              RKJP
            </button>
            <button
              type="button"
              onClick={() => onNavigate('generator-arkas')}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2342] bg-[#E6EEF8] hover:bg-blue-100 rounded-lg transition-colors"
            >
              <Calculator className="w-3.5 h-3.5" />
              ARKAS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
