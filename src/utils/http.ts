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
  if (status >= 400) {
    return `Permintaan gagal (kode ${status}). ${NON_JSON_ERROR_MSG}`;
  }
  return NON_JSON_ERROR_MSG;
}

export async function safeReadJson<T>(resp: Response): Promise<T> {
  const rawText = await resp.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!resp.ok) {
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
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Permintaan gagal (kode ${resp.status}).`;
    throw new Error(errMsg);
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
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    // Non-streaming JSON or unexpected HTML/plain-text response
    if (!contentType.includes('application/x-ndjson') || !resp.body) {
      return await safeReadJson<TResult>(resp);
    }

    if (!resp.ok) {
      return await safeReadJson<TResult>(resp);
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
        // Ignore unexpected proxy noise only if we haven't failed, otherwise surface clearly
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
