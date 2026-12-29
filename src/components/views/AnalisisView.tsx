import React, { useState } from 'react';
import { BrainCircuit, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getAuthBearerHeader } from '../../services/firebase';
import { saveAnalysisReport } from '../../services/db';
import { isEndpointNotFoundError, safeReadJson, streamNdjsonFetch } from '../../utils/http';
import { buildLocalDescriptiveAnalysis, LOCAL_ANALYSIS_MODEL_ID } from '../../utils/localAnalysis';
import type {
  AnalysisReport,
  NavSectionId,
  RaporIndicator,
  RaporUpload,
  RekomendasiProgramItem,
  SchoolProfile,
} from '../../types/askia';

interface AnalisisViewProps {
  mode: 'analisis-rapor' | 'prioritas-pembenahan' | 'akar-masalah' | 'rekomendasi-program';
  school: SchoolProfile | null;
  uploads: RaporUpload[];
  indicators: RaporIndicator[];
  analyses: AnalysisReport[];
  onAnalysisSaved: () => Promise<void>;
  onNavigate: (id: NavSectionId) => void;
  onSendProgramToArkas?: (rec: RekomendasiProgramItem) => void;
}

const TITLES: Record<AnalisisViewProps['mode'], { title: string; subtitle: string }> = {
  'analisis-rapor': {
    title: 'Analisis Rapor Pendidikan (AI)',
    subtitle: 'Memisahkan fakta sumber, interpretasi, dan rekomendasi peningkatan mutu berbasis data asli sekolah.',
  },
  'prioritas-pembenahan': {
    title: 'Prioritas Pembenahan',
    subtitle: 'Urutan prioritas perbaikan indikator berdasarkan capaian aktual, kesenjangan, dan tingkat urgensi.',
  },
  'akar-masalah': {
    title: 'Analisis Akar Masalah',
    subtitle: 'Penelusuran akar masalah berdasarkan bukti data Rapor Pendidikan beserta status verifikasi sekolah.',
  },
  'rekomendasi-program': {
    title: 'Rekomendasi Program',
    subtitle: 'Rekomendasi program dan kegiatan terhubung langsung ke indikator sumber untuk ditindaklanjuti ke RKJP/ARKAS.',
  },
};

export function AnalisisView({
  mode,
  school,
  uploads,
  indicators,
  analyses,
  onAnalysisSaved,
  onNavigate,
  onSendProgramToArkas,
}: AnalisisViewProps) {
  const { firebaseUser, profile } = useAuth();
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [generatingLocal, setGeneratingLocal] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [endpointMissing, setEndpointMissing] = useState(false);
  const [healthNote, setHealthNote] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeAnalysis =
    analyses.find((a) => a.id === selectedAnalysisId) || analyses[0] || null;

  const handleRunAnalysis = async () => {
    if (!school || !firebaseUser || !profile) return;
    if (indicators.length === 0) {
      setError('Belum ada data indikator Rapor Pendidikan. Unggah file Excel terlebih dahulu.');
      return;
    }
    setRunning(true);
    setProgressText(`Menghubungkan ke server (${indicators.length} indikator)...`);
    setError(null);
    setHealthNote(null);
    setEndpointMissing(false);
    setNotice(null);

    try {
      const headers = await getAuthBearerHeader();
      const payload = await streamNdjsonFetch<{
        error?: string;
        modelUsed?: string;
        analysis?: Omit<
          AnalysisReport,
          'id' | 'schoolId' | 'uploadId' | 'title' | 'modelUsed' | 'createdBy' | 'createdAt' | 'updatedAt'
        >;
      }>('/api/ai/analyze', {
        method: 'POST',
        headers,
        onStatus: (msg) => setProgressText(msg),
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
          indicators: indicators.slice(0, 500).map((i) => ({
            id: i.id,
            kodeIndikator: i.kodeIndikator,
            namaIndikator: i.namaIndikator,
            namaSubindikator: i.namaSubindikator,
            nilaiCapaian: i.nilaiCapaian,
            nilaiCapaianRaw: i.nilaiCapaianRaw,
            targetCapaian: i.targetCapaian,
            predikat: i.predikat,
            labelWarna: i.labelWarna,
            tahunData: i.tahunData,
          })),
        }),
      });

      if (!payload.analysis) {
        throw new Error(payload.error || 'Gagal menjalankan analisis AI.');
      }

      setProgressText('Menyimpan hasil analisis ke basis data...');
      const a = payload.analysis;
      const saved = await saveAnalysisReport(
        school.id,
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        {
          uploadId: uploads[0]?.id || '',
          title: `Analisis Rapor ${school.tahunAnggaran} — ${new Date().toLocaleDateString('id-ID')}`,
          ringkasanEksekutif: a.ringkasanEksekutif || '',
          faktaUtama: Array.isArray(a.faktaUtama) ? a.faktaUtama : [],
          interpretasiUmum: Array.isArray(a.interpretasiUmum) ? a.interpretasiUmum : [],
          indikatorPrioritas: Array.isArray(a.indikatorPrioritas) ? a.indikatorPrioritas : [],
          akarMasalah: Array.isArray(a.akarMasalah) ? a.akarMasalah : [],
          rekomendasiProgram: Array.isArray(a.rekomendasiProgram) ? a.rekomendasiProgram : [],
          catatanKeterbatasan: a.catatanKeterbatasan || '',
          modelUsed: payload.modelUsed || 'gemini-helium',
        },
      );
      setSelectedAnalysisId(saved.id);
      setNotice('Analisis AI berhasil dibuat dan disimpan ke basis data sekolah.');
      await onAnalysisSaved();
    } catch (err) {
      if (isEndpointNotFoundError(err)) {
        setEndpointMissing(true);
        setError(
          'Endpoint server Analisis AI (/api/ai/analyze) tidak ditemukan pada alamat aplikasi ini (404). Biasanya terjadi jika aplikasi dibuka melalui tautan statis/publik atau Shared Preview yang belum menjalankan server Node.js/Express.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menganalisis data.');
      }
    } finally {
      setRunning(false);
      setProgressText('');
    }
  };

  const handleCheckServerHealth = async () => {
    setCheckingHealth(true);
    setHealthNote(null);
    try {
      const resp = await fetch('/api/health', { method: 'GET', headers: { Accept: 'application/json' } });
      const data = await safeReadJson<{ ok?: boolean; geminiConfigured?: boolean }>(resp, '/api/health');
      if (data.ok) {
        setEndpointMissing(false);
        setHealthNote(
          data.geminiConfigured
            ? 'Server backend aktif dan API AI siap digunakan. Silakan klik "Jalankan Analisis AI Baru" kembali.'
            : 'Server backend aktif, tetapi kunci API Gemini belum terpasang pada panel Settings > Secrets.',
        );
      } else {
        setHealthNote('Server merespons tetapi belum siap. Silakan muat ulang halaman.');
      }
    } catch (err) {
      setEndpointMissing(true);
      setHealthNote(
        `Pemeriksaan /api/health gagal: ${err instanceof Error ? err.message : 'Tidak dapat menghubungi server backend.'}`,
      );
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleGenerateLocalSummary = async () => {
    if (!school || !firebaseUser || !profile) return;
    if (indicators.length === 0) {
      setError('Belum ada data indikator Rapor Pendidikan. Unggah file Excel terlebih dahulu.');
      return;
    }
    setGeneratingLocal(true);
    setNotice(null);
    try {
      const draft = buildLocalDescriptiveAnalysis(school, uploads[0]?.id || '', indicators);
      const saved = await saveAnalysisReport(
        school.id,
        firebaseUser.uid,
        profile.displayName || firebaseUser.email || 'Pengguna',
        draft,
      );
      setSelectedAnalysisId(saved.id);
      setNotice(
        'Ringkasan Deskriptif Data Asli (Non-AI) berhasil disusun dari file Rapor Pendidikan dan disimpan ke basis data.',
      );
      await onAnalysisSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan ringkasan data asli.');
    } finally {
      setGeneratingLocal(false);
    }
  };

  const meta = TITLES[mode];

  if (!school) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-6">
        <p className="text-base font-semibold text-slate-900">Profil Sekolah Belum Lengkap</p>
        <p className="text-sm text-slate-600 mt-2">
          Isi Profil Sekolah dan unggah Rapor Pendidikan sebelum menjalankan analisis AI.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('profil-sekolah')}
          className="mt-5 px-4 py-2 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#16325C]"
        >
          Isi Profil Sekolah
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-[#0F172A]">{meta.title}</h1>
          <p className="text-sm text-slate-600 mt-1">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {analyses.length > 1 && (
            <select
              aria-label="Pilih riwayat analisis"
              value={activeAnalysis?.id || ''}
              onChange={(e) => setSelectedAnalysisId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              {analyses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={running || indicators.length === 0}
            onClick={handleRunAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-xs font-medium rounded-lg hover:bg-[#16325C] disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            <BrainCircuit className="w-4 h-4 shrink-0" />
            {running ? 'Menganalisis...' : 'Jalankan Analisis AI Baru'}
          </button>
        </div>
      </div>

      {running && progressText && (
        <div role="status" className="p-3.5 rounded-lg border border-blue-200 bg-blue-50 text-xs text-[#0F2342] flex items-center gap-2.5">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-[#0F2342] border-t-transparent animate-spin shrink-0" />
          <span>{progressText}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 space-y-2.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span className="leading-relaxed">{error}</span>
          </div>
          {endpointMissing && (
            <div className="pl-6 space-y-2">
              <p className="text-red-700/90 leading-relaxed">
                Anda tetap dapat menyusun <strong>Ringkasan Data Asli (Non-AI)</strong> secara langsung dari {indicators.length} indikator yang sudah tersimpan agar keempat menu analisis (Ringkasan, Prioritas, Akar Masalah, dan Rekomendasi) dapat langsung ditinjau tim sekolah.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={checkingHealth}
                  onClick={handleCheckServerHealth}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-red-200 text-red-800 rounded-md hover:bg-red-100/60 disabled:opacity-60"
                >
                  {checkingHealth ? 'Memeriksa...' : 'Cek Koneksi Server'}
                </button>
                {indicators.length > 0 && (
                  <button
                    type="button"
                    disabled={generatingLocal}
                    onClick={handleGenerateLocalSummary}
                    className="px-3 py-1.5 text-xs font-medium bg-[#0F2342] text-white rounded-md hover:bg-[#16325C] disabled:opacity-60"
                  >
                    {generatingLocal ? 'Menyusun...' : 'Buat Ringkasan Data Asli (Non-AI)'}
                  </button>
                )}
              </div>
              {healthNote && (
                <p className="text-[11px] text-slate-700 bg-white/80 border border-red-100 rounded px-2.5 py-1.5">
                  {healthNote}
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {notice && (
        <div role="status" className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {!activeAnalysis ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Belum ada hasil analisis AI tersimpan</p>
          <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
            {indicators.length === 0
              ? 'Unggah file Excel Rapor Pendidikan terlebih dahulu agar sistem memiliki data sumber asli untuk dianalisis.'
              : `Ditemukan ${indicators.length} indikator asli siap dianalisis. Klik "Jalankan Analisis AI Baru" untuk memetakan fakta, prioritas, akar masalah, dan rekomendasi program.`}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {indicators.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('upload-rapor')}
                className="px-4 py-2 bg-[#0F2342] text-white text-xs font-medium rounded-lg hover:bg-[#16325C]"
              >
                Upload Rapor Pendidikan
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={running || generatingLocal}
                  onClick={handleRunAnalysis}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-xs font-medium rounded-lg hover:bg-[#16325C] disabled:opacity-60"
                >
                  <BrainCircuit className="w-4 h-4 shrink-0" />
                  {running ? 'Menganalisis...' : 'Mulai Analisis AI'}
                </button>
                <button
                  type="button"
                  disabled={running || generatingLocal}
                  onClick={handleGenerateLocalSummary}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60"
                >
                  {generatingLocal ? 'Menyusun...' : 'Ringkasan Data Asli (Non-AI)'}
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Disclaimer / Limitation Bar */}
          {activeAnalysis.catatanKeterbatasan && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
              <strong className="text-slate-900">Catatan Keterbatasan &amp; Transparansi Sumber: </strong>
              {activeAnalysis.catatanKeterbatasan}
            </div>
          )}

          {mode === 'analisis-rapor' && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <p className="text-xs font-medium text-blue-700">
                  Ringkasan Eksekutif ·{' '}
                  {activeAnalysis.modelUsed === LOCAL_ANALYSIS_MODEL_ID
                    ? 'Perhitungan Data Asli (Non-AI)'
                    : `Analisis AI (${activeAnalysis.modelUsed || 'gemini-helium'})`}
                </p>
                <h2 className="text-base font-semibold text-[#0F172A] mt-1">{activeAnalysis.title}</h2>
                <p className="text-sm text-slate-700 leading-relaxed mt-3 whitespace-pre-line">
                  {activeAnalysis.ringkasanEksekutif}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <p className="text-xs font-semibold text-emerald-800 mb-3">
                    01. Fakta Data Sumber (Kutipan Langsung)
                  </p>
                  <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5">
                    {(activeAnalysis.faktaUtama || []).map((f, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <p className="text-xs font-semibold text-amber-800 mb-3">
                    02. Interpretasi Analitis (Perlu Ditelaah Sekolah)
                  </p>
                  <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5">
                    {(activeAnalysis.interpretasiUmum || []).map((it, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}

          {mode === 'prioritas-pembenahan' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-medium text-slate-600">Rank</th>
                      <th className="py-3 px-4 font-medium text-slate-600">Kode &amp; Indikator</th>
                      <th className="py-3 px-4 font-medium text-slate-600">Urgensi</th>
                      <th className="py-3 px-4 font-medium text-slate-600">Fakta Capaian &amp; Kesenjangan</th>
                      <th className="py-3 px-4 font-medium text-slate-600">Interpretasi</th>
                      <th className="py-3 px-4 font-medium text-slate-600">Rekomendasi Awal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...activeAnalysis.indikatorPrioritas]
                      .sort((a, b) => a.peringkatPrioritas - b.peringkatPrioritas)
                      .map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0F2342]">
                            {item.peringkatPrioritas}
                          </td>
                          <td className="py-3 px-4 min-w-[200px]">
                            <p className="font-mono text-[11px] text-slate-500">{item.kodeIndikator || '-'}</p>
                            <p className="font-medium text-slate-900 mt-0.5">{item.namaIndikator}</p>
                          </td>
                          <td className="py-3 px-4 font-medium whitespace-nowrap text-slate-800">
                            {item.tingkatUrgensi}
                          </td>
                          <td className="py-3 px-4 min-w-[220px] text-slate-700 leading-relaxed">
                            <p><strong className="text-slate-900">Fakta:</strong> {item.faktaCapaian}</p>
                            <p className="mt-1"><strong className="text-slate-900">Gap:</strong> {item.kesenjangan}</p>
                          </td>
                          <td className="py-3 px-4 min-w-[200px] text-slate-600 leading-relaxed">
                            {item.interpretasi}
                          </td>
                          <td className="py-3 px-4 min-w-[200px] text-slate-700 leading-relaxed">
                            {item.rekomendasiAwal}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {mode === 'akar-masalah' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeAnalysis.akarMasalah.map((am, idx) => (
                <article key={idx} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 font-mono">
                        {am.kodeIndikator || 'Indikator'} · {am.kategoriPenyebab}
                      </p>
                      <h3 className="text-sm font-semibold text-[#0F172A] mt-1">
                        {am.namaIndikator}
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Status Bukti: <strong className="text-slate-800">{am.tingkatKeyakinan}</strong>
                  </p>
                  <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs leading-relaxed">
                    <p><strong className="text-slate-900">Masalah Utama:</strong> <span className="text-slate-700">{am.masalahUtama}</span></p>
                    <p><strong className="text-emerald-800">Fakta Bukti Sumber:</strong> <span className="text-slate-700">{am.faktaBukti}</span></p>
                    <p><strong className="text-amber-800">Dugaan Akar Masalah:</strong> <span className="text-slate-700">{am.dugaanAkarMasalah}</span></p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {mode === 'rekomendasi-program' && (
            <div className="space-y-4">
              {activeAnalysis.rekomendasiProgram.map((rec, idx) => (
                <article key={idx} className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500 font-mono">
                        Rujukan: {rec.kodeIndikator || rec.indikatorRefId} · {rec.basisSumber}
                      </p>
                      <h3 className="text-base font-semibold text-[#0F172A]">{rec.namaProgram}</h3>
                    </div>
                    {onSendProgramToArkas && (
                      <button
                        type="button"
                        onClick={() => onSendProgramToArkas(rec)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#E6EEF8] text-[#0F2342] hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                      >
                        Masukkan ke ARKAS
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                    <div>
                      <p className="text-slate-500">Kegiatan Utama &amp; Subkegiatan</p>
                      <p className="font-medium text-slate-900 mt-0.5">{rec.kegiatanUtama}</p>
                      <p className="text-slate-600 mt-0.5">{rec.subkegiatanSaran}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Sasaran &amp; Indikator Keberhasilan</p>
                      <p className="text-slate-800 mt-0.5">{rec.sasaran}</p>
                      <p className="text-slate-600 mt-0.5">{rec.indikatorKeberhasilan} ({rec.targetPeningkatan})</p>
                    </div>
                    <div className="md:col-span-2">
                      <p className="text-slate-500">Alasan Prioritas</p>
                      <p className="text-slate-700 mt-0.5">{rec.alasanPrioritas}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
