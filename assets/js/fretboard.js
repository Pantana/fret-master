/**
 * Fret Master — renderer diagram fretboard SVG.
 * Orientasi vertikal (standar chord chart): nut di atas, senar 6 di kiri.
 * Setiap kolom senar adalah area klik untuk memetik senar tersebut.
 */

import { STRING_NUMBERS, TUNING_LABELS } from './music.js';

const NS = 'http://www.w3.org/2000/svg';
const GAP_X = 44;
const GAP_Y = 56;
const PAD_L = 48;
const PAD_R = 24;
const PAD_T = 54;
const PAD_B = 38;

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

export function renderFretboard(svg, voicing, options = {}) {
  const showNotes = !!options.showNotes;
  const fretCount = voicing.fretCount || 5;
  const start = voicing.windowStart;
  const showNut = voicing.showNut;

  const neckW = GAP_X * 5;
  const neckH = GAP_Y * fretCount;
  const W = PAD_L + neckW + PAD_R;
  const H = PAD_T + neckH + PAD_B;
  const neckTop = PAD_T;
  const neckBottom = PAD_T + neckH;

  const xOf = (i) => PAD_L + i * GAP_X;
  const yLine = (fret) => PAD_T + (fret - start) * GAP_Y;
  const yCenter = (fret) => PAD_T + (fret - start + 0.5) * GAP_Y;

  const parts = [];
  parts.push(
    `<defs>
      <linearGradient id="fm-neck" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#2b1a10"/>
        <stop offset="18%" stop-color="#4a2d18"/>
        <stop offset="50%" stop-color="#3a2213"/>
        <stop offset="82%" stop-color="#4a2d18"/>
        <stop offset="100%" stop-color="#2b1a10"/>
      </linearGradient>
      <linearGradient id="fm-dot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffcf7a"/>
        <stop offset="55%" stop-color="#f0a63c"/>
        <stop offset="100%" stop-color="#c97a1c"/>
      </linearGradient>
      <filter id="fm-dot-shadow" x="-60%" y="-60%" width="220%" height="220%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.4" flood-color="#000" flood-opacity="0.55"/>
      </filter>
    </defs>`,
  );

  // Papan fret
  parts.push(
    `<rect x="${PAD_L - 14}" y="${neckTop}" width="${neckW + 28}" height="${neckH}" rx="6" fill="url(#fm-neck)" stroke="#1a0f08" stroke-width="1.5"/>`,
  );

  // Garis fret
  const fretLines = [];
  for (let i = 0; i <= fretCount; i += 1) {
    const fret = start + i;
    const y = yLine(fret);
    const isNut = showNut && i === 0;
    fretLines.push(
      `<line x1="${PAD_L - 14}" y1="${y}" x2="${PAD_L + neckW + 14}" y2="${y}" class="${isNut ? 'fb-nut' : 'fb-fret'}" />`,
    );
  }
  parts.push(`<g>${fretLines.join('')}</g>`);

  // Senar
  const stringLines = [];
  for (let i = 0; i < 6; i += 1) {
    const sw = 1.3 + (5 - i) * 0.48;
    stringLines.push(
      `<line x1="${xOf(i)}" y1="${neckTop}" x2="${xOf(i)}" y2="${neckBottom}" class="fb-string" style="stroke-width:${sw}" />`,
    );
  }
  parts.push(`<g>${stringLines.join('')}</g>`);

  // Label fret awal
  if (!showNut) {
    parts.push(
      `<text x="${PAD_L - 32}" y="${yCenter(start) + 5}" class="fb-fretnum" text-anchor="middle">${start}</text>
       <text x="${PAD_L - 32}" y="${yCenter(start) + 18}" class="fb-fretnum-sub" text-anchor="middle">fret</text>`,
    );
  }

  // Penanda senar terbuka / diredam
  const markers = [];
  voicing.frets.forEach((fret, i) => {
    const x = xOf(i);
    const y = neckTop - 20;
    if (fret === null) {
      markers.push(
        `<text x="${x}" y="${y + 6}" class="fb-mute" text-anchor="middle">✕</text>`,
      );
    } else if (fret === 0) {
      markers.push(
        `<circle cx="${x}" cy="${y}" r="7.5" class="fb-open" />`,
      );
    }
  });
  parts.push(`<g>${markers.join('')}</g>`);

  // Lane klik (di bawah dot, di atas papan)
  const lanes = [];
  for (let i = 0; i < 6; i += 1) {
    const hasNote = voicing.notes[i] !== null;
    lanes.push(
      `<rect x="${xOf(i) - GAP_X / 2}" y="${neckTop}" width="${GAP_X}" height="${neckH}" 
        class="fb-lane${hasNote ? '' : ' fb-lane-muted'}" data-string="${STRING_NUMBERS[i]}" data-index="${i}" aria-hidden="true"/>`,
    );
  }
  parts.push(`<g>${lanes.join('')}</g>`);

  // Barre
  const barreGroups = new Set();
  voicing.bars.forEach((bar) => {
    bar.indices.forEach((idx) => barreGroups.add(idx));
    const x1 = xOf(bar.indices[0]);
    const x2 = xOf(bar.indices[bar.indices.length - 1]);
    const y = yCenter(bar.fret);
    parts.push(
      `<g class="fb-barre">
        <rect x="${x1 - 14}" y="${y - 13}" width="${x2 - x1 + 28}" height="26" rx="13"
          fill="url(#fm-dot)" filter="url(#fm-dot-shadow)"/>
        <text x="${(x1 + x2) / 2}" y="${y + 5.5}" class="fb-dot-text" text-anchor="middle">${bar.finger}</text>
      </g>`,
    );
  });

  // Dot jari
  voicing.notes.forEach((note, i) => {
    if (!note || note.fret === 0) return;
    if (barreGroups.has(i)) return;
    const x = xOf(i);
    const y = yCenter(note.fret);
    const label = showNotes ? note.name : (voicing.fingers[i] ?? '');
    const fontSize = showNotes ? (note.name.length > 2 ? 11 : 13) : 15;
    parts.push(
      `<g class="fb-dot">
        <circle cx="${x}" cy="${y}" r="15.5" fill="url(#fm-dot)" filter="url(#fm-dot-shadow)"/>
        <text x="${x}" y="${y + 5}" class="fb-dot-text" text-anchor="middle" style="font-size:${fontSize}px">${esc(label)}</text>
      </g>`,
    );
  });

  // Keterangan senar di bawah
  const labels = [];
  for (let i = 0; i < 6; i += 1) {
    const muted = voicing.notes[i] === null;
    labels.push(
      `<text x="${xOf(i)}" y="${neckBottom + 22}" class="fb-string-label${muted ? ' is-muted' : ''}" text-anchor="middle">${STRING_NUMBERS[i]}</text>`,
    );
  }
  parts.push(`<g>${labels.join('')}</g>`);

  // Label tuning (E A D G B E) — hanya pada layar lebar
  const tuning = [];
  for (let i = 0; i < 6; i += 1) {
    tuning.push(
      `<text x="${xOf(i)}" y="${neckBottom + 35}" class="fb-tuning" text-anchor="middle">${TUNING_LABELS[i]}</text>`,
    );
  }
  parts.push(`<g class="fb-tuning-group">${tuning.join('')}</g>`);

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `Diagram fretboard: ${voicing.positionLabel}, nada ${voicing.notes.filter(Boolean).map((n) => n.name).join(', ')}`,
  );
  svg.innerHTML = parts.join('');
  svg.dataset.strings = STRING_NUMBERS.join(',');

  return svg;
}

export function animatePluck(svg, stringIndex) {
  const node = svg.querySelector(`.fb-lane[data-index="${stringIndex}"]`);
  if (!node) return;
  node.classList.remove('is-plucked');
  // reflow agar animasi dapat diulang
  void node.getBoundingClientRect();
  node.classList.add('is-plucked');
  window.setTimeout(() => node.classList.remove('is-plucked'), 220);
}
