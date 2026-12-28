import React from 'react';
import {
  LayoutDashboard,
  Building2,
  Upload,
  TableProperties,
  BrainCircuit,
  ListChecks,
  SearchCode,
  Lightbulb,
  FileText,
  Calculator,
  FolderOpen,
  History,
  Settings,
  X,
} from 'lucide-react';
import type { NavSectionId } from '../types/askia';

export interface NavItemDef {
  id: NavSectionId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Utama', icon: LayoutDashboard },
  { id: 'profil-sekolah', label: 'Profil Sekolah', group: 'Utama', icon: Building2 },
  { id: 'upload-rapor', label: 'Upload Rapor Pendidikan', group: 'Data Sumber', icon: Upload },
  { id: 'data-indikator', label: 'Data Indikator', group: 'Data Sumber', icon: TableProperties },
  { id: 'analisis-rapor', label: 'Analisis Rapor Pendidikan', group: 'Analisis AI', icon: BrainCircuit },
  { id: 'prioritas-pembenahan', label: 'Prioritas Pembenahan', group: 'Analisis AI', icon: ListChecks },
  { id: 'akar-masalah', label: 'Analisis Akar Masalah', group: 'Analisis AI', icon: SearchCode },
  { id: 'rekomendasi-program', label: 'Rekomendasi Program', group: 'Analisis AI', icon: Lightbulb },
  { id: 'generator-rkjp', label: 'Generator RKJP', group: 'Dokumen & Anggaran', icon: FileText },
  { id: 'generator-arkas', label: 'Generator ARKAS', group: 'Dokumen & Anggaran', icon: Calculator },
  { id: 'dokumen-saya', label: 'Dokumen Saya', group: 'Arsip & Sistem', icon: FolderOpen },
  { id: 'riwayat-aktivitas', label: 'Riwayat Aktivitas', group: 'Arsip & Sistem', icon: History },
  { id: 'pengaturan', label: 'Pengaturan', group: 'Arsip & Sistem', icon: Settings },
];

const GROUPS = ['Utama', 'Data Sumber', 'Analisis AI', 'Dokumen & Anggaran', 'Arsip & Sistem'];

interface SidebarProps {
  active: NavSectionId;
  onSelect: (id: NavSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  schoolName?: string;
}

export function Sidebar({ active, onSelect, mobileOpen, onCloseMobile, schoolName }: SidebarProps) {
  const content = (
    <div className="flex flex-col h-full bg-[#0A192F] text-slate-200 select-none">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-white text-[#0A192F] flex items-center justify-center font-bold text-sm shrink-0">
            A
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white tracking-tight truncate">ASKIA</p>
            <p className="text-[11px] text-slate-400 truncate">RKJP &amp; ARKAS 2026</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup navigasi"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Menu utama ASKIA" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {GROUPS.map((group) => (
          <div key={group}>
            <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
              {group}
            </p>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                        isActive
                          ? 'bg-[#1D4176] text-white font-medium'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-300' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Active School Footer */}
      <div className="px-5 py-4 border-t border-white/10 shrink-0">
        <p className="text-[11px] text-slate-400">Sekolah aktif</p>
        <p className="text-xs font-medium text-white truncate mt-0.5">
          {schoolName || 'Belum diisi'}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 h-screen sticky top-0 border-r border-slate-800/40">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[270px] max-w-[85vw] h-full shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
