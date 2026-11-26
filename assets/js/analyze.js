/**
 * Fret Master — analisis chord dari file audio, seluruhnya di browser.
 *
 * Alur: decode → mono 11 kHz → FFT per frame → chroma 12 nada →
 * pencocokan template chord → pemulusan → segmen waktu + perkiraan nada dasar.
 *
 * Ini estimator heuristik, bukan transkripsi sempurna: rekaman padat
 * (distorsi, drum besar, vokal kuat) menurunkan akurasi.
 */

import { NOTE_NAMES, mod12 } from './music.js';

const TARGET_SR = 11025;
const FRAME = 2048;
const HOP = 1024;
const MIN_FREQ = 65;
const MAX_FREQ = 4200;

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/** Template chord yang dicocokkan ke chroma. Bobot = kepentingan nada. */
const TEMPLATES = [
  { id: 'maj', w: { 0: 1, 4: 1, 7: 0.9 } },
  { id: 'min', w: { 0: 1, 3: 1, 7: 0.9 } },
  { id: '7', w: { 0: 1, 4: 0.95, 7: 0.85, 10: 0.7 } },
  { id: 'maj7', w: { 0: 1, 4: 0.95, 7: 0.8, 11: 0.65 } },
  { id: 'm7', w: { 0: 1, 3: 0.95, 7: 0.8, 10: 0.65 } },
  { id: 'sus4', w: { 0: 1, 5: 0.95, 7: 0.85 } },
  { id: 'dim', w: { 0: 1, 3: 0.9, 6: 0.85 } },
];

const QUALITY_ORDER = TEMPLATES.map((t) => t.id);

function createFFT(n) {
  const levels = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < levels; b += 1) r |= ((i >> b) & 1) << (levels - 1 - b);
    rev[i] = r;
  }
  const cos = new Float32Array(n / 2);
  const sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const re = new Float32Array(n);
  const im = new Float32Array(n);

  return (input) => {
    for (let i = 0; i < n; i += 1) {
      re[i] = input[rev[i]];
      im[i] = 0;
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let base = 0; base < n; base += size) {
        for (let j = 0; j < half; j += 1) {
          const k = j * step;
          const a = base + j;
          const b = a + half;
          const tre = re[b] * cos[k] + im[b] * sin[k];
          const tim = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - tre;
          im[b] = im[a] - tim;
          re[a] += tre;
          im[a] += tim;
        }
      }
    }
    return { re, im };
  };
}

async function toMono(buffer) {
  const frames = Math.max(1, Math.ceil(buffer.duration * TARGET_SR));
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return buffer.getChannelData(0);
  const ctx = new Offline(1, frames, TARGET_SR);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start(0);
  const rendered = await ctx.startRendering();
  return rendered.getChannelData(0);
}

/** Chroma per frame + energi (untuk deteksi senyap). */
async function extractFrames(samples, onProgress) {
  const fft = createFFT(FRAME);
  const window = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i += 1) {
    window[i] = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1));
  }
  const input = new Float32Array(FRAME);
  const binPc = new Int8Array(FRAME / 2);
  const binWeight = new Float32Array(FRAME / 2);
  for (let k = 1; k < FRAME / 2; k += 1) {
    const freq = (k * TARGET_SR) / FRAME;
    if (freq < MIN_FREQ || freq > MAX_FREQ) {
      binPc[k] = -1;
      continue;
    }
    const midi = 69 + 12 * Math.log2(freq / 440);
    binPc[k] = mod12(Math.round(midi));
    // Bobot meredam bass dan harmonik atas berlebih.
    binWeight[k] = 1 / Math.sqrt(1 + freq / 900);
  }

  const total = Math.max(1, Math.floor((samples.length - FRAME) / HOP) + 1);
  const chroma = new Float32Array(total * 12);
  const energy = new Float32Array(total);

  for (let f = 0; f < total; f += 1) {
    const offset = f * HOP;
    for (let i = 0; i < FRAME; i += 1) input[i] = samples[offset + i] * window[i];
    const { re, im } = fft(input);
    let sum = 0;
    for (let k = 1; k < FRAME / 2; k += 1) {
      const pc = binPc[k];
      if (pc < 0) continue;
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * binWeight[k];
      chroma[f * 12 + pc] += mag;
      sum += mag;
    }
    energy[f] = sum;
    let max = 0;
    for (let pc = 0; pc < 12; pc += 1) {
      if (chroma[f * 12 + pc] > max) max = chroma[f * 12 + pc];
    }
    if (max > 0) {
      for (let pc = 0; pc < 12; pc += 1) chroma[f * 12 + pc] /= max;
    }

    if (f % 200 === 0) {
      onProgress(0.2 + 0.6 * (f / total), `Menganalisis spektrum… ${Math.round((f / total) * 100)}%`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  return { chroma, energy, total, frameRate: TARGET_SR / HOP };
}

function templateScore(chroma, frame, root, template) {
  let dot = 0;
  let norm = 0;
  for (const [interval, weight] of Object.entries(template.w)) {
    const value = chroma[frame * 12 + mod12(root + Number(interval))];
    dot += value * weight;
    norm += weight * weight;
  }
  // Penalti bila nada di luar chord sangat kuat (mis. triad lain menempel).
  let outside = 0;
  for (let pc = 0; pc < 12; pc += 1) {
    if (template.w[mod12(pc - root)] === undefined) outside += chroma[frame * 12 + pc];
  }
  const outsidePenalty = Math.min(0.45, outside * 0.05);
  return dot / Math.sqrt(norm) - outsidePenalty;
}

function labelFrames(chroma, energy, total) {
  const labels = new Int16Array(total).fill(-1);
  const scores = new Float32Array(total);
  const peak = Math.max(...energy) || 1;

  for (let f = 0; f < total; f += 1) {
    if (energy[f] < peak * 0.06) continue;
    let best = -Infinity;
    let bestIndex = -1;
    for (let root = 0; root < 12; root += 1) {
      if (chroma[f * 12 + root] < 0.35) continue;
      TEMPLATES.forEach((template, ti) => {
        const score = templateScore(chroma, f, root, template);
        if (score > best) {
          best = score;
          bestIndex = root * TEMPLATES.length + ti;
        }
      });
    }
    labels[f] = bestIndex;
    scores[f] = best;
  }

  // Pemulusan: mayoritas label dalam jendela ±5 frame (~±0.45 dtk).
  const smoothed = new Int16Array(total);
  const radius = 5;
  for (let f = 0; f < total; f += 1) {
    const tally = new Map();
    for (let d = -radius; d <= radius; d += 1) {
      const idx = f + d;
      if (idx < 0 || idx >= total) continue;
      const label = labels[idx];
      if (label < 0) continue;
      tally.set(label, (tally.get(label) || 0) + 1);
    }
    let bestLabel = -1;
    let bestCount = 0;
    tally.forEach((count, label) => {
      if (count > bestCount) {
        bestCount = count;
        bestLabel = label;
      }
    });
    smoothed[f] = bestLabel;
  }
  return { labels: smoothed, scores };
}

function detectKey(chroma, energy, total) {
  const aggregate = new Float32Array(12);
  const peak = Math.max(...energy) || 1;
  for (let f = 0; f < total; f += 1) {
    const w = Math.min(1, energy[f] / (peak * 0.4));
    for (let pc = 0; pc < 12; pc += 1) aggregate[pc] += chroma[f * 12 + pc] * w;
  }

  const correlate = (profile, root) => {
    const values = [];
    const refs = [];
    for (let i = 0; i < 12; i += 1) {
      values.push(aggregate[mod12(root + i)]);
      refs.push(profile[i]);
    }
    const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const mv = mean(values);
    const mr = mean(refs);
    let num = 0;
    let dv = 0;
    let dr = 0;
    for (let i = 0; i < 12; i += 1) {
      const a = values[i] - mv;
      const b = refs[i] - mr;
      num += a * b;
      dv += a * a;
      dr += b * b;
    }
    return dv && dr ? num / Math.sqrt(dv * dr) : 0;
  };

  let best = { pc: 0, mode: 'major', score: -Infinity };
  for (let pc = 0; pc < 12; pc += 1) {
    const major = correlate(MAJOR_PROFILE, pc);
    const minor = correlate(MINOR_PROFILE, pc);
    if (major > best.score) best = { pc, mode: 'major', score: major };
    if (minor > best.score) best = { pc, mode: 'minor', score: minor };
  }
  return best;
}

function toSegments(labels, scores, frameRate) {
  const segments = [];
  let current = null;
  for (let f = 0; f < labels.length; f += 1) {
    const label = labels[f];
    if (label < 0) continue;
    const rootPc = Math.floor(label / TEMPLATES.length);
    const qualityId = QUALITY_ORDER[label % TEMPLATES.length];
    const time = f / frameRate;
    if (current && current.rootPc === rootPc && current.qualityId === qualityId) {
      current.end = time;
      current.scores.push(scores[f]);
      continue;
    }
    if (current) segments.push(current);
    current = { rootPc, qualityId, start: time, end: time, scores: [scores[f]] };
  }
  if (current) segments.push(current);

  // Buang segmen terlalu pendek (noise) dengan menggabungkan ke tetangganya.
  const merged = [];
  segments.forEach((seg) => {
    const last = merged[merged.length - 1];
    if (last && seg.end - seg.start < 0.45) {
      last.end = seg.end;
      return;
    }
    if (last && last.rootPc === seg.rootPc && last.qualityId === seg.qualityId) {
      last.end = seg.end;
      return;
    }
    merged.push(seg);
  });

  return merged.map((seg) => ({
    rootPc: seg.rootPc,
    qualityId: seg.qualityId,
    start: seg.start,
    end: seg.end,
    label: NOTE_NAMES[seg.rootPc],
    confidence: seg.scores.reduce((a, b) => a + b, 0) / Math.max(1, seg.scores.length),
  }));
}

/**
 * @param {File} file
 * @param {(progress: number, text: string) => void} onProgress
 */
export async function analyzeAudioFile(file, onProgress = () => {}) {
  onProgress(0.02, 'Membaca file…');
  const bytes = await file.arrayBuffer();
  const Decode = window.AudioContext || window.webkitAudioContext;
  if (!Decode) throw new Error('Browser ini tidak mendukung Web Audio API.');

  const decoder = new Decode();
  let buffer;
  try {
    buffer = await decoder.decodeAudioData(bytes.slice(0));
  } catch {
    decoder.close?.();
    throw new Error('File audio tidak bisa dibaca. Coba format mp3 atau wav.');
  }
  decoder.close?.();

  if (buffer.duration > 600) throw new Error('Audio lebih dari 10 menit — potong dulu agar analisis tetap cepat.');

  onProgress(0.15, 'Menyeragamkan audio…');
  const samples = await toMono(buffer);
  const { chroma, energy, total, frameRate } = await extractFrames(samples, onProgress);

  onProgress(0.85, 'Mencocokkan chord…');
  await new Promise((r) => setTimeout(r, 0));
  const { labels, scores } = labelFrames(chroma, energy, total);
  const key = detectKey(chroma, energy, total);
  const segments = toSegments(labels, scores, frameRate).filter((seg) => seg.end - seg.start >= 0.3);

  if (!segments.length) throw new Error('Tidak ada chord yang bisa dikenali. Coba rekaman yang lebih jelas.');

  onProgress(1, 'Selesai.');
  return {
    name: file.name,
    duration: buffer.duration,
    key,
    segments: segments.slice(0, 64),
    analyzedAt: new Date().toISOString(),
  };
}
