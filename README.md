# Fret Master

Aplikasi web statis untuk mempelajari variasi chord gitar: 12 nada dasar, 10 kualitas
chord, dan beberapa posisi fret per chord, dilengkapi diagram fretboard SVG interaktif,
sintesis suara gitar (Web Audio API murni), serta panduan teori & teknik bermain.

Ada juga **analisis lagu**: unggah file audio (mp3/wav), aplikasi menebak nada dasar dan
chord-nya di browser, lalu mengubah progresi itu ke beberapa vibe/genre — J-Pop, J-Rock,
jazz/city pop, lo-fi, neo-soul, atau pop akustik — lengkap dengan diagram dan pemutar.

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
assets/js/analyze.js       Orkestrasi analisis: decode, mono 11 kHz, jalankan worker
assets/js/analysis-core.js Inti analisis bebas DOM: FFT → chroma → chord + nada dasar
assets/js/analysis-worker.js  Web Worker yang menjalankan analysis-core.js
assets/js/mic.js           Rekaman mikrofon singkat (MediaRecorder)
assets/js/reharm.js        Preset vibe/genre untuk reharmonisasi progresi
assets/js/song.js          UI analisis lagu: unggah file, chart aransemen, pemutar
scripts/validate.mjs       Validator teori musik untuk seluruh voicing
```

## Validasi data chord

```bash
npm run validate
```

Skrip memeriksa 120 chord (12 nada × 10 kualitas): setiap voicing minimal 3 posisi fret
berbeda, semua nada termasuk nada dasar yang benar, nomor jari valid, dan jangkauan fret
masuk akal. Total ±435 voicing diuji.

## Analisis lagu (di browser)

1. Buka bagian **Analisis lagu & ubah vibe**, pilih atau seret file audio (maks 10 menit).
2. Audio didekode, diubah ke mono 11 kHz, lalu dianalisis per frame (FFT 2048 + chroma).
   Setiap frame dicocokkan ke 84 template chord (12 nada × 7 kualitas) dan dihaluskan.
3. Pilih vibe. Progresi ditransformasi berdasarkan derajat harmoni, mis.
   `I–vi–IV–V` menjadi `Cmaj7 – Am7 – Fmaj7 – G7` di jazz, atau `Cadd9 – Am7 – Fadd9 – G7`
   di J-Pop. Bar bisa dipecah menjadi turnaround ii–V atau tritone substitution.

Semua segmen chord dipakai — tidak ada pemotongan diam-diam. Bila chart panjang
(mis. progresi 4 bar yang diulang puluhan kali), pola yang berulang utuh ditampilkan
satu putaran dengan keterangan `×N`, dan pemutar tetap memainkan seluruh lagu.

Analisis bersifat heuristik: rekaman dengan distorsi, drum besar, atau vokal dominan bisa
salah terbaca, jadi selalu bandingkan dengan chord chart asli.

### Worker, progres, dan pembatalan

FFT + pencocokan chord dijalankan di **Web Worker** (`analysis-worker.js`), sehingga file
panjang tidak membekukan halaman — terutama di ponsel. Progres tampil per tahap
(membaca → mendekode → menyeragamkan → menganalisis spektrum → mencocokkan chord) dan
tombol **Batalkan** menghentikan worker seketika. Bila browser tidak mendukung Worker,
analisis otomatis jatuh ke jalur inline di halaman.

### Rekam dari mikrofon

Selain file, progresi bisa direkam langsung: tombol **Rekam dari mikrofon** memakai
`MediaRecorder` (maks 2 menit), lalu hasil rekaman masuk ke pipeline yang sama
(decode → mono 11 kHz → worker). Audio mikrofon tidak diunggah dan tidak disimpan;
rekaman dibuang setelah dianalisis. Izin mikrofon hanya diminta saat tombol ditekan.
Untuk hasil terbaik, mainkan akustik/clean 15–30 detik dengan sedikit noise ruangan.
Aplikasi tetap berjalan penuh tanpa mikrofon — tombolnya disembunyikan bila tidak didukung.

## Deploy ke GitHub Pages

1. Push repositori ke GitHub.
2. Settings → Pages → Source: **Deploy from a branch** → branch `main`, folder `/ (root)`.
3. Situs tersedia di `https://<user>.github.io/<repo>/`.

Semua path bersifat relatif, jadi aplikasi juga bisa dibuka dari subfolder.
File `.nojekyll` disertakan agar aset tidak diproses Jekyll.
