import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

// Load public Firebase web config for ID token verification via Identity Toolkit REST API
let firebaseWebApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    firebaseWebApiKey = String(raw.apiKey || '');
  }
} catch {
  firebaseWebApiKey = '';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi diperlukan. Silakan login kembali.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseWebApiKey) {
    res.status(401).json({ error: 'Token autentikasi tidak valid atau konfigurasi Firebase tidak tersedia.' });
    return;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan login ulang.' });
      return;
    }
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Pengguna tidak teridentifikasi.' });
      return;
    }
    (req as Request & { authUser?: VerifiedUser }).authUser = {
      uid: user.localId,
      email: user.email || '',
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(502).json({ error: 'Gagal memverifikasi sesi dengan layanan autentikasi.' });
  }
}

const AnalyzeSchema = z.object({
  school: z.object({
    namaSekolah: z.string().min(1).max(200),
    npsn: z.string().max(20).optional().default(''),
    jenjang: z.string().max(30).optional().default(''),
    statusSekolah: z.string().max(30).optional().default(''),
    kabupatenKota: z.string().max(120).optional().default(''),
    provinsi: z.string().max(120).optional().default(''),
    tahunPelajaran: z.string().max(30).optional().default(''),
  }),
  indicators: z
    .array(
      z.object({
        id: z.string().max(128),
        kodeIndikator: z.string().max(60).optional().default(''),
        namaIndikator: z.string().min(1).max(300),
        namaSubindikator: z.string().max(400).optional().default(''),
        nilaiCapaian: z.number().nullable().optional(),
        nilaiCapaianRaw: z.string().max(100),
        targetCapaian: z.number().nullable().optional(),
        predikat: z.string().max(120).optional().default(''),
        labelWarna: z.string().max(60).optional().default(''),
        tahunData: z.string().max(20).optional().default(''),
      }),
    )
    .min(1)
    .max(500),
});

type IndicatorInput = z.infer<typeof AnalyzeSchema>['indicators'][number];

function cleanCell(value: string | number | null | undefined, maxLen = 120): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function getPriorityRank(ind: IndicatorInput): number {
  const text = `${ind.labelWarna} ${ind.predikat}`.toLowerCase();
  if (text.includes('merah') || text.includes('kurang') || text.includes('rendah') || text.includes('perlu')) {
    return 0;
  }
  if (text.includes('kuning') || text.includes('sedang') || text.includes('cukup')) {
    return 1;
  }
  if (typeof ind.nilaiCapaian === 'number' && typeof ind.targetCapaian === 'number' && ind.nilaiCapaian < ind.targetCapaian) {
    return 2;
  }
  if (text.includes('hijau') || text.includes('baik')) {
    return 3;
  }
  if (text.includes('biru') || text.includes('sangat baik')) {
    return 4;
  }
  return 2;
}

function summarizeIndicators(indicators: IndicatorInput[]) {
  const predikatCounts: Record<string, number> = {};
  const warnaCounts: Record<string, number> = {};
  const numericVals: number[] = [];

  for (const ind of indicators) {
    const p = ind.predikat?.trim() || 'Tidak tercantum';
    const w = ind.labelWarna?.trim() || 'Tidak tercantum';
    predikatCounts[p] = (predikatCounts[p] || 0) + 1;
    warnaCounts[w] = (warnaCounts[w] || 0) + 1;
    if (typeof ind.nilaiCapaian === 'number' && Number.isFinite(ind.nilaiCapaian)) {
      numericVals.push(ind.nilaiCapaian);
    }
  }

  numericVals.sort((a, b) => a - b);
  const avg =
    numericVals.length > 0
      ? Number((numericVals.reduce((s, n) => s + n, 0) / numericVals.length).toFixed(2))
      : null;

  return {
    totalIndikator: indicators.length,
    jumlahNumerik: numericVals.length,
    rataRataNumerik: avg,
    nilaiTerendah: numericVals.length > 0 ? numericVals[0] : null,
    nilaiTertinggi: numericVals.length > 0 ? numericVals[numericVals.length - 1] : null,
    distribusiPredikat: predikatCounts,
    distribusiWarna: warnaCounts,
  };
}

function selectPriorityIndicators(indicators: IndicatorInput[], limit = 40): IndicatorInput[] {
  const sorted = [...indicators].sort((a, b) => {
    const rankDiff = getPriorityRank(a) - getPriorityRank(b);
    if (rankDiff !== 0) return rankDiff;
    const aNum = typeof a.nilaiCapaian === 'number' ? a.nilaiCapaian : Number.POSITIVE_INFINITY;
    const bNum = typeof b.nilaiCapaian === 'number' ? b.nilaiCapaian : Number.POSITIVE_INFINITY;
    if (aNum !== bNum) return aNum - bNum;
    return a.id.localeCompare(b.id);
  });
  return sorted.slice(0, limit);
}

function formatCompactRows(indicators: IndicatorInput[]): string {
  const header = 'id|kode|indikator|subindikator|nilaiAsli|target|predikat|warna|tahun';
  const lines = indicators.map((ind) =>
    [
      cleanCell(ind.id, 60),
      cleanCell(ind.kodeIndikator, 30),
      cleanCell(ind.namaIndikator, 100),
      cleanCell(ind.namaSubindikator, 100),
      cleanCell(ind.nilaiCapaianRaw, 40),
      ind.targetCapaian ?? '-',
      cleanCell(ind.predikat, 40),
      cleanCell(ind.labelWarna, 30),
      cleanCell(ind.tahunData, 12),
    ].join('|'),
  );
  return [header, ...lines].join('\n');
}

function parseModelJson<T>(rawText: string): T {
  let cleaned = rawText.trim();
  // Strip markdown code fences if the model accidentally wrapped JSON
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Format JSON dari respons AI tidak valid.');
  }
}

function mapGeminiError(err: unknown, fallback: string): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Batas kuota layanan AI sedang tercapai. Tunggu beberapa saat atau periksa kuota pada Settings > Secrets.',
    };
  }
  if (raw.includes('403') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Kunci API Gemini tidak valid atau akses ditolak. Silakan periksa Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || fallback };
}

function wantsNdjsonStream(req: Request): boolean {
  const accept = String(req.headers.accept || '');
  return accept.includes('application/x-ndjson');
}

function initNdjsonStream(res: Response) {
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let closed = false;
  res.on('close', () => {
    closed = true;
  });

  const write = (payload: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    try {
      res.write(`${JSON.stringify(payload)}\n`);
    } catch {
      closed = true;
    }
  };

  const heartbeat = setInterval(() => {
    write({ type: 'ping' });
  }, 4000);

  return {
    write,
    isClosed: () => closed || res.writableEnded,
    finish: () => {
      clearInterval(heartbeat);
      if (!closed && !res.writableEnded) {
        res.end();
      }
    },
  };
}

const RkjpDraftSchema = z.object({
  school: AnalyzeSchema.shape.school,
  periodeMulai: z.string().min(4).max(10),
  periodeSelesai: z.string().min(4).max(10),
  ringkasanAnalisis: z.string().max(6000),
  prioritas: z.array(z.string().max(400)).max(30),
  akarMasalah: z.array(z.string().max(400)).max(30),
  rekomendasi: z.array(z.string().max(500)).max(30),
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ASKIA API',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/ai/analyze', requireFirebaseAuth, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Kunci API Gemini belum dikonfigurasi pada server. Silakan periksa panel Settings > Secrets.',
    });
    return;
  }

  const parsed = AnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format data analisis tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const { school, indicators } = parsed.data;
  const summaryStats = summarizeIndicators(indicators);
  const selectedRows = selectPriorityIndicators(indicators, 40);
  const compactTable = formatCompactRows(selectedRows);

  const systemInstruction = `Anda analis perencanaan mutu pendidikan Indonesia untuk sistem ASKIA.
Hasilkan JSON sesuai skema dalam Bahasa Indonesia formal dan RINGKAS (1-2 kalimat per poin agar cepat dan mudah dibaca).

ATURAN WAJIB:
1. DILARANG mengarang angka, nilai capaian, kode indikator, kode rekening, atau fakta yang tidak ada pada input.
2. Pisahkan secara tegas:
   - FAKTA: kutipan persis dari data input (id, kode, nama, nilaiAsli, target, predikat).
   - INTERPRETASI: penjelasan logis arti kesenjangan atau pola data.
   - REKOMENDASI: program peningkatan mutu realistis untuk sekolah.
3. Setiap item pada indikatorPrioritas, akarMasalah, dan rekomendasiProgram WAJIB memakai indikatorRefId dan kodeIndikator asli dari tabel input.
4. Jika akar masalah belum terbukti langsung oleh angka, isi tingkatKeyakinan "Perlu Verifikasi Sekolah".
5. Jika target bernilai "-", tulis jujur "Target tidak tercantum pada file sumber".
6. Batasi jumlah item agar padat & akurat: faktaUtama maksimal 5 poin, interpretasiUmum maksimal 4 poin, indikatorPrioritas 5-6 item, akarMasalah 4-5 item, rekomendasiProgram 4-5 item.`;

  const prompt = `Identitas Sekolah:
- Nama: ${school.namaSekolah} | NPSN: ${school.npsn || '-'} | Jenjang: ${school.jenjang || '-'} (${school.statusSekolah || '-'})
- Lokasi: ${school.kabupatenKota || '-'}, ${school.provinsi || '-'} | Tahun Pelajaran: ${school.tahunPelajaran || '-'}

Statistik Ringkas Seluruh Data (${summaryStats.totalIndikator} indikator asli):
- Numerik valid: ${summaryStats.jumlahNumerik}, rata-rata: ${summaryStats.rataRataNumerik ?? '-'}, min: ${summaryStats.nilaiTerendah ?? '-'}, maks: ${summaryStats.nilaiTertinggi ?? '-'}
- Distribusi Predikat: ${JSON.stringify(summaryStats.distribusiPredikat)}
- Distribusi Label Warna: ${JSON.stringify(summaryStats.distribusiWarna)}

Sampel Prioritas (${selectedRows.length} dari ${summaryStats.totalIndikator} indikator, diurutkan dari predikat/nilai paling rendah):
${compactTable}`;

  const responseSchema = {
    type: 'object' as const,
    properties: {
      ringkasanEksekutif: { type: 'string' as const },
      faktaUtama: { type: 'array' as const, items: { type: 'string' as const } },
      interpretasiUmum: { type: 'array' as const, items: { type: 'string' as const } },
      indikatorPrioritas: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            indikatorRefId: { type: 'string' as const },
            kodeIndikator: { type: 'string' as const },
            namaIndikator: { type: 'string' as const },
            peringkatPrioritas: { type: 'integer' as const },
            tingkatUrgensi: { type: 'string' as const, enum: ['Tinggi', 'Sedang', 'Rendah'] },
            faktaCapaian: { type: 'string' as const },
            kesenjangan: { type: 'string' as const },
            interpretasi: { type: 'string' as const },
            rekomendasiAwal: { type: 'string' as const },
          },
          required: [
            'indikatorRefId',
            'kodeIndikator',
            'namaIndikator',
            'peringkatPrioritas',
            'tingkatUrgensi',
            'faktaCapaian',
            'kesenjangan',
            'interpretasi',
            'rekomendasiAwal',
          ],
        },
      },
      akarMasalah: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            indikatorRefId: { type: 'string' as const },
            kodeIndikator: { type: 'string' as const },
            namaIndikator: { type: 'string' as const },
            masalahUtama: { type: 'string' as const },
            faktaBukti: { type: 'string' as const },
            dugaanAkarMasalah: { type: 'string' as const },
            kategoriPenyebab: { type: 'string' as const },
            tingkatKeyakinan: {
              type: 'string' as const,
              enum: ['Berbasis Bukti Langsung', 'Perlu Verifikasi Sekolah'],
            },
          },
          required: [
            'indikatorRefId',
            'kodeIndikator',
            'namaIndikator',
            'masalahUtama',
            'faktaBukti',
            'dugaanAkarMasalah',
            'kategoriPenyebab',
            'tingkatKeyakinan',
          ],
        },
      },
      rekomendasiProgram: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            indikatorRefId: { type: 'string' as const },
            kodeIndikator: { type: 'string' as const },
            namaProgram: { type: 'string' as const },
            kegiatanUtama: { type: 'string' as const },
            subkegiatanSaran: { type: 'string' as const },
            sasaran: { type: 'string' as const },
            indikatorKeberhasilan: { type: 'string' as const },
            targetPeningkatan: { type: 'string' as const },
            alasanPrioritas: { type: 'string' as const },
            basisSumber: { type: 'string' as const },
          },
          required: [
            'indikatorRefId',
            'kodeIndikator',
            'namaProgram',
            'kegiatanUtama',
            'subkegiatanSaran',
            'sasaran',
            'indikatorKeberhasilan',
            'targetPeningkatan',
            'alasanPrioritas',
            'basisSumber',
          ],
        },
      },
      catatanKeterbatasan: { type: 'string' as const },
    },
    required: [
      'ringkasanEksekutif',
      'faktaUtama',
      'interpretasiUmum',
      'indikatorPrioritas',
      'akarMasalah',
      'rekomendasiProgram',
      'catatanKeterbatasan',
    ],
  };

  if (wantsNdjsonStream(req)) {
    const streamOut = initNdjsonStream(res);
    try {
      streamOut.write({
        type: 'status',
        message: `Menyiapkan ringkasan ${summaryStats.totalIndikator} indikator...`,
      });

      const modelStream = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: prompt,
        stream: true,
        store: false,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
      });

      let jsonText = '';
      let announcedDrafting = false;
      for await (const event of modelStream) {
        if (streamOut.isClosed()) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          if (!announcedDrafting) {
            announcedDrafting = true;
            streamOut.write({ type: 'status', message: 'Menyusun fakta, akar masalah & rekomendasi...' });
          }
          jsonText += event.delta.text;
        }
      }

      if (streamOut.isClosed()) return;
      if (!jsonText.trim()) {
        streamOut.write({ type: 'error', error: 'Respons AI kosong. Silakan coba kembali.' });
        return;
      }

      let result: unknown;
      try {
        result = parseModelJson(jsonText);
      } catch (parseErr) {
        console.error('[ASKIA /api/ai/analyze] JSON parse gagal:', parseErr, 'panjang:', jsonText.length);
        streamOut.write({
          type: 'error',
          error: 'Hasil analisis AI tidak dapat dibaca sebagai JSON yang valid. Silakan coba jalankan ulang.',
        });
        return;
      }

      streamOut.write({
        type: 'result',
        data: {
          analysis: result,
          modelUsed: 'gemini-helium',
          summaryStats,
        },
      });
    } catch (err: unknown) {
      console.error('[ASKIA /api/ai/analyze] Gagal streaming:', err);
      const { message } = mapGeminiError(err, 'Terjadi kesalahan saat memproses analisis AI.');
      streamOut.write({ type: 'error', error: message });
    } finally {
      streamOut.finish();
    }
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Respons AI kosong. Silakan coba kembali.' });
      return;
    }

    let result: unknown;
    try {
      result = parseModelJson(jsonText);
    } catch (parseErr) {
      console.error('[ASKIA /api/ai/analyze] JSON parse gagal:', parseErr);
      res.status(502).json({
        error: 'Hasil analisis AI tidak dapat dibaca sebagai JSON yang valid. Silakan coba jalankan ulang.',
      });
      return;
    }

    res.json({
      analysis: result,
      modelUsed: 'gemini-helium',
      summaryStats,
    });
  } catch (err: unknown) {
    console.error('[ASKIA /api/ai/analyze] Gagal:', err);
    const { status, message } = mapGeminiError(err, 'Terjadi kesalahan saat memproses analisis AI.');
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/rkjp-draft', requireFirebaseAuth, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Kunci API Gemini belum dikonfigurasi pada server. Silakan periksa panel Settings > Secrets.',
    });
    return;
  }

  const parsed = RkjpDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format permintaan draf RKJP tidak valid.' });
    return;
  }

  const { school, periodeMulai, periodeSelesai, ringkasanAnalisis, prioritas, akarMasalah, rekomendasi } = parsed.data;
  const rkjpSystem = `Anda membantu kepala sekolah dan tim pengembang menyusun draf dokumen Rencana Kerja Jangka Panjang (RKJP) dalam Bahasa Indonesia baku yang ringkas dan operasional.
Jangan mengarang angka capaian atau fakta yang tidak tersedia pada ringkasan input. Tandai bagian yang perlu dilengkapi sekolah dengan kalimat "[Perlu dilengkapi/diverifikasi oleh sekolah]".`;
  const rkjpPrompt = `Susun draf RKJP periode ${periodeMulai}–${periodeSelesai} untuk:
Sekolah: ${school.namaSekolah} (NPSN: ${school.npsn || '-'}, ${school.jenjang || '-'} ${school.statusSekolah || '-'})
Ringkasan Analisis Rapor: ${ringkasanAnalisis}
Prioritas Pembenahan: ${prioritas.join('; ')}
Akar Masalah: ${akarMasalah.join('; ')}
Rekomendasi Program: ${rekomendasi.join('; ')}`;
  const rkjpSchema = {
    type: 'object' as const,
    properties: {
      visi: { type: 'string' as const },
      misi: { type: 'string' as const },
      analisisKondisi: { type: 'string' as const },
      analisisRapor: { type: 'string' as const },
      permasalahan: { type: 'string' as const },
      akarMasalah: { type: 'string' as const },
      tujuanStrategis: { type: 'string' as const },
      sasaranPengembangan: { type: 'string' as const },
      programPrioritas: { type: 'string' as const },
      indikatorKeberhasilan: { type: 'string' as const },
      targetCapaian: { type: 'string' as const },
      tahapanPelaksanaan: { type: 'string' as const },
      monitoringEvaluasi: { type: 'string' as const },
    },
    required: [
      'visi', 'misi', 'analisisKondisi', 'analisisRapor', 'permasalahan',
      'akarMasalah', 'tujuanStrategis', 'sasaranPengembangan', 'programPrioritas',
      'indikatorKeberhasilan', 'targetCapaian', 'tahapanPelaksanaan', 'monitoringEvaluasi',
    ],
  };

  if (wantsNdjsonStream(req)) {
    const streamOut = initNdjsonStream(res);
    try {
      streamOut.write({ type: 'status', message: 'Menyusun draf RKJP berbasis hasil analisis...' });
      const modelStream = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        stream: true,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: rkjpSystem,
        input: rkjpPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: rkjpSchema,
        },
      });

      let jsonText = '';
      for await (const event of modelStream) {
        if (streamOut.isClosed()) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          jsonText += event.delta.text;
        }
      }

      if (streamOut.isClosed()) return;
      if (!jsonText.trim()) {
        streamOut.write({ type: 'error', error: 'Respons draf RKJP kosong.' });
        return;
      }

      let draft: unknown;
      try {
        draft = parseModelJson(jsonText);
      } catch (parseErr) {
        console.error('[ASKIA /api/ai/rkjp-draft] JSON parse gagal:', parseErr);
        streamOut.write({ type: 'error', error: 'Format draf RKJP dari AI tidak valid. Silakan coba kembali.' });
        return;
      }
      streamOut.write({ type: 'result', data: { draft, modelUsed: 'gemini-helium' } });
    } catch (err: unknown) {
      console.error('[ASKIA /api/ai/rkjp-draft] Gagal streaming:', err);
      const { message } = mapGeminiError(err, 'Gagal membuat draf RKJP.');
      streamOut.write({ type: 'error', error: message });
    } finally {
      streamOut.finish();
    }
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      generation_config: { thinking_level: 'minimal' },
      system_instruction: rkjpSystem,
      input: rkjpPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: rkjpSchema,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Respons draf RKJP kosong.' });
      return;
    }

    let draft: unknown;
    try {
      draft = parseModelJson(jsonText);
    } catch (parseErr) {
      console.error('[ASKIA /api/ai/rkjp-draft] JSON parse gagal:', parseErr);
      res.status(502).json({ error: 'Format draf RKJP dari AI tidak valid. Silakan coba kembali.' });
      return;
    }

    res.json({ draft, modelUsed: 'gemini-helium' });
  } catch (err: unknown) {
    console.error('[ASKIA /api/ai/rkjp-draft] Gagal:', err);
    const { status, message } = mapGeminiError(err, 'Gagal membuat draf RKJP.');
    res.status(status).json({ error: message });
  }
});

// Return JSON 404 for unknown /api routes so they never fall through to SPA index.html
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Express JSON error handler for malformed payloads or unexpected server errors on /api
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api')) {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 413
        ? 'Ukuran data melebihi batas server.'
        : err instanceof SyntaxError
          ? 'Format JSON permintaan tidak valid.'
          : err instanceof Error
            ? err.message
            : 'Terjadi kesalahan internal pada server.';
    res.status(status).json({ error: message });
    return;
  }
  next(err);
});

// Mount Vite middleware in development, static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ASKIA server berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
