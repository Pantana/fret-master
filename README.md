# Fret Master

Aplikasi web statis untuk mempelajari variasi chord gitar: 12 nada dasar, 10 kualitas
chord, dan beberapa posisi fret per chord, dilengkapi diagram fretboard SVG interaktif,
sintesis suara gitar (Web Audio API murni), serta panduan teori & teknik bermain.

## Menjalankan secara lokal

```bash
npm start            # python3 -m http.server 3000 --bind 0.0.0.0
# buka http://localhost:3000
```

Atau server statis apa pun (Live Server, `npx serve`, dll). Aplikasi tidak butuh build
step maupun backend database.

## Struktur

```
index.html                 Markup + layout Tailwind (mobile-first)
assets/css/styles.css      Tema gelap amber/kayu, komponen chip, styling SVG fretboard
assets/js/music.js         Teori musik: nada, senar terbuka, 10 kualitas + interval
assets/js/chords.js        Kamus shape (movable + open) & generator voicing
assets/js/audio.js         Synth gitar Web Audio (additive harmonic + noise pick + reverb)
assets/js/fretboard.js     Renderer diagram SVG dinamis
assets/js/app.js           State UI, selektor nada/kualitas, navigasi posisi, audio
scripts/validate.mjs       Validator teori musik untuk seluruh voicing
```

## Validasi data chord

```bash
npm run validate
```

Skrip memeriksa 120 chord (12 nada × 10 kualitas): setiap voicing minimal 3 posisi fret
berbeda, semua nada termasuk nada dasar yang benar, nomor jari valid, dan jangkauan fret
masuk akal. Total ±435 voicing diuji.

## Deploy ke GitHub Pages

1. Push repositori ke GitHub.
2. Settings → Pages → Source: **Deploy from a branch** → branch `main`, folder `/ (root)`.
3. Situs tersedia di `https://<user>.github.io/<repo>/`.

Semua path bersifat relatif, jadi aplikasi juga bisa dibuka dari subfolder.
File `.nojekyll` disertakan agar aset tidak diproses Jekyll.
