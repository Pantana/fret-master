/**
 * Fret Master — UI analisis lagu: unggah audio, lihat chord, pilih vibe.
 */

import { audio } from './app.js';
import { analyzeAudioBlob, analyzeAudioFile } from './analyze.js';
import { MIC_MAX_SECONDS, isMicSupported, micErrorMessage, startMicRecording } from './mic.js';
import { PATTERN_LABEL, VIBES, buildArrangement, findBarLoop, getVibe } from './reharm.js';
import { buildVoicings } from './chords.js';
import { renderFretboard } from './fretboard.js';
import { NOTE_NAMES, chordSymbol } from './music.js';

const $ = (id) => document.getElementById(id);

const els = {
  drop: $('song-drop'),
  file: $('song-file'),
  status: $('song-status'),
  progress: $('song-progress'),
  statusText: $('song-status-text'),
  result: $('song-result'),
  key: $('song-key'),
  keySub: $('song-key-sub'),
  duration: $('song-duration'),
  segmentCount: $('song-segment-count'),
  timeline: $('song-timeline'),
  vibes: $('song-vibes'),
  blurb: $('song-blurb'),
  meta: $('song-meta'),
  chart: $('song-chart'),
  chartNote: $('song-chart-note'),
  diagrams: $('song-diagrams'),
  play: $('song-play'),
  stop: $('song-stop'),
  now: $('song-now'),
  cancel: $('song-cancel'),
  record: $('song-record'),
  recordLabel: $('song-record-label'),
  recordHint: $('song-record-hint'),
};

const state = {
  analysis: null,
  vibeId: 'jpop',
  arrangement: null,
  playing: false,
  timer: null,
  barIndex: 0,
  loopPeriod: 0,
  controller: null,
  recorder: null,
  recording: false,
};

const voicingCache = new Map();
const formatTime = (sec) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** Voicing termudah untuk chord apa pun: open bila ada, lalu posisi rendah. */
function voicingFor(rootPc, qualityId) {
  const key = `${rootPc}:${qualityId}`;
  if (voicingCache.has(key)) return voicingCache.get(key);
  const list = buildVoicings(rootPc, qualityId);
  const chosen = list.find((v) => v.open) || list.find((v) => v.minFret <= 5) || list[0];
  voicingCache.set(key, chosen);
  return chosen;
}

/* ---------------------------------------------------------------- *
 * Analisis file
 * ---------------------------------------------------------------- */
function renderProgress(progress, text = '') {
  const pct = Math.max(2, Math.min(100, Math.round(progress * 100)));
  els.progress.style.width = `${pct}%`;
  if (text) els.statusText.textContent = text;
}

function updateCancelButton() {
  const visible = Boolean(state.controller) || state.recording;
  els.cancel.classList.toggle('hidden', !visible);
  els.cancel.textContent = state.recording ? 'Batalkan rekaman' : 'Batalkan';
}

function setBusy(busy, text = '') {
  els.status.classList.toggle('hidden', !busy && !text);
  els.statusText.textContent = text;
  if (busy) renderProgress(0.02, '');
  els.file.disabled = busy;
  els.record.disabled = busy;
  els.drop.classList.toggle('is-busy', busy);
  updateCancelButton();
}

const isAudioFile = (file) =>
  /^audio\//.test(file.type) || /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(file.name);

/** Analisis dijalankan di Web Worker, jadi UI tetap bisa dipakai dan dibatalkan. */
async function runAnalysis(name, analyze) {
  stopPlayback();
  const controller = new AbortController();
  state.controller = controller;
  setBusy(true, `Menganalisis ${name}…`);
  els.result.classList.add('hidden');

  try {
    const analysis = await analyze({ onProgress: renderProgress, signal: controller.signal });
    state.analysis = analysis;
    const origin = analysis.origin === 'mic' ? 'mikrofon' : 'file';
    setBusy(
      false,
      `${analysis.name} · ${analysis.segments.length} segmen chord · ${formatTime(analysis.duration)} · sumber ${origin}`,
    );
    els.status.classList.remove('hidden');
    renderAnalysis();
    renderVibes();
    renderArrangement();
    els.result.classList.remove('hidden');
    els.result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    const cancelled = error?.name === 'AbortError';
    setBusy(false, cancelled ? 'Analisis dibatalkan.' : error?.message || 'Gagal menganalisis audio ini.');
    els.status.classList.remove('hidden');
  } finally {
    if (state.controller === controller) state.controller = null;
    updateCancelButton();
  }
}

function cancelAnalysis() {
  state.controller?.abort();
}

function handleFile(file) {
  if (!file) return;
  if (state.recording) {
    setBusy(false, 'Sedang merekam — hentikan rekaman dulu sebelum memilih file.');
    els.status.classList.remove('hidden');
    return;
  }
  if (!isAudioFile(file)) {
    setBusy(false, 'File ini bukan audio. Pilih mp3, wav, m4a, atau ogg.');
    els.status.classList.remove('hidden');
    return;
  }
  runAnalysis(file.name, (options) => analyzeAudioFile(file, options));
}

/* ---------------------------------------------------------------- *
 * Rekaman mikrofon — pipeline analisis yang sama
 * ---------------------------------------------------------------- */
function setRecordingUI(active) {
  state.recording = active;
  els.record.setAttribute('aria-pressed', String(active));
  els.recordLabel.textContent = active ? 'Stop & analisis' : 'Rekam dari mikrofon';
  els.status.classList.toggle('is-recording', active);
  els.file.disabled = active || Boolean(state.controller);
  els.drop.classList.toggle('is-busy', active || Boolean(state.controller));
  updateCancelButton();
}

function updateRecording(seconds) {
  const elapsed = Math.min(seconds, MIC_MAX_SECONDS);
  const tail =
    seconds >= MIC_MAX_SECONDS
      ? ' · batas tercapai, menganalisis…'
      : ' · ketuk “Stop & analisis” bila sudah cukup';
  renderProgress(elapsed / MIC_MAX_SECONDS, `Merekam… ${formatTime(elapsed)} / ${formatTime(MIC_MAX_SECONDS)}${tail}`);
}

async function toggleRecording() {
  if (state.recording) {
    state.recorder?.stop();
    return;
  }
  if (state.controller) cancelAnalysis();
  stopPlayback();
  els.result.classList.add('hidden');
  setBusy(true, 'Menyiapkan mikrofon…');
  els.status.classList.remove('hidden');

  let recorder;
  try {
    recorder = await startMicRecording({ maxSeconds: MIC_MAX_SECONDS, onTick: updateRecording });
  } catch (error) {
    setBusy(false, micErrorMessage(error));
    els.status.classList.remove('hidden');
    return;
  }

  state.recorder = recorder;
  setBusy(false);
  els.status.classList.remove('hidden');
  setRecordingUI(true);
  updateRecording(0);

  let blob = null;
  try {
    blob = await recorder.done;
  } finally {
    state.recorder = null;
    setRecordingUI(false);
  }

  if (!blob || !blob.size) {
    setBusy(false, 'Rekaman kosong atau dibatalkan.');
    els.status.classList.remove('hidden');
    return;
  }
  runAnalysis('Rekaman mikrofon', (options) => analyzeAudioBlob(blob, options));
}

function renderAnalysis() {
  const { key, duration, segments } = state.analysis;
  els.key.textContent = `${NOTE_NAMES[key.pc]}${key.mode === 'minor' ? 'm' : ''}`;
  els.keySub.textContent = `perkiraan ${key.mode === 'minor' ? 'minor' : 'mayor'} · keyakinan ${Math.round(
    Math.max(0, key.score) * 100,
  )}%`;
  els.duration.textContent = formatTime(duration);
  els.segmentCount.textContent = String(segments.length);

  els.timeline.innerHTML = '';
  segments.forEach((segment) => {
    const chip = document.createElement('span');
    chip.className = `song-chip${segment.confidence < 0.55 ? ' is-weak' : ''}`;
    chip.innerHTML = `<b>${chordSymbol(segment.rootPc, segment.qualityId)}</b><i>${formatTime(segment.start)}</i>`;
    els.timeline.appendChild(chip);
  });
}

/* ---------------------------------------------------------------- *
 * Vibe & aransemen
 * ---------------------------------------------------------------- */
function renderVibes() {
  els.vibes.innerHTML = '';
  VIBES.forEach((vibe) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-vibe';
    btn.dataset.vibe = vibe.id;
    btn.setAttribute('aria-pressed', String(vibe.id === state.vibeId));
    btn.innerHTML = `<span class="chip-main">${vibe.label}</span><span class="chip-sub">${vibe.tag}</span>`;
    btn.addEventListener('click', () => {
      if (state.vibeId === vibe.id) return;
      state.vibeId = vibe.id;
      stopPlayback();
      renderVibes();
      renderArrangement();
    });
    els.vibes.appendChild(btn);
  });
}

function renderArrangement() {
  if (!state.analysis) return;
  const arrangement = buildArrangement(state.analysis, state.vibeId);
  state.arrangement = arrangement;
  state.barIndex = 0;
  stopPlayback();

  const { vibe, bars } = arrangement;
  // Progresi yang berulang utuh ditampilkan satu putaran, bukan dipotong:
  // pemutar tetap memainkan semua bar, bagan hanya lebih ringkas.
  const loop = findBarLoop(bars);
  const viewBars = loop ? bars.slice(0, loop.period) : bars;
  state.loopPeriod = loop ? loop.period : 0;

  els.blurb.textContent = vibe.blurb;
  els.meta.textContent = `${bars.length} bar · ${vibe.bpm} BPM · ${PATTERN_LABEL[vibe.pattern]}`;
  renderChartNote(loop, bars.length);

  els.chart.innerHTML = '';
  viewBars.forEach((bar, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'song-bar';
    btn.dataset.bar = String(index);
    btn.setAttribute('aria-label', `Bar ${index + 1}: ${bar.chords.map((c) => c.symbol).join(' lalu ')}`);
    btn.innerHTML = bar.chords
      .map((chord) => `<span class="song-bar-chord"><b>${chord.symbol}</b><i>${chord.roman}</i></span>`)
      .join('');
    btn.addEventListener('click', () => {
      stopPlayback();
      playBar(index);
      highlightBar(index);
    });
    els.chart.appendChild(btn);
  });

  renderDiagrams(bars);
}

function renderChartNote(loop, totalBars) {
  let text = '';
  if (loop) {
    text = `Progresi ${loop.period} bar terdeteksi berulang ${loop.repeats}× (total ${totalBars} bar). Bagan menampilkan satu putaran; pemutar tetap memainkan seluruh lagu.`;
  } else if (totalBars > 32) {
    text = `Semua ${totalBars} bar ditampilkan — gulir bagan untuk melihat sisanya.`;
  }
  els.chartNote.textContent = text;
  els.chartNote.classList.toggle('hidden', !text);
}

function renderDiagrams(bars) {
  const seen = new Map();
  bars.forEach((bar) => {
    bar.chords.forEach((chord) => {
      const id = `${chord.rootPc}:${chord.qualityId}`;
      if (!seen.has(id)) seen.set(id, chord);
    });
  });
  const chords = [...seen.values()].slice(0, 12);

  els.diagrams.innerHTML = '';
  chords.forEach((chord) => {
    const card = document.createElement('div');
    card.className = 'song-diagram';

    const title = document.createElement('p');
    title.className = 'song-diagram-title';
    title.textContent = chord.symbol;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'song-diagram-svg');
    renderFretboard(svg, voicingFor(chord.rootPc, chord.qualityId), { showNotes: false });

    const sub = document.createElement('p');
    sub.className = 'song-diagram-sub';
    const voicing = voicingFor(chord.rootPc, chord.qualityId);
    sub.textContent = voicing.open ? 'Open' : `Fret ${voicing.minFret}`;

    card.append(title, svg, sub);
    els.diagrams.appendChild(card);
  });
}

/* ---------------------------------------------------------------- *
 * Pemutar
 * ---------------------------------------------------------------- */
function midisFor(chord, direction) {
  const voicing = voicingFor(chord.rootPc, chord.qualityId);
  return direction === 'up' ? voicing.midiUp : voicing.midiDown;
}

function playBar(index) {
  const arrangement = state.arrangement;
  const bar = arrangement && arrangement.bars[index];
  if (!bar) return;
  audio.resume();

  const slot = arrangement.barSec / bar.chords.length;
  const start = 0.06;
  bar.chords.forEach((chord, ci) => {
    const base = start + ci * slot;
    switch (arrangement.vibe.pattern) {
      case 'arpeggio':
        audio.arpeggio(midisFor(chord, 'down'), Math.max(0.08, slot / 8), base);
        break;
      case 'eighth':
        for (let step = 0; step < 4; step += 1) {
          const up = step % 2 === 1;
          audio.strum(midisFor(chord, up ? 'up' : 'down'), up ? 'up' : 'down', 0.028, base + (step * slot) / 4);
        }
        break;
      case 'comp':
        audio.strum(midisFor(chord, 'down'), 'down', 0.03, base);
        audio.strum(midisFor(chord, 'up'), 'up', 0.03, base + slot * 0.5);
        break;
      default:
        audio.strum(midisFor(chord, 'down'), 'down', 0.03, base);
        if (slot > 1.4) audio.strum(midisFor(chord, 'down'), 'down', 0.03, base + slot * 0.56);
    }
  });
}

function highlightBar(playIndex) {
  const chartIndex = state.loopPeriod ? playIndex % state.loopPeriod : playIndex;
  els.chart.querySelectorAll('[data-bar]').forEach((node) => {
    node.classList.toggle('is-active', Number(node.dataset.bar) === chartIndex);
  });
  const bar = state.arrangement && state.arrangement.bars[playIndex];
  els.now.textContent = bar ? `Bar ${playIndex + 1}: ${bar.chords.map((c) => c.symbol).join(' / ')}` : '';
}

function tick() {
  if (!state.playing || !state.arrangement) return;
  const total = state.arrangement.bars.length;
  const index = state.barIndex % total;
  playBar(index);
  highlightBar(index);
  state.barIndex += 1;
  state.timer = window.setTimeout(tick, state.arrangement.barSec * 1000);
}

function startPlayback() {
  if (!state.arrangement) return;
  stopPlayback();
  state.playing = true;
  state.barIndex = 0;
  els.play.setAttribute('aria-pressed', 'true');
  tick();
}

function stopPlayback() {
  state.playing = false;
  els.play.setAttribute('aria-pressed', 'false');
  if (state.timer) window.clearTimeout(state.timer);
  state.timer = null;
  els.chart.querySelectorAll('.is-active').forEach((node) => node.classList.remove('is-active'));
}

/* ---------------------------------------------------------------- *
 * Event
 * ---------------------------------------------------------------- */
function wireEvents() {
  els.file.addEventListener('change', (event) => {
    const [file] = event.target.files || [];
    handleFile(file);
  });

  ['dragenter', 'dragover'].forEach((type) => {
    els.drop.addEventListener(type, (event) => {
      event.preventDefault();
      els.drop.classList.add('is-over');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    els.drop.addEventListener(type, (event) => {
      event.preventDefault();
      els.drop.classList.remove('is-over');
    });
  });
  els.drop.addEventListener('drop', (event) => {
    const [file] = event.dataTransfer?.files || [];
    handleFile(file);
  });

  els.play.addEventListener('click', startPlayback);
  els.stop.addEventListener('click', stopPlayback);
  els.record.addEventListener('click', toggleRecording);
  els.cancel.addEventListener('click', () => {
    if (state.recording) state.recorder?.cancel();
    else cancelAnalysis();
  });
}

function init() {
  if (!els.drop) return;
  if (!isMicSupported()) {
    els.record.hidden = true;
    els.recordHint.hidden = true;
  }
  wireEvents();
  renderVibes();
  els.play.setAttribute('aria-pressed', 'false');
  updateCancelButton();
}

init();

window.fretMasterSong = {
  get analysis() {
    return state.analysis;
  },
  get arrangement() {
    return state.arrangement;
  },
  handleFile,
  cancelAnalysis,
  toggleRecording,
  getVibe,
};
