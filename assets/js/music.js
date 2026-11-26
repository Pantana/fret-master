/**
 * Fret Master — lapisan teori musik.
 * Semua nada disimpan sebagai pitch class 0–11 (C = 0) dan MIDI note number.
 */

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const ENHARMONIC = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const STRING_NUMBERS = [6, 5, 4, 3, 2, 1];
/** Nada senar terbuka (MIDI), urut senar 6 → 1 (E A D G B E). */
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
/** Pitch class senar terbuka, urut senar 6 → 1. */
export const OPEN_PC = [4, 9, 2, 7, 11, 4];
export const TUNING_LABELS = ['E', 'A', 'D', 'G', 'B', 'E'];

export const DEGREE_LABELS = {
  0: '1', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4',
  6: 'b5', 7: '5', 8: '#5', 9: '6', 10: 'b7', 11: '7',
};

export const mod12 = (n) => ((n % 12) + 12) % 12;
export const pcName = (pc) => NOTE_NAMES[mod12(pc)];
export const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * 10 kualitas chord. `intervals` = jarak semitone dari root (boleh > 12 untuk
 * ekstensi seperti 9), `degrees` = label formula yang dipakai di UI.
 */
export const QUALITIES = [
  {
    id: 'maj',
    suffix: '',
    name: 'Major',
    nameId: 'Mayor',
    intervals: [0, 4, 7],
    degrees: ['1', '3', '5'],
    mood:
      'Terang, stabil, dan menjadi "rumah" bagi banyak lagu. Interval 3 mayor memberi rasa gembira dan tegas — cocok sebagai chord pusat latihan.',
    tips: [
      'Nada paling penting adalah 3 (mayor) di senar 3 atau 2: pastikan benar-benar berbunyi bersih.',
      'Band rekam sering memakai voicing barre di fret 3–8 agar nada dasarnya lebih "tebal" daripada open chord.',
    ],
  },
  {
    id: 'min',
    suffix: 'm',
    name: 'Minor',
    nameId: 'Minor',
    intervals: [0, 3, 7],
    degrees: ['1', 'b3', '5'],
    mood:
      'Sendu dan hangat. Bedanya dengan mayor hanya satu semitone pada nada ke-3 (b3), tetapi mengubah karakter secara drastis.',
    tips: [
      'Bandingkan C dan Cm secara bergantian: satu jari bergeser satu fret. Ini cara tercepat melatih telinga.',
      'Tekan barre dengan sisi jari (bukan ujung), karena b3 sering berada tepat di bawah barre.',
    ],
  },
  {
    id: '7',
    suffix: '7',
    name: 'Dominant 7',
    nameId: 'Dominant 7',
    intervals: [0, 4, 7, 10],
    degrees: ['1', '3', '5', 'b7'],
    mood:
      'Bertegangan dan "bluesy". Kombinasi 3 mayor + b7 menciptakan dorongan kuat untuk berpindah chord — favorit di blues, rock, dan funk.',
    tips: [
      'Nada b7 (interval terpenting chord ini) biasanya ada di senar 4 atau 3; jangan tertutup jari lain.',
      'Coba mainkan 7 → chord tujuan satu kuint turun (G7 → C). Rasa "menjawab"-nya langsung terasa.',
    ],
  },
  {
    id: 'maj7',
    suffix: 'maj7',
    name: 'Major 7',
    nameId: 'Major 7',
    intervals: [0, 4, 7, 11],
    degrees: ['1', '3', '5', '7'],
    mood:
      'Lembut, mengambang, dan jazzy. Nada 7 mayor hanya satu semitone di bawah root sehingga terdengar "mewah" tanpa tegang.',
    tips: [
      'Suara bersih sangat bergantung pada senar 2/3: geser sedikit ke belakang fret wire agar tidak buzz.',
      'Voicing maj7 terbuka di senar 1–4 (mis. Cmaj7 x32000) terdengar lebih lembut daripada versi barre.',
    ],
  },
  {
    id: 'm7',
    suffix: 'm7',
    name: 'Minor 7',
    nameId: 'Minor 7',
    intervals: [0, 3, 7, 10],
    degrees: ['1', 'b3', '5', 'b7'],
    mood:
      'Kalem, santai, sedikit "dingin". Chord standar untuk neo-soul, jazz, dan pop modern.',
    tips: [
      'Bentuk m7 bisa dimainkan dengan barre 1 jari + 1 jari tambahan, jadi hemat tenaga.',
      'Coba sisipkan nada 9 atau 11 untuk warna yang lebih modern setelah bentuk dasar ini nyaman.',
    ],
  },
  {
    id: 'sus2',
    suffix: 'sus2',
    name: 'Suspended 2',
    nameId: 'Suspended 2',
    intervals: [0, 2, 7],
    degrees: ['1', '2', '5'],
    mood:
      'Terbuka dan melayang karena tidak ada nada ke-3 (mayor/minor). Sering dipakai sebagai "jembatan" sebelum chord utama.',
    tips: [
      'Karena tanpa 3, chord ini bisa dipakai di progres mayor maupun minor.',
      'Jaga senar yang terbuka tetap bersih: jari jangan menyentuh senar di sebelahnya.',
    ],
  },
  {
    id: 'sus4',
    suffix: 'sus4',
    name: 'Suspended 4',
    nameId: 'Suspended 4',
    intervals: [0, 5, 7],
    degrees: ['1', '4', '5'],
    mood:
      'Menegang dan terasa "menunggu". Nada 4 ingin turun setengah langkah ke 3 — inilah yang membuat sus4 terasa belum selesai.',
    tips: [
      'Mainkan sus4 lalu turunkan jari 1 fret ke bentuk mayor: gerakan ini sangat sering dipakai di lagu pop/rohani.',
      'Tekan nada 4 dengan ujung jari, bukan bantalan, agar senar tetangga tidak mati.',
    ],
  },
  {
    id: 'dim',
    suffix: 'dim',
    name: 'Diminished',
    nameId: 'Diminished',
    intervals: [0, 3, 6],
    degrees: ['1', 'b3', 'b5'],
    mood:
      'Gelap, misterius, dramatis. Sering muncul sebagai chord penghubung (passing chord) atau di musik klasik/latin.',
    tips: [
      'Bentuk diminished sangat rapat (fret berdekatan) — mainkan pelan dahulu agar tiap nada jelas.',
      'Hanya 3 nada yang dipakai; senar lain wajib diredam rapi dengan telapak/jari bebas.',
    ],
  },
  {
    id: 'aug',
    suffix: 'aug',
    name: 'Augmented',
    nameId: 'Augmented',
    intervals: [0, 4, 8],
    degrees: ['1', '3', '#5'],
    mood:
      'Aneh, melayang, dan penuh tanda tanya. Dua interval 3 mayor bertumpuk membuat chord ini terasa tidak punya "tanah".',
    tips: [
      'Karena simetris, bentuk aug bisa digeser 4 fret dan hasilnya tetap chord aug yang sama.',
      'Sering dipakai sebagai transisi dramatis menuju chord utama; bunyikan singkat saja.',
    ],
  },
  {
    id: 'add9',
    suffix: 'add9',
    name: 'Added 9',
    nameId: 'Added 9',
    intervals: [0, 4, 7, 14],
    degrees: ['1', '3', '5', '9'],
    mood:
      'Bersinar dan modern. Nada 9 (oktaf dari 2) memberi kilau tanpa menghilangkan kejelasan mayor.',
    tips: [
      'Nada 9 ada di senar 1 atau 2 pada bentuk terbuka — biarkan berbunyi jernih, jangan teredam jari 3.',
      'Alternatif: mainkan add9 lalu lepas nada 9 untuk kembali ke mayor biasa sebagai variasi dinamika.',
    ],
  },
];

export const getQuality = (id) => QUALITIES.find((q) => q.id === id) || QUALITIES[0];

export function chordSymbol(rootPc, qualityId) {
  return pcName(rootPc) + getQuality(qualityId).suffix;
}

/** Pitch class yang boleh muncul pada chord. */
export function chordPcs(rootPc, quality) {
  return quality.intervals.map((i) => mod12(rootPc + i));
}

/** Peta pitch class → label derajat (mis. 4 → "3"). */
export function degreeMap(rootPc, quality) {
  const map = new Map();
  quality.intervals.forEach((interval, idx) => {
    map.set(mod12(rootPc + interval), quality.degrees[idx]);
  });
  return map;
}

export function fretToMidi(stringIndex, fret) {
  return OPEN_MIDI[stringIndex] + fret;
}
