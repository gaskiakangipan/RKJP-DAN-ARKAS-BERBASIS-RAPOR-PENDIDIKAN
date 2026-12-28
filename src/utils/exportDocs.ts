import ExcelJS from 'exceljs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  ArkasDocument,
  ArkasItem,
  ExportTemplateConfig,
  RaporIndicator,
  RkjpDocument,
  SchoolProfile,
} from '../types/askia';
import { formatRupiah } from './arkasCalc';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function safeFileSlug(text: string): string {
  return (text || 'dokumen')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const DEFAULT_TEMPLATE_CONFIG: ExportTemplateConfig = {
  kopInstansi: 'PEMERINTAH KABUPATEN / KOTA',
  kopDinas: 'DINAS PENDIDIKAN',
  tempatPenetapan: 'Indonesia',
  jabatanPenandatangan: 'Kepala Sekolah',
  nipKepalaSekolah: '',
  accentColorHex: '0F2342',
};

/** Download an empty Rapor Pendidikan Excel template with valid headers */
export async function downloadRaporTemplateExcel(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Capaian Rapor Pendidikan');

  ws.addRow(['FORMAT TEMPLATE IMPOR RAPOR PENDIDIKAN — ASKIA']);
  ws.addRow(['Petunjuk: Isi baris mulai baris ke-4 sesuai data asli Rapor Pendidikan tanpa mengubah nilai sumber.']);
  ws.addRow([
    'Kode Indikator',
    'Nama Indikator',
    'Subindikator',
    'Nilai Capaian',
    'Target',
    'Predikat',
    'Label Warna',
    'Tahun',
  ]);
  ws.addRow([
    'A.1',
    'Contoh: Kemampuan Literasi',
    'Proporsi peserta didik dengan kemampuan literasi di atas kompetensi minimum',
    '',
    '',
    '',
    '',
    '2026',
  ]);

  ws.getRow(1).font = { bold: true, size: 13, color: { argb: 'FF0F2342' } };
  ws.getRow(2).font = { italic: true, size: 10, color: { argb: 'FF475569' } };
  const headerRow = ws.getRow(3);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2342' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  ws.columns = [
    { width: 16 },
    { width: 32 },
    { width: 42 },
    { width: 15 },
    { width: 12 },
    { width: 18 },
    { width: 15 },
    { width: 10 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'template-rapor-pendidikan-askia.xlsx',
  );
}

/** Export ARKAS to formatted Excel (.xlsx) */
export async function exportArkasExcel(
  school: SchoolProfile,
  arkas: ArkasDocument,
  items: ArkasItem[],
  tpl: ExportTemplateConfig = DEFAULT_TEMPLATE_CONFIG,
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ARKAS');

  ws.mergeCells('A1:K1');
  ws.getCell('A1').value = `${tpl.kopInstansi} — ${tpl.kopDinas}`;
  ws.getCell('A1').font = { bold: true, size: 12, color: { argb: `FF${tpl.accentColorHex}` } };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells('A2:K2');
  ws.getCell('A2').value = arkas.judul.toUpperCase();
  ws.getCell('A2').font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.mergeCells('A3:K3');
  ws.getCell('A3').value = `${school.namaSekolah} | NPSN: ${school.npsn} | Tahun Anggaran: ${arkas.tahunAnggaran}`;
  ws.getCell('A3').font = { size: 10, color: { argb: 'FF475569' } };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  ws.addRow([]);

  const headerRow = ws.addRow([
    'No',
    'Program',
    'Kegiatan',
    'Subkegiatan',
    'Kode Rekening',
    'Uraian Belanja',
    'Volume',
    'Satuan',
    'Harga Satuan (Rp)',
    'Jumlah Anggaran (Rp)',
    'Sumber Dana / Waktu',
  ]);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${tpl.accentColorHex}` } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  items.forEach((item, idx) => {
    const r = ws.addRow([
      idx + 1,
      item.program,
      item.kegiatan,
      item.subkegiatan,
      item.kodeRekening || '-',
      item.uraianBelanja,
      item.volume,
      item.satuan,
      item.hargaSatuan,
      item.jumlahAnggaran,
      `${item.sumberDana} · ${item.waktuPelaksanaan}`,
    ]);
    r.eachCell((cell, col) => {
      cell.font = { size: 10 };
      cell.alignment = {
        vertical: 'top',
        horizontal: col === 1 ? 'center' : col >= 7 && col <= 10 ? 'right' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (col === 9 || col === 10) {
        cell.numFmt = '#,##0';
      }
    });
  });

  const totalRow = ws.addRow([
    '',
    'TOTAL ANGGARAN',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    items.reduce((sum, i) => sum + i.jumlahAnggaran, 0),
    '',
  ]);
  ws.mergeCells(`B${totalRow.number}:I${totalRow.number}`);
  totalRow.eachCell((cell, col) => {
    cell.font = { bold: true, size: 10, color: { argb: `FF${tpl.accentColorHex}` } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6EEF8' } };
    if (col === 10) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right' };
    }
  });

  ws.columns = [
    { width: 6 },
    { width: 24 },
    { width: 24 },
    { width: 22 },
    { width: 16 },
    { width: 30 },
    { width: 10 },
    { width: 12 },
    { width: 18 },
    { width: 20 },
    { width: 24 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `arkas-${safeFileSlug(school.namaSekolah)}-${arkas.tahunAnggaran}.xlsx`,
  );
}

/** Export Indicators to Excel (.xlsx) */
export async function exportIndicatorsExcel(
  school: SchoolProfile,
  indicators: RaporIndicator[],
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data Indikator');

  ws.addRow([`DATA INDIKATOR RAPOR PENDIDIKAN — ${school.namaSekolah} (NPSN: ${school.npsn})`]);
  ws.getRow(1).font = { bold: true, size: 12, color: { argb: 'FF0F2342' } };
  ws.addRow([]);

  const h = ws.addRow([
    'No',
    'Worksheet',
    'Kode',
    'Indikator',
    'Subindikator',
    'Nilai Asli',
    'Target',
    'Predikat',
    'Label Warna',
    'Tahun',
  ]);
  h.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2342' } };
  });

  indicators.forEach((ind, idx) => {
    ws.addRow([
      idx + 1,
      ind.sheetName,
      ind.kodeIndikator,
      ind.namaIndikator,
      ind.namaSubindikator,
      ind.nilaiCapaianRaw,
      ind.targetCapaian ?? '-',
      ind.predikat || '-',
      ind.labelWarna || '-',
      ind.tahunData,
    ]);
  });

  ws.columns = [
    { width: 6 },
    { width: 20 },
    { width: 12 },
    { width: 32 },
    { width: 36 },
    { width: 14 },
    { width: 12 },
    { width: 18 },
    { width: 14 },
    { width: 10 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `indikator-rapor-${safeFileSlug(school.namaSekolah)}.xlsx`,
  );
}

/** Export RKJP to Excel (.xlsx) */
export async function exportRkjpExcel(
  school: SchoolProfile,
  rkjp: RkjpDocument,
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Dokumen RKJP');

  ws.addRow([rkjp.judul]);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF0F2342' } };
  ws.addRow([`${school.namaSekolah} | NPSN: ${school.npsn} | Periode: ${rkjp.periodeMulai}–${rkjp.periodeSelesai}`]);
  ws.addRow([]);

  const h = ws.addRow(['No', 'Komponen RKJP', 'Uraian']);
  h.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2342' } };
  });

  const sections: [string, string][] = [
    ['Visi', rkjp.visi],
    ['Misi', rkjp.misi],
    ['Analisis Kondisi Sekolah', rkjp.analisisKondisi],
    ['Analisis Rapor Pendidikan', rkjp.analisisRapor],
    ['Permasalahan', rkjp.permasalahan],
    ['Akar Masalah', rkjp.akarMasalah],
    ['Tujuan Strategis', rkjp.tujuanStrategis],
    ['Sasaran Pengembangan', rkjp.sasaranPengembangan],
    ['Program Prioritas', rkjp.programPrioritas],
    ['Indikator Keberhasilan', rkjp.indikatorKeberhasilan],
    ['Target Capaian', rkjp.targetCapaian],
    ['Tahapan Pelaksanaan', rkjp.tahapanPelaksanaan],
    ['Monitoring dan Evaluasi', rkjp.monitoringEvaluasi],
  ];

  sections.forEach(([title, body], idx) => {
    const row = ws.addRow([idx + 1, title, body || '-']);
    row.eachCell((cell) => {
      cell.alignment = { wrapText: true, vertical: 'top' };
    });
  });

  ws.columns = [{ width: 6 }, { width: 28 }, { width: 85 }];

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `rkjp-${safeFileSlug(school.namaSekolah)}-${rkjp.periodeMulai}-${rkjp.periodeSelesai}.xlsx`,
  );
}

/** Export RKJP to formatted Word (.docx) */
export async function exportRkjpWord(
  school: SchoolProfile,
  rkjp: RkjpDocument,
  tpl: ExportTemplateConfig = DEFAULT_TEMPLATE_CONFIG,
): Promise<void> {
  const sections: [string, string][] = [
    ['1. Identitas Sekolah', `Nama Sekolah: ${school.namaSekolah}\nNPSN: ${school.npsn}\nJenjang/Status: ${school.jenjang} / ${school.statusSekolah}\nAlamat: ${school.alamat}, Desa/Kel. ${school.desaKelurahan}, Kec. ${school.kecamatan}, ${school.kabupatenKota}, ${school.provinsi}\nKepala Sekolah: ${school.namaKepalaSekolah}\nTahun Pelajaran: ${school.tahunPelajaran} | Tahun Anggaran: ${school.tahunAnggaran}`],
    ['2. Visi Sekolah', rkjp.visi],
    ['3. Misi Sekolah', rkjp.misi],
    ['4. Analisis Kondisi Sekolah', rkjp.analisisKondisi],
    ['5. Analisis Rapor Pendidikan', rkjp.analisisRapor],
    ['6. Permasalahan', rkjp.permasalahan],
    ['7. Akar Masalah', rkjp.akarMasalah],
    ['8. Tujuan Strategis', rkjp.tujuanStrategis],
    ['9. Sasaran Pengembangan', rkjp.sasaranPengembangan],
    ['10. Program Prioritas', rkjp.programPrioritas],
    ['11. Indikator Keberhasilan', rkjp.indikatorKeberhasilan],
    ['12. Target Capaian', rkjp.targetCapaian],
    ['13. Tahapan Pelaksanaan', rkjp.tahapanPelaksanaan],
    ['14. Monitoring dan Evaluasi', rkjp.monitoringEvaluasi],
  ];

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: tpl.kopInstansi, bold: true, size: 22, color: tpl.accentColorHex }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({ text: tpl.kopDinas, bold: true, size: 22, color: tpl.accentColorHex }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 120 },
      children: [
        new TextRun({ text: rkjp.judul.toUpperCase(), bold: true, size: 28, color: '0F172A' }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: `${school.namaSekolah} · Periode ${rkjp.periodeMulai}–${rkjp.periodeSelesai}`,
          size: 22,
          color: '475569',
        }),
      ],
    }),
  ];

  sections.forEach(([title, content]) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 80 },
        children: [new TextRun({ text: title, bold: true, size: 24, color: tpl.accentColorHex })],
      }),
    );
    (content || '-').split('\n').forEach((line) => {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [new TextRun({ text: line || ' ', size: 21, color: '1E293B' })],
        }),
      );
    });
  });

  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 400, after: 600 },
      children: [
        new TextRun({
          text: `${tpl.tempatPenetapan}, ${new Date().toLocaleDateString('id-ID')}\n${tpl.jabatanPenandatangan},`,
          size: 21,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({ text: school.namaKepalaSekolah, bold: true, underline: {}, size: 21 }),
      ],
    }),
  );
  if (tpl.nipKepalaSekolah) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ text: `NIP. ${tpl.nipKepalaSekolah}`, size: 20 })],
      }),
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `rkjp-${safeFileSlug(school.namaSekolah)}-${rkjp.periodeMulai}-${rkjp.periodeSelesai}.docx`);
}

/** Export ARKAS to formatted Word (.docx) */
export async function exportArkasWord(
  school: SchoolProfile,
  arkas: ArkasDocument,
  items: ArkasItem[],
  tpl: ExportTemplateConfig = DEFAULT_TEMPLATE_CONFIG,
): Promise<void> {
  const border = { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' };
  const borders = { top: border, bottom: border, left: border, right: border };

  const headerCells = ['No', 'Program / Kegiatan', 'Kode Rek.', 'Uraian Belanja', 'Vol', 'Harga Satuan', 'Jumlah'].map(
    (txt) =>
      new TableCell({
        shading: { fill: tpl.accentColorHex },
        borders,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: txt, bold: true, color: 'FFFFFF', size: 18 })],
          }),
        ],
      }),
  );

  const dataRows = items.map(
    (item, idx) =>
      new TableRow({
        children: [
          new TableCell({
            borders,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(idx + 1), size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ children: [new TextRun({ text: `${item.program}\n${item.kegiatan}`, size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ children: [new TextRun({ text: item.kodeRekening || '-', size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ children: [new TextRun({ text: item.uraianBelanja, size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${item.volume} ${item.satuan}`, size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatRupiah(item.hargaSatuan), size: 17 })] })],
          }),
          new TableCell({
            borders,
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatRupiah(item.jumlahAnggaran), bold: true, size: 17 })] })],
          }),
        ],
      }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: `${tpl.kopInstansi} — ${tpl.kopDinas}`, bold: true, size: 22, color: tpl.accentColorHex })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
            children: [new TextRun({ text: arkas.judul.toUpperCase(), bold: true, size: 26 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            children: [new TextRun({ text: `${school.namaSekolah} | NPSN: ${school.npsn} | TA ${arkas.tahunAnggaran}`, size: 20, color: '475569' })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: headerCells }), ...dataRows],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 180 },
            children: [
              new TextRun({
                text: `Total Anggaran: ${formatRupiah(items.reduce((s, i) => s + i.jumlahAnggaran, 0))}`,
                bold: true,
                size: 22,
                color: tpl.accentColorHex,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `arkas-${safeFileSlug(school.namaSekolah)}-${arkas.tahunAnggaran}.docx`);
}

/** Export RKJP to PDF */
export function exportRkjpPdf(
  school: SchoolProfile,
  rkjp: RkjpDocument,
  tpl: ExportTemplateConfig = DEFAULT_TEMPLATE_CONFIG,
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFontSize(11);
  doc.setTextColor(15, 35, 66);
  doc.text(`${tpl.kopInstansi} — ${tpl.kopDinas}`, 105, 16, { align: 'center' });

  doc.setFontSize(14);
  doc.text(rkjp.judul.toUpperCase(), 105, 24, { align: 'center' });

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${school.namaSekolah} · NPSN: ${school.npsn} · Periode ${rkjp.periodeMulai}–${rkjp.periodeSelesai}`, 105, 30, { align: 'center' });

  const body = [
    ['Identitas Sekolah', `${school.namaSekolah} (NPSN ${school.npsn}), ${school.jenjang} ${school.statusSekolah}\n${school.alamat}, ${school.kecamatan}, ${school.kabupatenKota}, ${school.provinsi}\nKepala Sekolah: ${school.namaKepalaSekolah}`],
    ['Visi', rkjp.visi || '-'],
    ['Misi', rkjp.misi || '-'],
    ['Analisis Kondisi Sekolah', rkjp.analisisKondisi || '-'],
    ['Analisis Rapor Pendidikan', rkjp.analisisRapor || '-'],
    ['Permasalahan', rkjp.permasalahan || '-'],
    ['Akar Masalah', rkjp.akarMasalah || '-'],
    ['Tujuan Strategis', rkjp.tujuanStrategis || '-'],
    ['Sasaran Pengembangan', rkjp.sasaranPengembangan || '-'],
    ['Program Prioritas', rkjp.programPrioritas || '-'],
    ['Indikator Keberhasilan', rkjp.indikatorKeberhasilan || '-'],
    ['Target Capaian', rkjp.targetCapaian || '-'],
    ['Tahapan Pelaksanaan', rkjp.tahapanPelaksanaan || '-'],
    ['Monitoring & Evaluasi', rkjp.monitoringEvaluasi || '-'],
  ];

  autoTable(doc, {
    startY: 36,
    head: [['Komponen RKJP', 'Uraian']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [15, 35, 66], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, cellPadding: 3, valign: 'top' },
    columnStyles: { 0: { cellWidth: 46, fontStyle: 'bold' }, 1: { cellWidth: 'auto' } },
  });

  doc.save(`rkjp-${safeFileSlug(school.namaSekolah)}-${rkjp.periodeMulai}-${rkjp.periodeSelesai}.pdf`);
}

/** Export ARKAS to Landscape PDF */
export function exportArkasPdf(
  school: SchoolProfile,
  arkas: ArkasDocument,
  items: ArkasItem[],
  tpl: ExportTemplateConfig = DEFAULT_TEMPLATE_CONFIG,
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(11);
  doc.setTextColor(15, 35, 66);
  doc.text(`${tpl.kopInstansi} — ${tpl.kopDinas}`, 148.5, 14, { align: 'center' });
  doc.setFontSize(13);
  doc.text(arkas.judul.toUpperCase(), 148.5, 21, { align: 'center' });
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${school.namaSekolah} · NPSN: ${school.npsn} · Tahun Anggaran ${arkas.tahunAnggaran}`, 148.5, 27, { align: 'center' });

  const body = items.map((item, idx) => [
    String(idx + 1),
    item.program,
    item.kegiatan,
    item.subkegiatan || '-',
    item.kodeRekening || '-',
    item.uraianBelanja,
    `${item.volume} ${item.satuan}`,
    formatRupiah(item.hargaSatuan),
    formatRupiah(item.jumlahAnggaran),
    `${item.sumberDana}\n${item.waktuPelaksanaan}`,
  ]);

  const total = items.reduce((s, i) => s + i.jumlahAnggaran, 0);

  autoTable(doc, {
    startY: 32,
    head: [['No', 'Program', 'Kegiatan', 'Subkegiatan', 'Kode Rek.', 'Uraian Belanja', 'Volume', 'Harga Satuan', 'Jumlah', 'Sumber / Waktu']],
    body,
    foot: [['', 'TOTAL ANGGARAN', '', '', '', '', '', '', formatRupiah(total), '']],
    theme: 'grid',
    headStyles: { fillColor: [15, 35, 66], textColor: 255, fontSize: 8 },
    footStyles: { fillColor: [230, 238, 248], textColor: [15, 35, 66], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 7.5, cellPadding: 2.2, valign: 'top' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  doc.save(`arkas-${safeFileSlug(school.namaSekolah)}-${arkas.tahunAnggaran}.pdf`);
}
