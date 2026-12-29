/**
 * Safe HTTP helpers for JSON and NDJSON streaming API calls.
 * Prevents raw SyntaxError messages like "Unexpected token 'T', \"The page c\"..."
 * when a reverse proxy returns an HTML or plain-text error page instead of JSON.
 */

export interface NdjsonEvent<T = unknown> {
  type: 'status' | 'ping' | 'result' | 'error';
  message?: string;
  data?: T;
  error?: string;
}

const NON_JSON_ERROR_MSG =
  'Server atau proxy mengembalikan respons bukan JSON (kemungkinan koneksi terputus atau waktu proses terlalu lama). Silakan coba kembali.';

export function isEndpointNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /the page could not be found|endpoint .*tidak ditemukan|kode 404|\(404\)/i.test(msg);
}

export function formatNonJsonResponse(rawText: string, status: number): string {
  const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (status === 504 || status === 408 || /timeout|timed out/i.test(snippet)) {
    return 'Waktu pemrosesan permintaan di server habis. Silakan coba jalankan kembali.';
  }
  if (status === 502 || status === 503 || /the page c/i.test(snippet)) {
    return 'Koneksi ke layanan server sementara terputus saat memproses permintaan. Silakan coba kembali.';
  }
  if (status === 413) {
    return 'Ukuran data yang dikirim terlalu besar untuk diproses server.';
  }
  if (status === 404) {
    return 'Endpoint API tidak ditemukan (404). Pastikan server backend aplikasi sedang aktif dan coba muat ulang halaman.';
  }
  if (status >= 400) {
    return `Permintaan gagal (kode ${status}). ${NON_JSON_ERROR_MSG}`;
  }
  return NON_JSON_ERROR_MSG;
}

export function extractJsonErrorMessage(parsed: unknown): string | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.message === 'string' && nested.message.trim()) return nested.message.trim();
  }
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
  if (typeof obj.detail === 'string' && obj.detail.trim()) return obj.detail.trim();
  if (Array.isArray(obj.errors) && obj.errors.length > 0) {
    const first = obj.errors[0];
    if (first && typeof first === 'object' && typeof (first as { message?: unknown }).message === 'string') {
      return (first as { message: string }).message.trim();
    }
  }
  return null;
}

export async function safeReadJson<T>(resp: Response, url = ''): Promise<T> {
  const rawText = await resp.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!resp.ok) {
      if (resp.status === 404) {
        return Promise.reject(
          new Error(
            `Endpoint ${url || 'API'} tidak ditemukan (kode 404). Pastikan server backend aktif lalu muat ulang halaman.`,
          ),
        );
      }
      throw new Error(`Permintaan gagal dengan kode ${resp.status} (respons kosong).`);
    }
    throw new Error('Server mengembalikan respons kosong.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(formatNonJsonResponse(trimmed, resp.status));
  }

  if (!resp.ok) {
    const extracted = extractJsonErrorMessage(parsed);
    if (extracted) {
      throw new Error(extracted);
    }
    const preview = trimmed.slice(0, 140);
    if (resp.status === 404) {
      throw new Error(
        `Endpoint ${url || 'API'} tidak ditemukan (kode 404). Respons server: ${preview}`,
      );
    }
    throw new Error(`Permintaan gagal (kode ${resp.status}). Respons server: ${preview}`);
  }

  return parsed as T;
}

export interface StreamFetchOptions extends RequestInit {
  timeoutMs?: number;
  onStatus?: (message: string) => void;
}

export async function streamNdjsonFetch<TResult>(
  url: string,
  options: StreamFetchOptions = {},
): Promise<TResult> {
  const { timeoutMs = 150000, onStatus, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Accept')) {
    mergedHeaders.set('Accept', 'application/x-ndjson, application/json');
  }

  try {
    const resp = await fetch(url, {
      ...rest,
      credentials: rest.credentials ?? 'same-origin',
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    // Non-streaming JSON or unexpected HTML/plain-text response
    if (!contentType.includes('application/x-ndjson') || !resp.body || !resp.ok) {
      return await safeReadJson<TResult>(resp, url);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: TResult | undefined;
    let hasResult = false;

    const processLine = (line: string) => {
      const clean = line.trim();
      if (!clean) return;
      let event: NdjsonEvent<TResult>;
      try {
        event = JSON.parse(clean) as NdjsonEvent<TResult>;
      } catch {
        throw new Error(formatNonJsonResponse(clean, resp.status));
      }
      if (event.type === 'status' && event.message) {
        onStatus?.(event.message);
      } else if (event.type === 'error') {
        throw new Error(event.error || 'Terjadi kesalahan saat memproses permintaan AI.');
      } else if (event.type === 'result') {
        finalResult = event.data;
        hasResult = true;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }

    if (buffer.trim()) {
      processLine(buffer);
    }

    if (!hasResult || finalResult === undefined) {
      throw new Error('Aliran respons AI berakhir sebelum hasil selesai diterima. Silakan coba kembali.');
    }

    return finalResult;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Waktu tunggu permintaan AI habis. Silakan coba kembali.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export interface ApiHealthCheckResult {
  ok: boolean;
  status: number;
  geminiConfigured: boolean;
  origin: string;
  detail: string;
}

export async function probeApiHealth(): Promise<ApiHealthCheckResult> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  try {
    const resp = await fetch('/api/health', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const raw = (await resp.text()).trim();
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        geminiConfigured: false,
        origin,
        detail: raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || `HTTP ${resp.status}`,
      };
    }
    try {
      const data = JSON.parse(raw) as { ok?: boolean; geminiConfigured?: boolean };
      return {
        ok: Boolean(data.ok),
        status: resp.status,
        geminiConfigured: Boolean(data.geminiConfigured),
        origin,
        detail: data.ok
          ? data.geminiConfigured
            ? 'Backend aktif & kunci AI terkonfigurasi.'
            : 'Backend aktif, tetapi GEMINI_API_KEY belum terpasang.'
          : 'Backend merespons tetapi status belum siap.',
      };
    } catch {
      return {
        ok: false,
        status: resp.status,
        geminiConfigured: false,
        origin,
        detail: 'Respons /api/health bukan JSON (server backend kemungkinan tidak aktif pada alamat ini).',
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      geminiConfigured: false,
      origin,
      detail: err instanceof Error ? err.message : 'Gagal menghubungi /api/health.',
    };
  }
}
