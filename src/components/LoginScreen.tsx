import React, { useState } from 'react';
import { ShieldCheck, FileSpreadsheet, FileText, ArrowRight, Copy, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import firebaseConfig from '../../firebase-applet-config.json';

export function LoginScreen() {
  const { loginWithGoogle, signingIn, authError, authErrorCode } = useAuth();
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentDomain = typeof window !== 'undefined' ? window.location.hostname : '';
  const isUnauthorizedDomain = authErrorCode === 'auth/unauthorized-domain';

  const handleCopyDomain = async () => {
    if (!currentDomain) return;
    try {
      await navigator.clipboard.writeText(currentDomain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      setCopiedDomain(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Architectural Visual Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-[#0A192F]">
        <img
          src="/src/assets/images/askia_login_campus_1798465518356.jpg"
          alt="Ruang perpustakaan sekolah modern"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#0A192F]/95 via-[#0F2342]/80 to-[#0A192F]/45" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white text-[#0F2342] flex items-center justify-center font-bold text-lg tracking-tight">
              A
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight leading-none">ASKIA</p>
              <p className="text-xs text-slate-300 mt-1">Perencanaan Pendidikan Berbasis Data</p>
            </div>
          </div>

          <div className="max-w-xl">
            <h1 className="text-4xl font-semibold tracking-tight leading-tight text-balance">
              Generator RKJP &amp; ARKAS Berbasis Rapor Pendidikan
            </h1>
            <p className="mt-4 text-base text-slate-200 leading-relaxed">
              Platform kerja terpadu bagi kepala sekolah, operator, dan tim pengembang sekolah untuk menganalisis capaian mutu, merumuskan RKJP, serta menyusun anggaran ARKAS secara akuntabel dan siap ekspor.
            </p>

            <div className="mt-10 grid grid-cols-3 gap-6 pt-8 border-t border-white/20">
              <div>
                <FileSpreadsheet className="w-5 h-5 text-blue-300 mb-2" />
                <p className="text-sm font-semibold">Data Asli Terjaga</p>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Impor file XLSX/XLS Rapor Pendidikan tanpa mengubah nilai sumber.
                </p>
              </div>
              <div>
                <ShieldCheck className="w-5 h-5 text-blue-300 mb-2" />
                <p className="text-sm font-semibold">Multi-Sekolah Aman</p>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Isolasi data per sekolah dengan kontrol akses berbasis peran.
                </p>
              </div>
              <div>
                <FileText className="w-5 h-5 text-blue-300 mb-2" />
                <p className="text-sm font-semibold">Ekspor Siap Cetak</p>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Hasilkan dokumen resmi dalam format Excel, Word, dan PDF.
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            ASKIA · Sistem Perencanaan &amp; Penganggaran Sekolah · 2026
          </p>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 bg-white">
        <div className="w-full max-w-md mx-auto">
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-lg bg-[#0F2342] text-white flex items-center justify-center font-bold text-lg">
              A
            </div>
            <div>
              <p className="text-base font-semibold text-[#0F2342]">ASKIA</p>
              <p className="text-xs text-slate-500">Generator RKJP &amp; ARKAS</p>
            </div>
          </div>

          <p className="text-xs font-medium text-blue-700 tracking-wide mb-2">
            Portal Akses Sekolah
          </p>
          <h2 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Masuk ke Ruang Kerja
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Gunakan akun Google resmi Anda untuk mengakses data profil sekolah, Rapor Pendidikan, analisis AI, dokumen RKJP, dan ARKAS.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-6 p-4 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 leading-relaxed space-y-3"
            >
              <p className="font-medium">{authError}</p>
              {isUnauthorizedDomain && currentDomain && (
                <div className="pt-2 border-t border-red-200/80 space-y-2 text-slate-700">
                  <p>
                    Tambahkan domain berikut ke{' '}
                    <span className="font-semibold text-slate-900">
                      Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains
                    </span>{' '}
                    pada proyek{' '}
                    <span className="font-mono text-[11px] font-medium text-slate-900">
                      {firebaseConfig.projectId}
                    </span>
                    :
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 bg-white border border-red-200 rounded text-[11px] font-mono text-slate-900 truncate">
                      {currentDomain}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyDomain}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedDomain ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Setelah domain ditambahkan, klik kembali tombol &ldquo;Masuk dengan Akun Google&rdquo;.
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={loginWithGoogle}
            disabled={signingIn}
            className="mt-8 w-full flex items-center justify-center gap-3 px-5 py-3 bg-[#0F2342] hover:bg-[#16325C] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span className="whitespace-nowrap">
              {signingIn ? 'Menghubungkan akun...' : 'Masuk dengan Akun Google'}
            </span>
            {!signingIn && <ArrowRight className="w-4 h-4 ml-auto opacity-75" />}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-3 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <span className="text-[#0F2342] font-semibold tabular-nums">01.</span>
              <p>Autentikasi terverifikasi menggunakan Firebase Authentication dengan pembatasan akses per sekolah.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-[#0F2342] font-semibold tabular-nums">02.</span>
              <p>Data Rapor Pendidikan, RKJP, dan ARKAS tersimpan permanen di Cloud Firestore dan terpisah antar satuan pendidikan.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-[#0F2342] font-semibold tabular-nums">03.</span>
              <p>Analisis AI memisahkan fakta sumber, interpretasi, dan rekomendasi tanpa mengarang nilai atau kode rekening.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
