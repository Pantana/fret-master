/**
 * Fret Master — logika UI.
 */

import {
  ENHARMONIC,
  NOTE_NAMES,
  OPEN_MIDI,
  QUALITIES,
  STRING_NUMBERS,
  TUNING_LABELS,
  chordSymbol,
  getQuality,
} from './music.js';
import { buildVoicings, explainVoicing } from './chords.js';
import { animatePluck, renderFretboard } from './fretboard.js';
import { GuitarAudio } from './audio.js';

export const audio = new GuitarAudio();
const $ = (id) => document.getElementById(id);

const state = {
  rootPc: 0,
  qualityId: 'maj',
  index: 0,
  showNotes: false,
};

const els = {
  rootNotes: $('root-notes'),
  rootHint: $('root-hint'),
  qualityList: $('quality-list'),
  qualityCount: $('quality-count'),
  chordSymbol: $('chord-symbol'),
  chordSub: $('chord-sub'),
  voicingCount: $('voicing-count'),
  voicingName: $('voicing-name'),
  voicingFret: $('voicing-fret'),
  fretboard: $('fretboard'),
  fretboardWrap: $('fretboard-wrap'),
  voicingDots: $('voicing-dots'),
  prev: $('prev-voicing'),
  next: $('next-voicing'),
  strumDown: $('strum-down'),
  strumUp: $('strum-up'),
  arpeggio: $('arpeggio'),
  toggleNotes: $('toggle-notes'),
  stringPicker: $('string-picker'),
  infoPosition: $('info-position'),
  infoNotes: $('info-notes'),
  infoFormula: $('info-formula'),
  infoMood: $('info-mood'),
  infoSteps: $('info-steps'),
  infoTips: $('info-tips'),
  soundToggle: $('sound-toggle'),
  soundLabel: $('sound-label'),
  audioHint: $('audio-hint'),
};

let voicings = [];

/* ---------------------------------------------------------------- *
 * Pemilih nada dasar & kualitas
 * ---------------------------------------------------------------- */
function renderRootChips() {
  els.rootNotes.innerHTML = '';
  NOTE_NAMES.forEach((name, pc) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-note';
    btn.dataset.pc = String(pc);
    btn.setAttribute('aria-pressed', String(pc === state.rootPc));
    const alt = ENHARMONIC[pc];
    btn.innerHTML = `<span class="chip-main">${name}</span><span class="chip-sub">${alt !== name ? alt : '&nbsp;'}</span>`;
    btn.addEventListener('click', () => {
      if (state.rootPc === pc) return;
      state.rootPc = pc;
      state.index = 0;
      renderRootChips();
      renderChord();
    });
    els.rootNotes.appendChild(btn);
  });
}

function renderQualityChips() {
  els.qualityList.innerHTML = '';
  QUALITIES.forEach((q) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-quality';
    btn.dataset.q = q.id;
    btn.setAttribute('aria-pressed', String(q.id === state.qualityId));
    btn.innerHTML = `<span class="chip-main">${q.name}</span><span class="chip-sub">${chordSymbol(state.rootPc, q.id)}</span>`;
    btn.addEventListener('click', () => {
      if (state.qualityId === q.id) return;
      state.qualityId = q.id;
      state.index = 0;
      renderQualityChips();
      renderChord();
    });
    els.qualityList.appendChild(btn);
  });
}

function syncQualityChips() {
  els.qualityList.querySelectorAll('[data-q]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.q === state.qualityId));
    const q = getQuality(btn.dataset.q);
    btn.querySelector('.chip-sub').textContent = chordSymbol(state.rootPc, q.id);
  });
}

/* ---------------------------------------------------------------- *
 * Panel penjelasan
 * ---------------------------------------------------------------- */
function renderInfo(voicing, quality) {
  const detail = explainVoicing(voicing, quality);

  els.infoPosition.textContent = `${voicing.positionLabel} · ${voicing.shapeLabel}`;
  els.infoFormula.textContent = quality.degrees.map((d, i) => `${d}`).join('  –  ');

  els.infoNotes.innerHTML = '';
  detail.uniqueNotes.forEach((note) => {
    const span = document.createElement('span');
    span.className = 'note-badge';
    span.innerHTML = `<b>${note.name}</b><span>${note.degree}</span>`;
    els.infoNotes.appendChild(span);
  });

  els.infoMood.textContent = quality.mood;

  els.infoSteps.innerHTML = '';
  detail.steps.forEach((step) => {
    const li = document.createElement('li');
    li.className = `step step-${step.kind}`;
    li.textContent = step.text;
    els.infoSteps.appendChild(li);
  });

  els.infoTips.innerHTML = '';
  detail.tips.forEach((tip) => {
    const li = document.createElement('li');
    li.textContent = tip;
    els.infoTips.appendChild(li);
  });
}

/* ---------------------------------------------------------------- *
 * Render utama
 * ---------------------------------------------------------------- */
function renderChord() {
  const quality = getQuality(state.qualityId);
  voicings = buildVoicings(state.rootPc, quality.id);
  if (state.index >= voicings.length) state.index = 0;
  const voicing = voicings[state.index];

  const symbol = chordSymbol(state.rootPc, quality.id);
  els.chordSymbol.textContent = symbol;
  els.chordSub.textContent = `${quality.name} · ${quality.degrees.join(' – ')}`;
  els.rootHint.textContent = `${NOTE_NAMES[state.rootPc]}${ENHARMONIC[state.rootPc] !== NOTE_NAMES[state.rootPc] ? ` / ${ENHARMONIC[state.rootPc]}` : ''}`;
  els.qualityCount.textContent = `${QUALITIES.length} kualitas chord`;

  els.voicingCount.textContent = `Posisi ${state.index + 1} dari ${voicings.length}`;
  els.voicingName.textContent = voicing.open ? 'Open chord' : voicing.shapeLabel;
  els.voicingFret.textContent = voicing.open
    ? `Senar terbuka · fret 0–${voicing.maxFret}`
    : `Fret ${voicing.minFret}–${voicing.maxFret}`;

  renderFretboard(els.fretboard, voicing, { showNotes: state.showNotes });
  renderVoicingNav();
  renderStringPicker(voicing);
  renderInfo(voicing, quality);
  syncQualityChips();

  els.prev.disabled = state.index === 0;
  els.next.disabled = state.index === voicings.length - 1;
}

function renderVoicingNav() {
  els.voicingDots.innerHTML = '';
  voicings.forEach((v, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'voicing-dot';
    btn.setAttribute('aria-pressed', String(i === state.index));
    btn.setAttribute('aria-label', `Posisi ${i + 1}: ${v.positionLabel}`);
    btn.innerHTML = `<span>${v.open ? 'Open' : `${v.minFret}fr`}</span>`;
    btn.addEventListener('click', () => {
      state.index = i;
      renderChord();
    });
    els.voicingDots.appendChild(btn);
  });
}

function renderStringPicker(voicing) {
  els.stringPicker.innerHTML = '';
  voicing.notes.forEach((note, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'string-btn';
    btn.disabled = !note;
    btn.innerHTML = `<span class="string-btn-name">${TUNING_LABELS[i]}</span><span class="string-btn-num">${STRING_NUMBERS[i]}</span>`;
    btn.setAttribute(
      'aria-label',
      note ? `Petik senar ${STRING_NUMBERS[i]} (${note.name})` : `Senar ${STRING_NUMBERS[i]} diredam`,
    );
    if (note) {
      btn.addEventListener('click', () => {
        audio.pluck(note.midi, 0, 0.9);
        animatePluck(els.fretboard, i);
      });
    }
    els.stringPicker.appendChild(btn);
  });
}

/* ---------------------------------------------------------------- *
 * Interaksi audio & navigasi
 * ---------------------------------------------------------------- */
function currentVoicing() {
  return voicings[state.index];
}

function handleFretboardPluck(event) {
  const lane = event.target.closest('[data-index]');
  if (!lane || !els.fretboard.contains(lane)) return;
  const idx = Number(lane.dataset.index);
  const note = currentVoicing().notes[idx];
  if (!note) return;
  audio.pluck(note.midi, 0, 0.9);
  animatePluck(els.fretboard, idx);
  hideAudioHint();
}

function hideAudioHint() {
  if (els.audioHint) els.audioHint.classList.add('is-hidden');
}

function stepVoicing(delta) {
  const nextIndex = state.index + delta;
  if (nextIndex < 0 || nextIndex >= voicings.length) return;
  state.index = nextIndex;
  renderChord();
}

function wireEvents() {
  els.fretboard.addEventListener('click', handleFretboardPluck);
  els.fretboard.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleFretboardPluck(event);
    }
  });

  els.prev.addEventListener('click', () => stepVoicing(-1));
  els.next.addEventListener('click', () => stepVoicing(1));

  els.strumDown.addEventListener('click', () => {
    audio.strum(currentVoicing().midiDown, 'down');
    flashStrings();
  });

  els.strumUp.addEventListener('click', () => {
    audio.strum(currentVoicing().midiUp, 'up');
    flashStrings();
  });

  els.arpeggio.addEventListener('click', () => {
    audio.arpeggio(currentVoicing().midiDown);
    flashStrings();
  });

  els.toggleNotes.addEventListener('click', () => {
    state.showNotes = !state.showNotes;
    els.toggleNotes.setAttribute('aria-pressed', String(state.showNotes));
    els.toggleNotes.querySelector('span').textContent = state.showNotes ? 'Tampilkan jari' : 'Tampilkan nada';
    renderFretboard(els.fretboard, currentVoicing(), { showNotes: state.showNotes });
  });

  els.soundToggle.addEventListener('click', () => {
    audio.resume();
    audio.setMuted(!audio.muted);
    els.soundToggle.setAttribute('aria-pressed', String(!audio.muted));
    els.soundLabel.textContent = audio.muted ? 'Suara mati' : 'Suara aktif';
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    stepVoicing(event.key === 'ArrowRight' ? 1 : -1);
  });

  let touchStartX = 0;
  let touchStartY = 0;
  els.fretboardWrap.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
  }, { passive: true });

  els.fretboardWrap.addEventListener('touchend', (event) => {
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      stepVoicing(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  const unlockAudio = () => {
    audio.resume();
    hideAudioHint();
    els.fretboardWrap.classList.add('audio-ready');
  };
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });
}

function flashStrings() {
  const voicing = currentVoicing();
  const order = voicing.notes
    .map((note, i) => ({ note, i }))
    .filter((entry) => entry.note)
    .sort((a, b) => a.note.midi - b.note.midi);
  order.forEach((entry, step) => {
    window.setTimeout(() => animatePluck(els.fretboard, entry.i), step * 30);
  });
  hideAudioHint();
}

/* ---------------------------------------------------------------- *
 * Bootstrap
 * ---------------------------------------------------------------- */
function init() {
  renderRootChips();
  renderQualityChips();
  renderChord();
  wireEvents();
  els.toggleNotes.setAttribute('aria-pressed', 'false');
  els.soundToggle.setAttribute('aria-pressed', 'true');
}

init();

// Handle debug untuk pengujian otomatis di browser (tidak dipakai UI).
window.fretMaster = {
  audio,
  get state() {
    return { ...state };
  },
  get voicings() {
    return voicings;
  },
  stepVoicing,
};
