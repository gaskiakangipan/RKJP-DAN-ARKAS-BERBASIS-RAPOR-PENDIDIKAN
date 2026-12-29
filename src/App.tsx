import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Menu } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { NAV_ITEMS, Sidebar } from './components/Sidebar';
import { DashboardView } from './components/views/DashboardView';
import { ProfilSekolahView } from './components/views/ProfilSekolahView';
import { UploadRaporView } from './components/views/UploadRaporView';
import { DataIndikatorView } from './components/views/DataIndikatorView';
import { AnalisisView } from './components/views/AnalisisView';
import { GeneratorRkjpView } from './components/views/GeneratorRkjpView';
import { GeneratorArkasView } from './components/views/GeneratorArkasView';
import { DokumenSayaView } from './components/views/DokumenSayaView';
import { RiwayatAktivitasView } from './components/views/RiwayatAktivitasView';
import { PengaturanView } from './components/views/PengaturanView';
import {
  fetchActivityLogs,
  fetchAnalyses,
  fetchArkasDocs,
  fetchIndicators,
  fetchRaporUploads,
  fetchRekeningRefs,
  fetchRkjpDocs,
} from './services/db';
import type {
  ActivityLog,
  AnalysisReport,
  ArkasDocument,
  ExportTemplateConfig,
  NavSectionId,
  RaporIndicator,
  RaporUpload,
  RekeningRef,
  RekomendasiProgramItem,
  RkjpDocument,
} from './types/askia';
import { DEFAULT_TEMPLATE_CONFIG } from './utils/exportDocs';
import { ROLE_LABELS } from './utils/validation';

const TEMPLATE_STORAGE_KEY = 'askia_export_template_v1';

function WorkspaceApp() {
  const { firebaseUser, profile, activeSchool, authReady, logout } = useAuth();
  const [activeNav, setActiveNav] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [uploads, setUploads] = useState<RaporUpload[]>([]);
  const [indicators, setIndicators] = useState<RaporIndicator[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisReport[]>([]);
  const [rkjpDocs, setRkjpDocs] = useState<RkjpDocument[]>([]);
  const [arkasDocs, setArkasDocs] = useState<ArkasDocument[]>([]);
  const [rekeningRefs, setRekeningRefs] = useState<RekeningRef[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [openRkjpId, setOpenRkjpId] = useState<string | null>(null);
  const [openArkasId, setOpenArkasId] = useState<string | null>(null);
  const [prefillArkasProgram, setPrefillArkasProgram] = useState<RekomendasiProgramItem | null>(null);

  const [templateConfig, setTemplateConfig] = useState<ExportTemplateConfig>(() => {
    try {
      const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
      if (raw) return { ...DEFAULT_TEMPLATE_CONFIG, ...JSON.parse(raw) };
    } catch {
      // Ignore storage error
    }
    return DEFAULT_TEMPLATE_CONFIG;
  });

  const handleUpdateTemplate = (cfg: ExportTemplateConfig) => {
    setTemplateConfig(cfg);
    try {
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // Ignore storage error
    }
  };

  const loadSchoolData = useCallback(async () => {
    if (!activeSchool?.id || !firebaseUser) {
      setUploads([]);
      setIndicators([]);
      setAnalyses([]);
      setRkjpDocs([]);
      setArkasDocs([]);
      setRekeningRefs([]);
      setActivityLogs([]);
      return;
    }

    setLoadingData(true);
    setDataError(null);
    try {
      const sid = activeSchool.id;
      const [u, ind, anl, rkj, ark, refs, logs] = await Promise.all([
        fetchRaporUploads(sid),
        fetchIndicators(sid),
        fetchAnalyses(sid),
        fetchRkjpDocs(sid),
        fetchArkasDocs(sid),
        fetchRekeningRefs(sid),
        fetchActivityLogs(sid),
      ]);
      setUploads(u);
      setIndicators(ind);
      setAnalyses(anl);
      setRkjpDocs(rkj);
      setArkasDocs(ark);
      setRekeningRefs(refs);
      setActivityLogs(logs);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal memuat data sekolah dari database.');
    } finally {
      setLoadingData(false);
    }
  }, [activeSchool?.id, firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      loadSchoolData();
    }
  }, [authReady, firebaseUser, loadSchoolData]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F2342] text-white font-bold flex items-center justify-center mx-auto">
            A
          </div>
          <p className="text-sm text-slate-600">Memuat ruang kerja ASKIA...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen />;
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#F4F6FA]">
      <Sidebar
        active={activeNav}
        onSelect={setActiveNav}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        schoolName={activeSchool?.namaSekolah}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="font-semibold text-[#0F2342] whitespace-nowrap">ASKIA</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-700 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900 leading-tight truncate max-w-[180px]">
                {profile?.displayName || firebaseUser.displayName || firebaseUser.email}
              </p>
              <p className="text-[11px] text-slate-500 leading-tight">
                {ROLE_LABELS[profile?.role || 'admin_sekolah'] || 'Admin Sekolah'}
              </p>
            </div>
            {firebaseUser.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt="Foto profil"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#E6EEF8] text-[#0F2342] text-xs font-semibold flex items-center justify-center">
                {(profile?.displayName || firebaseUser.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              title="Keluar"
              aria-label="Keluar dari aplikasi"
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {dataError && (
            <div role="alert" className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {dataError}
            </div>
          )}

          {loadingData && activeNav === 'dashboard' && (
            <p className="mb-4 text-xs text-slate-500">Menyinkronkan data sekolah...</p>
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              school={activeSchool}
              uploads={uploads}
              indicators={indicators}
              analyses={analyses}
              rkjpDocs={rkjpDocs}
              arkasDocs={arkasDocs}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'profil-sekolah' && (
            <ProfilSekolahView onSaved={loadSchoolData} />
          )}

          {activeNav === 'upload-rapor' && (
            <UploadRaporView
              uploads={uploads}
              onSaved={loadSchoolData}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'data-indikator' && (
            <DataIndikatorView
              school={activeSchool}
              indicators={indicators}
              onNavigate={setActiveNav}
            />
          )}

          {(activeNav === 'analisis-rapor' ||
            activeNav === 'prioritas-pembenahan' ||
            activeNav === 'akar-masalah' ||
            activeNav === 'rekomendasi-program') && (
            <AnalisisView
              mode={activeNav}
              school={activeSchool}
              uploads={uploads}
              indicators={indicators}
              analyses={analyses}
              onAnalysisSaved={loadSchoolData}
              onNavigate={setActiveNav}
              onSendProgramToArkas={(rec) => {
                setPrefillArkasProgram(rec);
                setActiveNav('generator-arkas');
              }}
            />
          )}

          {activeNav === 'generator-rkjp' && (
            <GeneratorRkjpView
              school={activeSchool}
              analyses={analyses}
              rkjpDocs={rkjpDocs}
              initialDocId={openRkjpId}
              templateConfig={templateConfig}
              onSaved={loadSchoolData}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'generator-arkas' && (
            <GeneratorArkasView
              school={activeSchool}
              arkasDocs={arkasDocs}
              rekeningRefs={rekeningRefs}
              initialDocId={openArkasId}
              prefillProgram={prefillArkasProgram}
              onClearPrefill={() => setPrefillArkasProgram(null)}
              templateConfig={templateConfig}
              onSaved={loadSchoolData}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'dokumen-saya' && (
            <DokumenSayaView
              uploads={uploads}
              rkjpDocs={rkjpDocs}
              arkasDocs={arkasDocs}
              onOpenRkjp={(id) => {
                setOpenRkjpId(id);
                setActiveNav('generator-rkjp');
              }}
              onOpenArkas={(id) => {
                setOpenArkasId(id);
                setActiveNav('generator-arkas');
              }}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'riwayat-aktivitas' && (
            <RiwayatAktivitasView logs={activityLogs} />
          )}

          {activeNav === 'pengaturan' && (
            <PengaturanView
              school={activeSchool}
              rekeningRefs={rekeningRefs}
              templateConfig={templateConfig}
              onUpdateTemplate={handleUpdateTemplate}
              onRefsChanged={loadSchoolData}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
