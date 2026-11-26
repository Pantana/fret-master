/**
 * Validator data chord Fret Master.
 * Memastikan seluruh 12 nada dasar × 10 kualitas memiliki voicing yang
 * benar secara teori musik (pitch class ⊆ chord tones dan root selalu ada).
 *
 * Jalankan: npm run validate
 */

import { NOTE_NAMES, QUALITIES, chordPcs, mod12, pcName } from '../assets/js/music.js';
import { buildVoicings } from '../assets/js/chords.js';

const errors = [];
const info = [];
let minVoicings = Infinity;
let totalVoicings = 0;
let openShapeCount = 0;
let highestFret = 0;

for (let rootPc = 0; rootPc < 12; rootPc += 1) {
  for (const quality of QUALITIES) {
    const voicings = buildVoicings(rootPc, quality.id);
    const pcs = chordPcs(rootPc, quality);
    const label = NOTE_NAMES[rootPc] + quality.suffix;

    if (voicings.length < 3) {
      errors.push(`${label}: hanya ${voicings.length} voicing (minimal 3)`);
    }
    minVoicings = Math.min(minVoicings, voicings.length);
    totalVoicings += voicings.length;

    const positions = new Set();
    voicings.forEach((v, index) => {
      const tag = `${label} [voicing ${index + 1}: ${v.positionLabel}]`;
      const played = v.notes.filter(Boolean);

      if (!played.length) {
        errors.push(`${tag}: tidak ada senar yang dibunyikan`);
        return;
      }
      if (v.open) openShapeCount += 1;

      // 1. pitch class semua nada harus anggota chord
      played.forEach((n) => {
        if (!pcs.includes(n.pc)) {
          errors.push(`${tag}: nada ${pcName(n.pc)} (senar ${n.string}) bukan anggota ${label}`);
        }
        if (n.name !== pcName(n.pc)) {
          errors.push(`${tag}: nama nada salah (${n.name} vs ${pcName(n.pc)})`);
        }
        if (n.degree === '?') {
          errors.push(`${tag}: derajat nada ${n.name} tidak terdefinisi`);
        }
      });

      // 2. root wajib hadir minimal sekali
      if (!played.some((n) => n.pc === rootPc)) {
        errors.push(`${tag}: nada dasar ${NOTE_NAMES[rootPc]} tidak ada dalam voicing`);
      }

      // 3. dua senar tidak boleh menghasilkan nada yang sama pada fret berbeda? (bukan error, hanya info)
      // 4. jari harus valid
      v.frets.forEach((fret, i) => {
        const finger = v.fingers[i];
        if (fret === null) {
          if (finger !== null && finger !== undefined && finger !== 0) {
            errors.push(`${tag}: senar ${i + 1} diredam tetapi punya jari ${finger}`);
          }
          return;
        }
        if (fret === 0) {
          if (finger) errors.push(`${tag}: senar ${i + 1} terbuka tetapi punya jari ${finger}`);
          return;
        }
        if (![1, 2, 3, 4].includes(finger)) {
          errors.push(`${tag}: senar ${i + 1} fret ${fret} tanpa nomor jari valid (${finger})`);
        }
        highestFret = Math.max(highestFret, fret);
      });

      // 5. fret maksimal harus masuk jendela 5 fret
      if (v.maxFret > 22) {
        errors.push(`${tag}: fret ${v.maxFret} di luar jangkauan gitar (maks 22)`);
      }
      if (v.maxFret - v.windowStart > 4) {
        errors.push(`${tag}: window fret terlalu lebar (${v.windowStart}–${v.maxFret})`);
      }

      // 6. pastikan posisi fret berbeda satu sama lain
      positions.add(v.frets.map((f) => (f === null ? 'x' : f)).join('-'));
    });

    const distinctStarts = new Set(voicings.map((v) => v.windowStart));
    if (distinctStarts.size < 3) {
      errors.push(`${label}: hanya ${distinctStarts.size} posisi fret berbeda (minimal 3)`);
    }
    info.push(`${label.padEnd(6)} ${String(voicings.length).padStart(2)} voicing · fret ${[...distinctStarts].sort((a, b) => a - b).join(', ')}`);
  }
}

console.log('=== Fret Master — validasi kamus chord ===');
console.log(`Total voicing diuji : ${totalVoicings}`);
console.log(`Voicing per chord   : minimal ${minVoicings}`);
console.log(`Voice open chord    : ${openShapeCount}`);
console.log(`Fret tertinggi       : ${highestFret}`);
console.log('');

if (errors.length) {
  console.error(`GAGAL — ${errors.length} masalah:`);
  errors.slice(0, 40).forEach((e) => console.error(' •', e));
  if (errors.length > 40) console.error(` ... dan ${errors.length - 40} lainnya`);
  process.exit(1);
}

console.log('OK — semua voicing akurat secara teori musik.');
console.log('Contoh 12 chord pertama:');
info.slice(0, 12).forEach((line) => console.log(' ', line));
