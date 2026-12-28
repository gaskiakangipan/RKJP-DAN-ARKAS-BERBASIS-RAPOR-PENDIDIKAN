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
    .max(250),
});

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
  const compactIndicators = indicators.slice(0, 120).map((ind) => ({
    id: ind.id,
    kode: ind.kodeIndikator,
    indikator: ind.namaIndikator,
    subindikator: ind.namaSubindikator,
    nilaiAsli: ind.nilaiCapaianRaw,
    nilaiNumerik: ind.nilaiCapaian ?? null,
    target: ind.targetCapaian ?? null,
    predikat: ind.predikat,
    warna: ind.labelWarna,
    tahun: ind.tahunData,
  }));

  const systemInstruction = `Anda adalah analis perencanaan mutu pendidikan Indonesia untuk sistem ASKIA.
Tugas Anda: menganalisis data Rapor Pendidikan asli sekolah dan menyusun hasil terstruktur dalam Bahasa Indonesia formal.

ATURAN KETAT (WAJIB DIPATUHI):
1. DILARANG mengarang angka, nilai capaian, kode indikator, kode rekening, atau fakta sekolah yang tidak ada pada data input.
2. Pisahkan secara tegas antara:
   - FAKTA: kutipan persis dari data indikator input (id, kode, nama, nilaiAsli, target, predikat).
   - INTERPRETASI: penjelasan logis mengenai arti kesenjangan atau pola data.
   - REKOMENDASI: saran program peningkatan mutu yang realistis dan dapat ditindaklanjuti sekolah.
3. Setiap item pada indikatorPrioritas, akarMasalah, dan rekomendasiProgram WAJIB merujuk ke indikatorRefId dan kodeIndikator asli dari data input.
4. Untuk dugaan akar masalah yang tidak tercantum langsung sebagai bukti angka, beri tingkatKeyakinan "Perlu Verifikasi Sekolah".
5. Jika target belum tersedia pada data input, tuliskan secara jujur "Target tidak tercantum pada file sumber" dan jangan membuat angka target fiktif.`;

  const prompt = `Identitas Sekolah:
- Nama: ${school.namaSekolah}
- NPSN: ${school.npsn || '-'}
- Jenjang: ${school.jenjang || '-'} (${school.statusSekolah || '-'})
- Lokasi: ${school.kabupatenKota || '-'}, ${school.provinsi || '-'}
- Tahun Pelajaran: ${school.tahunPelajaran || '-'}

Data Rapor Pendidikan Asli (${compactIndicators.length} baris):
${JSON.stringify(compactIndicators, null, 2)}

Hasilkan analisis lengkap berbasis bukti yang memisahkan Fakta, Interpretasi, dan Rekomendasi.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            ringkasanEksekutif: { type: 'string' },
            faktaUtama: { type: 'array', items: { type: 'string' } },
            interpretasiUmum: { type: 'array', items: { type: 'string' } },
            indikatorPrioritas: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  indikatorRefId: { type: 'string' },
                  kodeIndikator: { type: 'string' },
                  namaIndikator: { type: 'string' },
                  peringkatPrioritas: { type: 'integer' },
                  tingkatUrgensi: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
                  faktaCapaian: { type: 'string' },
                  kesenjangan: { type: 'string' },
                  interpretasi: { type: 'string' },
                  rekomendasiAwal: { type: 'string' },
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
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  indikatorRefId: { type: 'string' },
                  kodeIndikator: { type: 'string' },
                  namaIndikator: { type: 'string' },
                  masalahUtama: { type: 'string' },
                  faktaBukti: { type: 'string' },
                  dugaanAkarMasalah: { type: 'string' },
                  kategoriPenyebab: { type: 'string' },
                  tingkatKeyakinan: {
                    type: 'string',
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
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  indikatorRefId: { type: 'string' },
                  kodeIndikator: { type: 'string' },
                  namaProgram: { type: 'string' },
                  kegiatanUtama: { type: 'string' },
                  subkegiatanSaran: { type: 'string' },
                  sasaran: { type: 'string' },
                  indikatorKeberhasilan: { type: 'string' },
                  targetPeningkatan: { type: 'string' },
                  alasanPrioritas: { type: 'string' },
                  basisSumber: { type: 'string' },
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
            catatanKeterbatasan: { type: 'string' },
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
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Respons AI kosong. Silakan coba kembali.' });
      return;
    }

    const result = JSON.parse(jsonText);
    res.json({
      analysis: result,
      modelUsed: 'gemini-helium',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses analisis AI.';
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('403') || message.includes('API_KEY_INVALID')
        ? 403
        : 500;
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

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `Anda membantu kepala sekolah dan tim pengembang menyusun draf dokumen Rencana Kerja Jangka Panjang (RKJP) dalam Bahasa Indonesia baku.
Jangan mengarang angka capaian atau fakta yang tidak tersedia pada ringkasan input. Tandai bagian yang perlu dilengkapi sekolah dengan kalimat "[Perlu dilengkapi/diverifikasi oleh sekolah]".`,
      input: `Susun draf RKJP periode ${periodeMulai}–${periodeSelesai} untuk:
Sekolah: ${school.namaSekolah} (NPSN: ${school.npsn || '-'}, ${school.jenjang || '-'} ${school.statusSekolah || '-'})
Ringkasan Analisis Rapor: ${ringkasanAnalisis}
Prioritas Pembenahan: ${prioritas.join('; ')}
Akar Masalah: ${akarMasalah.join('; ')}
Rekomendasi Program: ${rekomendasi.join('; ')}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            visi: { type: 'string' },
            misi: { type: 'string' },
            analisisKondisi: { type: 'string' },
            analisisRapor: { type: 'string' },
            permasalahan: { type: 'string' },
            akarMasalah: { type: 'string' },
            tujuanStrategis: { type: 'string' },
            sasaranPengembangan: { type: 'string' },
            programPrioritas: { type: 'string' },
            indikatorKeberhasilan: { type: 'string' },
            targetCapaian: { type: 'string' },
            tahapanPelaksanaan: { type: 'string' },
            monitoringEvaluasi: { type: 'string' },
          },
          required: [
            'visi', 'misi', 'analisisKondisi', 'analisisRapor', 'permasalahan',
            'akarMasalah', 'tujuanStrategis', 'sasaranPengembangan', 'programPrioritas',
            'indikatorKeberhasilan', 'targetCapaian', 'tahapanPelaksanaan', 'monitoringEvaluasi',
          ],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Respons draf RKJP kosong.' });
      return;
    }
    res.json({ draft: JSON.parse(jsonText), modelUsed: 'gemini-helium' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membuat draf RKJP.';
    res.status(500).json({ error: message });
  }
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
