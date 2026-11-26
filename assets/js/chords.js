/**
 * Fret Master — kamus chord & generator voicing.
 *
 * Ide inti: alih-alih menulis ratusan diagram manual (rawan salah), setiap
 * kualitas chord punya "cetakan" (shape) yang bisa digeser sepanjang leher.
 * Semua shape di bawah diverifikasi matematis terhadap pitch class chord-nya
 * oleh scripts/validate.mjs, sehingga 12 nada dasar × 10 kualitas selalu akurat.
 *
 * Konvensi array 6 elemen = senar 6 (E rendah) … senar 1 (E tinggi).
 * `frets` pada shape = offset fret relatif terhadap fret nada dasar.
 */

import {
  OPEN_PC,
  STRING_NUMBERS,
  TUNING_LABELS,
  chordPcs,
  degreeMap,
  fretToMidi,
  getQuality,
  mod12,
  pcName,
} from './music.js';

const MAX_FRET = 22;
const FRET_WINDOW = 5;

/* ------------------------------------------------------------------ *
 * Cetakan chord yang bisa digeser (movable shapes)
 * ------------------------------------------------------------------ */
const SHAPES = {
  maj: [
    {
      base: 6,
      frets: [0, 2, 2, 1, 0, 0],
      fingers: [1, 3, 4, 2, 1, 1],
      label: 'E-shape barre',
      tip: 'Jari 1 menjadi barre penuh di semua senar; jari 3–4–2 membentuk segitiga dua fret di depannya. Tempelkan barre tepat di belakang fret wire, bukan di tengah ruang fret.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 2, 2, 0],
      fingers: [null, 1, 3, 3, 3, 1],
      label: 'A-shape barre',
      tip: 'Jari 1 barre melintang, jari 3 menutup tiga senar sekaligus (mini-barre). Miringkan sedikit ujung jari 3 agar senar 1 tetap berbunyi.',
    },
  ],
  min: [
    {
      base: 6,
      frets: [0, 2, 2, 0, 0, 0],
      fingers: [1, 3, 4, 1, 1, 1],
      label: 'Em-shape barre',
      tip: 'Barre jari 1 menutup semua senar; jari 3 dan 4 menekan senar 5 dan 4 dua fret di depan. Bentuk paling hemat tenaga untuk chord minor.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 2, 1, 0],
      fingers: [null, 1, 3, 4, 2, 1],
      label: 'Am-shape barre',
      tip: 'Sama seperti Am terbuka yang digeser: jari 1 barre, jari 3–4 di senar 4–3, jari 2 di senar 2. Jaga agar senar 1 ikut tertekan barre.',
    },
  ],
  '7': [
    {
      base: 6,
      frets: [0, 2, 0, 1, 0, 0],
      fingers: [1, 3, 1, 2, 1, 1],
      label: 'E7-shape barre',
      tip: 'Barre jari 1, jari 3 di senar 5, jari 2 di senar 3. Nada b7 berada di senar 4 dan ikut tertekan barre.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 0, 2, 0],
      fingers: [null, 1, 3, 1, 4, 1],
      label: 'A7-shape barre',
      tip: 'Barre jari 1, jari 3 di senar 4, jari 4 di senar 2. Pastikan senar 3 (di bawah barre) tetap berbunyi sebagai nada b7.',
    },
  ],
  maj7: [
    {
      base: 6,
      frets: [0, 2, 1, 1, 0, 0],
      fingers: [1, 3, 2, 2, 1, 1],
      label: 'Emaj7-shape barre',
      tip: 'Barre jari 1; jari 2 merangkum senar 4–3 satu fret di depan barre, jari 3 di senar 5 dua fret di depan.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 1, 2, 0],
      fingers: [null, 1, 3, 2, 4, 1],
      label: 'Amaj7-shape barre',
      tip: 'Barre jari 1, jari 3 di senar 4, jari 2 di senar 3, jari 4 di senar 2. Bentuk ini menghasilkan warna maj7 yang lembut.',
    },
  ],
  m7: [
    {
      base: 6,
      frets: [0, 2, 0, 0, 0, 0],
      fingers: [1, 3, 1, 1, 1, 1],
      label: 'Em7-shape barre',
      tip: 'Hanya perlu barre jari 1 dan satu jari tambahan di senar 5. Voicing paling ringkas dan paling sering dipakai untuk m7.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 0, 1, 0],
      fingers: [null, 1, 3, 1, 2, 1],
      label: 'Am7-shape barre',
      tip: 'Barre jari 1, jari 3 di senar 4, jari 2 di senar 2. Nada b7 ada di senar 3 dan ikut tertekan barre.',
    },
  ],
  sus2: [
    {
      base: 6,
      frets: [0, 2, 4, 4, 0, 0],
      fingers: [1, 2, 4, 4, 1, 1],
      label: 'Esus2-shape barre',
      tip: 'Barre jari 1, jari 2 di senar 5, jari 4 menutup senar 4–3 empat fret di depan. Regangkan jari 4, bukan memutar pergelangan.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 2, 0, 0],
      fingers: [null, 1, 3, 4, 1, 1],
      label: 'Asus2-shape barre',
      tip: 'Barre jari 1 dengan jari 3–4 di senar 4–3. Suaranya terbuka karena tidak ada nada ke-3 (mayor/minor).',
    },
  ],
  sus4: [
    {
      base: 6,
      frets: [0, 2, 2, 2, 0, 0],
      fingers: [1, 2, 3, 4, 1, 1],
      label: 'Esus4-shape barre',
      tip: 'Barre jari 1 lalu jari 2–3–4 berjejer di senar 5–4–3. Jaga setiap ujung jari tepat di belakang fret wire.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 2, 3, 0],
      fingers: [null, 1, 2, 3, 4, 1],
      label: 'Asus4-shape barre',
      tip: 'Barre jari 1, jari 2–3 di senar 4–3, jari 4 di senar 2 tiga fret di depan nada dasar.',
    },
  ],
  dim: [
    {
      base: 6,
      frets: [0, 1, 2, 0, null, null],
      fingers: [1, 2, 3, 1, null, null],
      label: 'Edim-shape (4 senar)',
      tip: 'Hanya empat senar dibunyikan. Jari 1 menekan senar 6 dan 3 pada fret yang sama; jari 2 dan 3 naik satu fret. Senar 2–1 diredam.',
    },
    {
      base: 5,
      frets: [null, 0, 1, 2, 1, null],
      fingers: [null, 1, 2, 4, 3, null],
      label: 'Adim-shape (4 senar)',
      tip: 'Bentuk sempit dan rapat: jari 1, 2, 4, 3 pada fret berdekatan. Bunyikan senar 5–2 saja, senar 6 dan 1 diredam.',
    },
  ],
  aug: [
    {
      base: 6,
      frets: [0, null, 2, 1, 1, null],
      fingers: [1, null, 3, 2, 2, null],
      label: 'Eaug-shape (4 senar)',
      tip: 'Hanya empat senar dibunyikan: root di senar 6, jari 3 di senar 4, jari 2 menutup senar 3–2. Senar 5 dan 1 diredam rapi — pada chord augmented, senar 5 yang terbuka akan menghasilkan nada yang salah.',
    },
    {
      base: 5,
      frets: [null, 0, 3, 2, 2, null],
      fingers: [null, 1, 4, 2, 3, null],
      label: 'Aaug-shape',
      tip: 'Senar 6 dan 1 diredam. Jari 1 di root senar 5, lalu jari 4–2–3 naik ke senar 4–3–2.',
    },
  ],
  add9: [
    {
      base: 6,
      frets: [0, 2, 2, 1, 0, 2],
      fingers: [1, 3, 3, 2, 1, 4],
      label: 'Eadd9-shape barre',
      tip: 'Barre jari 1, jari 3 menutup senar 5–4, jari 2 di senar 3, dan jari 4 di senar 1 dua fret di depan.',
    },
    {
      base: 5,
      frets: [null, 0, 2, 4, 2, 0],
      fingers: [null, 1, 2, 4, 3, 1],
      label: 'Aadd9-shape barre',
      tip: 'Barre jari 1; jari 2 di senar 4, jari 4 di senar 3 (nada 9), jari 3 di senar 2. Regangkan jari 4 tanpa menekuk pergelangan.',
    },
  ],
};

/* ------------------------------------------------------------------ *
 * Chord terbuka (open chords) untuk nada dasar yang memilikinya.
 * Kunci: `${pitchClass}:${qualityId}`
 * ------------------------------------------------------------------ */
const OPEN_SHAPES = {
  '0:maj': { frets: [null, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null], tip: 'Biarkan senar 3 terbuka (G) dan senar 1 terbuka (E). Ujung jari 1 dan 2 jangan menyentuh senar 1.' },
  '9:maj': { frets: [null, 0, 2, 2, 2, 0], fingers: [null, null, 1, 2, 3, null], tip: 'Tiga jari berjejer rapat di senar 4–3–2. Pakai ujung jari dan lengkungkan tangan agar senar 1 tetap berbunyi.' },
  '7:maj': { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, null, null, null, 3], tip: 'Trik klasik G: senar 5 fret 2 dengan jari 1, senar 6 dan 1 fret 3. Bisa juga memakai jari 2–3–4 untuk versi yang lebih rapat.' },
  '4:maj': { frets: [0, 2, 2, 1, 0, 0], fingers: [null, 2, 3, 1, null, null], tip: 'Hanya tiga jari aktif. Senar 6, 2, dan 1 terbuka — pastikan jari 3 tidak menyentuh senar 2.' },
  '2:maj': { frets: [null, null, 0, 2, 3, 2], fingers: [null, null, null, 1, 3, 2], tip: 'Senar 6 dan 5 diredam. Jari 1 di senar 3, jari 3 di senar 2, jari 2 di senar 1 membentuk segitiga.' },
  '9:min': { frets: [null, 0, 2, 2, 1, 0], fingers: [null, null, 2, 3, 1, null], tip: 'Jari 1 di senar 2 fret 1, jari 2–3 di senar 4–3 fret 2. Senar 1 terbuka harus tetap berbunyi.' },
  '4:min': { frets: [0, 2, 2, 0, 0, 0], fingers: [null, 2, 3, null, null, null], tip: 'Chord termudah: cukup dua jari. Mainkan semua senar dan dengarkan nada B serta E yang terbuka.' },
  '2:min': { frets: [null, null, 0, 2, 3, 1], fingers: [null, null, null, 2, 3, 1], tip: 'Bentuk Dm memakai jari 1–2–3 berdekatan. Tekan dengan ujung jari agar senar 1 (F) tidak mati.' },
  '0:7': { frets: [null, 3, 2, 3, 1, 0], fingers: [null, 3, 2, 4, 1, null], tip: 'Nada b7 ada di senar 3 fret 3 (Bb). Jari 4 jangan sampai menyentuh senar 2.' },
  '9:7': { frets: [null, 0, 2, 0, 2, 0], fingers: [null, null, 2, null, 3, null], tip: 'Senar 3 dan 1 terbuka. Hanya dua jari aktif, jadi chord ini bagus untuk latihan ritme cepat.' },
  '4:7': { frets: [0, 2, 0, 1, 0, 0], fingers: [null, 2, null, 1, null, null], tip: 'Hampir sama dengan E mayor, hanya jari 3 dilepas dari senar 4 sehingga nada D (b7) muncul.' },
  '7:7': { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, null, null, null, 1], tip: 'Nada b7 ada di senar 1 fret 1 (F). Tekan dengan ujung jari 1 agar senar 2 tetap berbunyi.' },
  '2:7': { frets: [null, null, 0, 2, 1, 2], fingers: [null, null, null, 2, 1, 3], tip: 'Jari 2 naik ke senar 3 (nada C) sementara jari 1 tetap di senar 2. Dengarkan perbedaan D mayor dan D7.' },
  '11:7': { frets: [null, 2, 1, 2, 0, 2], fingers: [null, 2, 1, 3, null, 4], tip: 'B7 butuh empat jari. Senar 2 terbuka (B) harus bersih; lengkungkan jari 3 dan 4 agar tidak menyentuhnya.' },
  '0:maj7': { frets: [null, 3, 2, 0, 0, 0], fingers: [null, 3, 2, null, null, null], tip: 'Hampir sama dengan C mayor, tetapi jari 1 di senar 2 dilepas sehingga muncul nada B (7).' },
  '9:maj7': { frets: [null, 0, 2, 1, 2, 0], fingers: [null, null, 3, 1, 4, null], tip: 'Voicing maj7 yang lembut. Jari 4 di senar 2 jangan menyentuh senar 1 yang terbuka.' },
  '4:maj7': { frets: [0, 2, 1, 1, 0, 0], fingers: [null, 3, 1, 2, null, null], tip: 'Hanya tiga jari: 3 di senar 5, 1 di senar 4, 2 di senar 3. Suaranya jauh lebih lembut dari E mayor.' },
  '2:maj7': { frets: [null, null, 0, 2, 2, 2], fingers: [null, null, null, 1, 1, 1], tip: 'Tiga senar teratas ditekan pada fret 2 dengan satu jari (mini-barre).' },
  '7:maj7': { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, null, null, null, 1], tip: 'G mayor 7: jari 1 di senar 1 fret 2, jari 2–3 di senar 5–6. Nada F# memberi warna lembut.' },
  '5:maj7': { frets: [null, null, 3, 2, 1, 0], fingers: [null, null, 3, 2, 1, null], tip: 'Fmaj7 tanpa barre: jari 3–2–1 turun berundak di senar 4–3–2. Bunyikan senar 4–1 saja.' },
  '9:m7': { frets: [null, 0, 2, 0, 1, 0], fingers: [null, null, 2, null, 1, null], tip: 'Dua jari saja, senar 3 dan 1 terbuka. Bandingkan dengan Am untuk merasakan peran nada G (b7).' },
  '4:m7': { frets: [0, 2, 0, 0, 0, 0], fingers: [null, 2, null, null, null, null], tip: 'Cukup satu jari! Sisa senar terbuka. Voicing m7 paling mudah di gitar.' },
  '2:m7': { frets: [null, null, 0, 2, 1, 1], fingers: [null, null, null, 3, 1, 2], tip: 'Jari 3 di senar 3, jari 1 dan 2 di senar 2–1. Tekan miring agar keduanya bersih.' },
  '11:m7': { frets: [null, 2, 0, 2, 0, 2], fingers: [null, 2, null, 3, null, 4], tip: 'Senar 4 dan 2 terbuka. Jari 3 di senar 3 harus tegak agar senar 2 tetap berbunyi.' },
  '9:sus2': { frets: [null, 0, 2, 2, 0, 0], fingers: [null, null, 1, 2, null, null], tip: 'Hanya dua jari. Nada B terbuka memberi rasa melayang karena tidak ada nada C#.' },
  '2:sus2': { frets: [null, null, 0, 2, 3, 0], fingers: [null, null, null, 1, 3, null], tip: 'Senar 1 terbuka (E) adalah nada 2 dari D — itulah yang membuat Dsus2 terasa terbuka.' },
  '0:sus2': { frets: [null, 3, 0, 0, 3, 3], fingers: [null, 3, null, null, 1, 2], tip: 'Senar 4–3 terbuka. Dua jari di fret 3 (senar 2 dan 1) menambah nada D dan G.' },
  '9:sus4': { frets: [null, 0, 2, 2, 3, 0], fingers: [null, null, 1, 2, 3, null], tip: 'Jari 3 di senar 2 fret 3 adalah nada D (4). Coba turunkan ke Asus2 atau majukan ke A mayor.' },
  '2:sus4': { frets: [null, null, 0, 2, 3, 3], fingers: [null, null, null, 1, 3, 4], tip: 'Dua senar teratas di fret 3. Tekan dengan ujung jari agar senar 3 tetap jernih.' },
  '4:sus4': { frets: [0, 2, 2, 2, 0, 0], fingers: [null, 1, 2, 3, null, null], tip: 'Tiga jari berjejer. Nada A (4) memberi rasa menegang sebelum kembali ke E mayor.' },
  '0:sus4': { frets: [null, 3, 3, 0, 1, 1], fingers: [null, 3, 4, null, 1, 2], tip: 'Agak janggal tetapi kaya warna. Bunyikan senar 5–1; senar 6 diredam.' },
  '9:dim': { frets: [null, 0, 1, 2, 1, null], fingers: [null, null, 2, 4, 3, null], tip: 'Empat senar tengah saja. Bentuk rapat, tekan pelan agar semua nada berbunyi.' },
  '2:dim': { frets: [null, null, 0, 1, 3, 1], fingers: [null, null, null, 1, 3, 2], tip: 'Senar 4 terbuka, lalu jari 1, 3, 2. Nada Ab (b5) di senar 3 memberi warna gelap.' },
  '4:dim': { frets: [0, 1, 2, 0, null, null], fingers: [null, 1, 2, null, null, null], tip: 'Edim terbuka: dua jari + senar terbuka. Redam senar 2–1 dengan jari bebas.' },
  '0:aug': { frets: [null, 3, 2, 1, 1, 0], fingers: [null, 3, 2, 1, 1, null], tip: 'Jari 1 menutup senar 3–2. Senar 1 terbuka (E) harus bersih; senar 6 diredam.' },
  '4:aug': { frets: [0, null, 2, 1, 1, null], fingers: [null, null, 3, 2, 2, null], tip: 'Senar 5 dan 1 diredam. Jari 3 di senar 4 fret 2, jari 2 menutup senar 3–2 di fret 1. Chord aug hanya butuh tiga nada berbeda.' },
  '9:aug': { frets: [null, 0, 3, 2, 2, null], fingers: [null, null, 3, 1, 2, null], tip: 'Senar 6 dan 1 diredam. Jari 1 barre mini di senar 3–2, jari 3 di senar 4.' },
  '0:add9': { frets: [null, 3, 2, 0, 3, 3], fingers: [null, 3, 2, null, 1, 2], tip: 'Nada D (9) di senar 2. Jari 1 dan 2 harus berdiri tegak agar senar 3 (G) tetap berbunyi.' },
  '4:add9': { frets: [0, 2, 2, 1, 0, 2], fingers: [null, 2, 3, 1, null, 4], tip: 'Nada F# di senar 1 frem 2 adalah 9. Jari 4 jangan menyentuh senar 2 yang terbuka.' },
  '9:add9': { frets: [null, 0, 2, 4, 2, 0], fingers: [null, null, 2, 4, 3, null], tip: 'Regangkan jari 4 ke fret 4 (nada B). Putar sedikit siku agar jangkauan lebih nyaman.' },
  '7:add9': { frets: [3, 2, 0, 2, 0, 3], fingers: [2, 1, null, 3, null, 4], tip: 'Nada A di senar 3 fret 2 adalah 9. Bunyikan pelan untuk mendengar kilaunya.' },
};

/* ------------------------------------------------------------------ *
 * Generator voicing
 * ------------------------------------------------------------------ */

const fingerBag = (frets, fingers, offset) => {
  const out = fingers.slice();
  return out;
};

function buildBarres(frets, fingers) {
  const groups = new Map();
  frets.forEach((fret, i) => {
    if (fret === null || fret === 0) return;
    const finger = fingers[i];
    if (!finger) return;
    const key = `${finger}:${fret}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });

  const bars = [];
  groups.forEach((indices, key) => {
    const sorted = indices.slice().sort((a, b) => a - b);
    if (sorted.length < 2) return;
    // Barre digambar dari senar terendah ke tertinggi yang ditekan jari yang
    // sama; senar di antaranya boleh ditekan jari lain pada fret lebih tinggi.
    const [finger, fret] = key.split(':');
    bars.push({
      finger: Number(finger),
      fret: Number(fret),
      from: STRING_NUMBERS[sorted[0]],
      to: STRING_NUMBERS[sorted[sorted.length - 1]],
      indices: sorted,
    });
  });
  return bars;
}

function makeVoicing(rootPc, quality, frets, fingers, meta) {
  const pcs = chordPcs(rootPc, quality);
  const degrees = degreeMap(rootPc, quality);

  const notes = frets.map((fret, i) => {
    if (fret === null) return null;
    const midi = fretToMidi(i, fret);
    const pc = mod12(midi);
    return {
      midi,
      pc,
      name: pcName(pc),
      degree: degrees.get(pc) || '?',
      fret,
      string: STRING_NUMBERS[i],
      stringName: TUNING_LABELS[i],
      inChord: pcs.includes(pc),
    };
  });

  const played = frets.filter((f) => f !== null);
  const hasOpen = played.includes(0);
  const positive = played.filter((f) => f > 0);
  const minFret = positive.length ? Math.min(...positive) : 0;
  const showNut = hasOpen || minFret <= 1;
  const windowStart = showNut ? 1 : minFret;
  const maxFret = Math.max(...played);
  // Posisi barre: tampilkan hanya fret yang dipakai + satu baris ruang,
  // supaya diagram tidak penuh baris kosong di posisi fret tinggi.
  const fretCount = showNut
    ? FRET_WINDOW
    : Math.min(FRET_WINDOW, Math.max(3, maxFret - windowStart + 1));
  const bars = buildBarres(frets, fingers);

  const positionLabel = meta.open
    ? 'Posisi terbuka'
    : `Barre · fret ${minFret}`;

  return {
    ...meta,
    rootPc,
    qualityId: quality.id,
    frets,
    fingers,
    notes,
    bars,
    minFret,
    maxFret: Math.max(...played),
    windowStart,
    showNut,
    fretCount,
    positionLabel,
    midiDown: notes.filter(Boolean).sort((a, b) => a.midi - b.midi).map((n) => n.midi),
    midiUp: notes.filter(Boolean).sort((a, b) => b.midi - a.midi).map((n) => n.midi),
  };
}

/** Semua voicing untuk satu root + kualitas, terurut dari posisi terendah. */
export function buildVoicings(rootPc, qualityId) {
  const quality = getQuality(qualityId);
  const voicings = [];
  const seen = new Set();

  const push = (v) => {
    const key = v.frets.map((f) => (f === null ? 'x' : f)).join('-');
    if (seen.has(key)) return;
    seen.add(key);
    voicings.push(v);
  };

  const open = OPEN_SHAPES[`${rootPc}:${qualityId}`];
  if (open) {
    push(
      makeVoicing(rootPc, quality, open.frets.slice(), open.fingers.slice(), {
        open: true,
        shapeLabel: 'Open chord',
        shapeTip: open.tip,
      }),
    );
  }

  const shapes = SHAPES[qualityId] || [];
  shapes.forEach((shape) => {
    const baseIndex = shape.base === 6 ? 0 : 1;
    const rootFretOnBase = mod12(rootPc - OPEN_PC[baseIndex]);
    const home = rootFretOnBase === 0 ? 12 : rootFretOnBase;
    [home, home + 12].forEach((pos) => {
      if (pos > MAX_FRET) return;
      const frets = shape.frets.map((f) => (f === null ? null : f + pos));
      const maxFret = Math.max(...frets.filter((f) => f !== null));
      if (maxFret > MAX_FRET) return;
      push(
        makeVoicing(rootPc, quality, frets, fingerBag(shape.frets, shape.fingers, pos), {
          open: false,
          shapeLabel: shape.label,
          shapeTip: shape.tip,
          baseString: shape.base,
          position: pos,
        }),
      );
    });
  });

  voicings.sort((a, b) => {
    const av = a.open ? -1 : a.minFret;
    const bv = b.open ? -1 : b.minFret;
    if (av !== bv) return av - bv;
    return a.maxFret - b.maxFret;
  });

  return voicings;
}

/** Ringkasan teks: derajat, nada unik, langkah jari, dan tips. */
export function explainVoicing(voicing, quality) {
  const unique = [];
  const seen = new Set();
  voicing.notes.forEach((n) => {
    if (n && !seen.has(n.pc)) {
      seen.add(n.pc);
      unique.push({ name: n.name, degree: n.degree });
    }
  });

  const steps = [];
  voicing.bars.forEach((bar) => {
    steps.push({
      kind: 'barre',
      text: `Jari ${bar.finger} menjadi barre di fret ${bar.fret}, melintang senar ${bar.from} sampai ${bar.to}. Tekan dengan sisi jari dan pastikan setiap senar berbunyi.`,
    });
  });

  voicing.notes.forEach((note, i) => {
    if (!note) return;
    const stringNo = STRING_NUMBERS[i];
    if (note.fret === 0) {
      steps.push({
        kind: 'open',
        text: `Senar ${stringNo} dibiarkan terbuka (O) — berbunyi ${note.name} (${note.degree}).`,
      });
      return;
    }
    const isBarre = voicing.bars.some(
      (bar) => bar.fret === note.fret && bar.finger === voicing.fingers[i] && bar.indices.includes(i),
    );
    steps.push({
      kind: 'press',
      text: isBarre
        ? `Senar ${stringNo} — fret ${note.fret} · ${note.name} (${note.degree}) · bagian dari barre jari ${voicing.fingers[i]}.`
        : `Senar ${stringNo} — fret ${note.fret} dengan jari ${voicing.fingers[i]} · nada ${note.name} (${note.degree}).`,
    });
  });

  const muted = voicing.notes
    .map((note, i) => (note ? null : STRING_NUMBERS[i]))
    .filter((s) => s !== null);
  if (muted.length) {
    steps.push({
      kind: 'mute',
      text: `Senar ${muted.join(', ')} diredam (✕) — sentuhkan ujung/sisi jari bebas ke senar agar tidak ikut berbunyi.`,
    });
  }

  return {
    uniqueNotes: unique,
    steps,
    tips: [voicing.shapeTip].filter(Boolean).concat(quality.tips || []),
  };
}
