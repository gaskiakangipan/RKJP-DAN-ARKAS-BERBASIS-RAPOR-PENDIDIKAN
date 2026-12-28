import React, { useMemo, useState } from 'react';
import { Search, ArrowUpDown, Download } from 'lucide-react';
import type { NavSectionId, RaporIndicator, SchoolProfile } from '../../types/askia';
import { exportIndicatorsExcel } from '../../utils/exportDocs';

interface DataIndikatorViewProps {
  school: SchoolProfile | null;
  indicators: RaporIndicator[];
  onNavigate: (id: NavSectionId) => void;
}

type SortKey = 'kodeIndikator' | 'namaIndikator' | 'nilaiCapaian' | 'predikat';

export function DataIndikatorView({ school, indicators, onNavigate }: DataIndikatorViewProps) {
  const [search, setSearch] = useState('');
  const [sheetFilter, setSheetFilter] = useState('all');
  const [colorFilter, setColorFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('kodeIndikator');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const sheets = useMemo(() => Array.from(new Set(indicators.map((i) => i.sheetName))).sort(), [indicators]);
  const colors = useMemo(
    () => Array.from(new Set(indicators.map((i) => i.labelWarna).filter(Boolean))).sort(),
    [indicators],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicators
      .filter((ind) => {
        if (sheetFilter !== 'all' && ind.sheetName !== sheetFilter) return false;
        if (colorFilter !== 'all' && ind.labelWarna !== colorFilter) return false;
        if (!q) return true;
        return (
          ind.kodeIndikator.toLowerCase().includes(q) ||
          ind.namaIndikator.toLowerCase().includes(q) ||
          ind.namaSubindikator.toLowerCase().includes(q) ||
          ind.predikat.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'nilaiCapaian') {
          cmp = (a.nilaiCapaian ?? -Infinity) - (b.nilaiCapaian ?? -Infinity);
        } else {
          cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''), 'id');
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [indicators, search, sheetFilter, colorFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Data Indikator Rapor Pendidikan</h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh nilai capaian ditampilkan sesuai sumber asli tanpa modifikasi otomatis.
          </p>
        </div>
        {school && indicators.length > 0 && (
          <button
            type="button"
            onClick={() => exportIndicatorsExcel(school, filtered)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama indikator, subindikator, atau predikat..."
            aria-label="Cari indikator"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <select
          aria-label="Filter worksheet"
          value={sheetFilter}
          onChange={(e) => setSheetFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-700"
        >
          <option value="all">Semua Worksheet</option>
          {sheets.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter label warna"
          value={colorFilter}
          onChange={(e) => setColorFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-700"
        >
          <option value="all">Semua Label Warna</option>
          {colors.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {indicators.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Belum ada data indikator</p>
            <p className="text-xs text-slate-500 mt-1">
              Unggah file Excel Rapor Pendidikan terlebih dahulu untuk menampilkan tabel indikator.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('upload-rapor')}
              className="mt-4 px-4 py-2 bg-[#0F2342] text-white text-xs font-medium rounded-lg hover:bg-[#16325C]"
            >
              Upload Rapor Pendidikan
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-medium text-slate-600">
                      <button type="button" onClick={() => toggleSort('kodeIndikator')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Kode <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium text-slate-600">
                      <button type="button" onClick={() => toggleSort('namaIndikator')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Indikator / Subindikator <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium text-slate-600">Worksheet</th>
                    <th className="py-3 px-4 font-medium text-slate-600 text-right">
                      <button type="button" onClick={() => toggleSort('nilaiCapaian')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Nilai Asli <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium text-slate-600 text-right">Target</th>
                    <th className="py-3 px-4 font-medium text-slate-600">
                      <button type="button" onClick={() => toggleSort('predikat')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Predikat / Warna <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium text-slate-600">Tahun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((ind) => (
                    <tr key={ind.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {ind.kodeIndikator || '-'}
                      </td>
                      <td className="py-3 px-4 min-w-[260px]">
                        <p className="font-medium text-slate-900">{ind.namaIndikator}</p>
                        {ind.namaSubindikator && (
                          <p className="text-slate-500 mt-0.5">{ind.namaSubindikator}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{ind.sheetName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {ind.nilaiCapaianRaw}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {ind.targetCapaian ?? '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <span>{ind.predikat || '-'}</span>
                        {ind.labelWarna && (
                          <span className="text-slate-400"> · {ind.labelWarna}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {ind.tahunData}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
              <span>Menampilkan {filtered.length} dari {indicators.length} indikator</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
