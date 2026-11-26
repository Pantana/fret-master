/**
 * Fret Master — reharmonisasi: ubah progresi hasil analisis ke beberapa vibe/genre.
 *
 * Setiap vibe bekerja pada derajat harmoni (jarak dari nada dasar), bukan pada
 * chord literal, sehingga substitusi tetap benar setelah transpose.
 */

import { NOTE_NAMES, chordSymbol, getQuality, mod12 } from './music.js';

const MAJOR_ROMAN = { 0: 'I', 2: 'ii', 4: 'iii', 5: 'IV', 7: 'V', 9: 'vi', 11: 'vii°' };
const MINOR_ROMAN = { 0: 'i', 2: 'ii°', 3: 'III', 5: 'iv', 7: 'v', 8: 'VI', 10: 'VII' };
const CHROMATIC_ROMAN = { 1: 'bII', 3: 'bIII', 6: 'bV', 8: 'bVI', 10: 'bVII', 11: 'vii°' };

const romanFor = (interval, mode) => {
  const table = mode === 'minor' ? MINOR_ROMAN : MAJOR_ROMAN;
  return table[interval] || CHROMATIC_ROMAN[interval] || '?';
};

const isMinorQuality = (id) => id === 'min' || id === 'm7' || id === 'dim';

/**
 * Definisi vibe. `map` menerima (interval, qualityId, ctx) dan mengembalikan
 * satu atau beberapa chord pengganti: { interval, qualityId }.
 */
export const VIBES = [
  {
    id: 'pop',
    label: 'Pop akustik',
    tag: 'Apa adanya',
    bpm: 104,
    pattern: 'down',
    blurb: 'Chord asli dipertahankan; cocok untuk mengecek hasil analisis sebelum diubah.',
    map: (interval, qualityId) => [{ interval, qualityId }],
  },
  {
    id: 'jpop',
    label: 'J-Pop modern',
    tag: 'Royal road · add9',
    bpm: 126,
    pattern: 'eighth',
    blurb:
      'Warna khas J-pop: add9 dan maj7 di tonika/subdominan, m7 untuk chord minor, plus ii–V sebelum kembali ke I.',
    map: (interval, qualityId, ctx) => {
      if (qualityId === 'dim') return [{ interval, qualityId: 'm7' }];
      if (isMinorQuality(qualityId)) {
        if (interval === 9 || interval === 2) return [{ interval, qualityId: 'm7' }];
        return [{ interval, qualityId }];
      }
      if (interval === 0 || interval === 5) return [{ interval, qualityId: 'add9' }];
      if (interval === 7) return [{ interval, qualityId: '7' }];
      if (interval === 4) return [{ interval, qualityId: ctx.turnaround ? 'm7' : 'maj' }];
      return [{ interval, qualityId }];
    },
  },
  {
    id: 'jrock',
    label: 'J-Rock / anime OP',
    tag: 'Drive 8 beat',
    bpm: 152,
    pattern: 'eighth',
    blurb:
      'Tempo cepat dengan strum 8 beat, V7 yang menekan, dan vi menjadi m7 — pola IV–V–iii–vi yang sering dipakai lagu anime.',
    map: (interval, qualityId) => {
      if (qualityId === 'dim') return [{ interval, qualityId: 'min' }];
      if (interval === 7) return [{ interval, qualityId: '7' }];
      if (isMinorQuality(qualityId)) return [{ interval, qualityId: 'min' }];
      if (interval === 0 || interval === 4 || interval === 5) return [{ interval, qualityId: 'add9' }];
      return [{ interval, qualityId: 'maj' }];
    },
  },
  {
    id: 'jazz',
    label: 'Jazz / city pop',
    tag: '7th · ii–V',
    bpm: 96,
    pattern: 'comp',
    blurb:
      'Semua chord dijadikan seventh, V7 diganti tritone substitution (bII7) di akhir frasa, dan setiap bar bisa dipecah menjadi ii–V.',
    map: (interval, qualityId, ctx) => {
      if (interval === 7) {
        const out = [{ interval, qualityId: '7' }];
        if (ctx.turnaround) out.push({ interval: 1, qualityId: '7' });
        return out;
      }
      if (isMinorQuality(qualityId)) return [{ interval, qualityId: 'm7' }];
      if (interval === 0 || interval === 5 || interval === 9) return [{ interval, qualityId: 'maj7' }];
      return [{ interval, qualityId: '7' }];
    },
  },
  {
    id: 'lofi',
    label: 'Lo-fi chill',
    tag: 'Lambat · maj7',
    bpm: 78,
    pattern: 'arpeggio',
    blurb:
      'Tempo lambat, maj7/m7 empuk, dan petikan arpeggio. Cocok untuk latihan jari yang santai.',
    map: (interval, qualityId) => {
      if (qualityId === 'dim') return [{ interval, qualityId: 'm7' }];
      if (isMinorQuality(qualityId)) return [{ interval, qualityId: 'm7' }];
      if (interval === 0 || interval === 5 || interval === 9) return [{ interval, qualityId: 'maj7' }];
      if (interval === 7) return [{ interval, qualityId: '7' }];
      return [{ interval, qualityId }];
    },
  },
  {
    id: 'neosoul',
    label: 'Neo-soul / R&B',
    tag: 'sus2 · m7',
    bpm: 88,
    pattern: 'comp',
    blurb:
      'Kesan neo-soul: sus2 dan m7 bertumpuk, progresi terasa mengambang, ii–V dipakai sebagai jembatan.',
    map: (interval, qualityId, ctx) => {
      if (interval === 5 && ctx.turnaround) return [{ interval: 5, qualityId: 'sus2' }];
      if (interval === 2) return [{ interval: 2, qualityId: 'm7' }];
      if (isMinorQuality(qualityId)) return [{ interval, qualityId: 'm7' }];
      if (interval === 0) return [{ interval: 0, qualityId: 'maj7' }];
      if (interval === 7) return [{ interval: 7, qualityId: '7' }];
      return [{ interval, qualityId }];
    },
  },
];

export const getVibe = (id) => VIBES.find((v) => v.id === id) || VIBES[0];

export const PATTERN_LABEL = {
  down: 'strum turun tiap 2 beat',
  eighth: 'strum turun–naik 8 beat',
  comp: 'comping (aksen beat 2 & 4)',
  arpeggio: 'arpeggio 4 nada',
};

const barSignature = (bar) => bar.chords.map((chord) => `${chord.rootPc}:${chord.qualityId}`).join('>');

/**
 * Deteksi pola bar yang berulang utuh (mis. progresi 4 bar diulang 24×).
 * Dipakai agar chart lagu panjang tetap ringkas tanpa memotong chord.
 * @returns {{period: number, repeats: number} | null}
 */
export function findBarLoop(bars, maxPeriod = 16, minRepeats = 3) {
  const total = bars.length;
  if (total < maxPeriod / 2 || total < 12) return null;
  for (let period = 2; period <= Math.min(maxPeriod, Math.floor(total / minRepeats)); period += 1) {
    if (total % period !== 0) continue;
    const base = bars.slice(0, period).map(barSignature);
    let repeats = 1;
    for (let start = period; start < total; start += period) {
      const chunk = bars.slice(start, start + period).map(barSignature);
      if (chunk.length !== period || chunk.some((sig, i) => sig !== base[i])) {
        repeats = 0;
        break;
      }
      repeats += 1;
    }
    if (repeats >= minRepeats && period * repeats === total) return { period, repeats };
  }
  return null;
}

/**
 * Susun chart aransemen dari hasil analisis.
 * @returns {{vibe: object, bars: Array, keyLabel: string, totalBars: number}}
 */
export function buildArrangement(analysis, vibeId) {
  const vibe = getVibe(vibeId);
  const key = analysis.key;
  const barSec = (60 / vibe.bpm) * 4;
  const bars = [];

  analysis.segments.forEach((segment) => {
    const span = Math.max(0.25, segment.end - segment.start);
    const count = Math.min(4, Math.max(1, Math.round(span / barSec)));
    const interval = mod12(segment.rootPc - key.pc);
    for (let i = 0; i < count; i += 1) {
      const turnaround = i === count - 1 && (bars.length + 1) % 4 === 0;
      const mapped = vibe.map(interval, segment.qualityId, { index: i, count, turnaround });
      bars.push({
        source: segment,
        chords: mapped.map((spec) => {
          const rootPc = mod12(key.pc + spec.interval);
          const quality = getQuality(spec.qualityId);
          return {
            rootPc,
            qualityId: quality.id,
            symbol: chordSymbol(rootPc, quality.id),
            roman: romanFor(spec.interval, key.mode),
            note: `${NOTE_NAMES[rootPc]} ${quality.nameId}`,
          };
        }),
      });
    }
  });

  return {
    vibe,
    bars,
    totalBars: bars.length,
    keyLabel: `${NOTE_NAMES[key.pc]} ${key.mode === 'minor' ? 'minor' : 'mayor'}`,
    barSec,
  };
}
