/**
 * Fret Master — Web Worker analisis audio.
 *
 * Menerima sampel mono (di-transfer, tanpa salinan) dari analyze.js, menjalankan
 * FFT/chroma di luar main thread, lalu mengirim progres berkala agar UI tetap
 * responsif dan analisis bisa dibatalkan dengan terminate().
 */

import { analyzeSamples } from './analysis-core.js';

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'analyze') return;

  try {
    const result = analyzeSamples(data.samples, data.sampleRate, (progress, text) => {
      self.postMessage({ type: 'progress', progress, text });
    });
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error?.message || 'Analisis gagal.' });
  }
});
