import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ActivityLog } from '../../types/askia';

export function RiwayatAktivitasView({ logs }: { logs: ActivityLog[] }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.targetName.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q),
    );
  }, [logs, search]);

  const formatTime = (ts: unknown): string => {
    if (!ts) return '-';
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('id-ID');
    }
    return String(ts);
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-xl font-semibold text-[#0F172A]">Riwayat Aktivitas</h1>
        <p className="text-sm text-slate-600 mt-1">
          Catatan perubahan data profil, unggahan rapor, analisis AI, dokumen RKJP, dan anggaran ARKAS.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pengguna, aksi, atau modul..."
            aria-label="Cari riwayat aktivitas"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Belum ada riwayat aktivitas yang tercatat.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-medium text-slate-600">Waktu</th>
                  <th className="py-3 px-4 font-medium text-slate-600">Pengguna</th>
                  <th className="py-3 px-4 font-medium text-slate-600">Modul</th>
                  <th className="py-3 px-4 font-medium text-slate-600">Aktivitas</th>
                  <th className="py-3 px-4 font-medium text-slate-600">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {log.actorName}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{log.module}</td>
                    <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                      {log.action} <span className="text-slate-500">{log.targetName}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
