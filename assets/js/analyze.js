/**
 * Fret Master — analisis chord dari audio, seluruhnya di browser.
 *
 * Alur: decode → mono 11 kHz (main thread, native) → Web Worker:
 * FFT + chroma + pencocokan template + segmen → hasil kembali ke UI.
 *
 * Pekerjaan berat sengaja dipindah ke worker supaya file panjang tidak
 * membekukan halaman di ponsel; worker juga bisa dihentikan untuk membatalkan.
 */

import { FRAME, HOP, analyzeSamples } from './analysis-core.js';

const TARGET_SR = 11025;
const MAX_SECONDS = 600;

function abortError() {
  const error = new Error('Analisis dibatalkan.');
  error.name = 'AbortError';
  return error;
}

const throwIfAborted = (signal) => {
  if (signal && signal.aborted) throw abortError();
};

async function decodeToAudioBuffer(bytes) {
  const Decode = window.AudioContext || window.webkitAudioContext;
  if (!Decode) throw new Error('Browser ini tidak mendukung Web Audio API.');

  const decoder = new Decode();
  try {
    return await decoder.decodeAudioData(bytes);
  } catch {
    throw new Error('File audio tidak bisa dibaca. Coba format mp3 atau wav.');
  } finally {
    decoder.close?.();
  }
}

/** Campur ke mono lalu render pada 11 kHz (murni operasi native, cepat). */
async function toMonoSamples(buffer) {
  const frames = Math.max(1, Math.ceil(buffer.duration * TARGET_SR));
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return { samples: buffer.getChannelData(0), sampleRate: buffer.sampleRate };

  const ctx = new Offline(1, frames, TARGET_SR);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start(0);
  const rendered = await ctx.startRendering();
  return { samples: rendered.getChannelData(0), sampleRate: TARGET_SR };
}

/**
 * Jalankan analisis di worker. Mengembalikan { key, segments }.
 * Bila Worker tidak bisa dibuat, jatuh ke jalur inline (main thread).
 */
function analyzeInWorker(samples, sampleRate, onProgress, signal) {
  throwIfAborted(signal);

  let worker;
  try {
    worker = new Worker(new URL('./analysis-worker.js', import.meta.url), { type: 'module' });
  } catch {
    onProgress(0.16, 'Menganalisis di halaman ini…');
    return Promise.resolve(analyzeSamples(samples, sampleRate, onProgress));
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      worker.terminate();
    };

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };

    function handleAbort() {
      finish(reject, abortError());
    }

    if (signal) signal.addEventListener('abort', handleAbort, { once: true });

    worker.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'progress') {
        onProgress(data.progress, data.text);
        return;
      }
      if (data.type === 'error') {
        finish(reject, new Error(data.message || 'Analisis gagal.'));
        return;
      }
      if (data.type === 'done') finish(resolve, data.result);
    });

    worker.addEventListener('error', () => {
      finish(reject, new Error('Mesin analisis gagal dimuat. Muat ulang halaman lalu coba lagi.'));
    });

    worker.postMessage({ type: 'analyze', samples, sampleRate }, [samples.buffer]);
  });
}

/**
 * @param {{
 *   name: string,
 *   origin?: 'file' | 'mic',
 *   arrayBuffer: () => Promise<ArrayBuffer>,
 *   onProgress?: (progress: number, text: string) => void,
 *   signal?: AbortSignal,
 * }} options
 */
export async function analyzeAudio({
  name = 'Audio',
  origin = 'file',
  arrayBuffer,
  onProgress = () => {},
  signal,
}) {
  onProgress(0.02, 'Membaca file…');
  throwIfAborted(signal);

  const bytes = await arrayBuffer();
  throwIfAborted(signal);

  onProgress(0.06, 'Mendekode audio…');
  const buffer = await decodeToAudioBuffer(bytes.slice(0));
  throwIfAborted(signal);

  if (buffer.duration > MAX_SECONDS) {
    throw new Error('Audio lebih dari 10 menit — potong dulu agar analisis tetap cepat.');
  }

  onProgress(0.14, 'Menyeragamkan audio…');
  const { samples, sampleRate } = await toMonoSamples(buffer);
  throwIfAborted(signal);

  if (samples.length < FRAME) {
    throw new Error('Audio terlalu pendek — rekam minimal beberapa detik.');
  }

  const result = await analyzeInWorker(samples, sampleRate, onProgress, signal);
  throwIfAborted(signal);

  onProgress(1, 'Selesai.');
  return {
    name,
    origin,
    duration: buffer.duration,
    key: result.key,
    segments: result.segments,
    analyzedAt: new Date().toISOString(),
  };
}

export function analyzeAudioFile(file, options = {}) {
  return analyzeAudio({
    name: file.name,
    origin: 'file',
    arrayBuffer: () => file.arrayBuffer(),
    ...options,
  });
}

export function analyzeAudioBlob(blob, options = {}) {
  return analyzeAudio({
    name: 'Rekaman mikrofon',
    origin: 'mic',
    arrayBuffer: () => blob.arrayBuffer(),
    ...options,
  });
}

export { FRAME, HOP, TARGET_SR };
