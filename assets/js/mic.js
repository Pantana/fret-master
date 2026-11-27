/**
 * Fret Master — rekaman mikrofon singkat untuk dianalisis dengan pipeline yang sama.
 *
 * Hanya merekam (MediaRecorder); decoding dan analisis tetap di analyze.js.
 * Rekaman diproses lokal dan tidak pernah diunggah.
 */

export const MIC_MAX_SECONDS = 120;

const PREFERRED_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export function isMicSupported() {
  return Boolean(
    typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window !== 'undefined' &&
      typeof window.MediaRecorder !== 'undefined',
  );
}

function pickMimeType() {
  const Recorder = window.MediaRecorder;
  if (!Recorder || typeof Recorder.isTypeSupported !== 'function') return '';
  return PREFERRED_TYPES.find((type) => Recorder.isTypeSupported(type)) || '';
}

/** Pesan galat yang ramah untuk kegagalan izin/perangkat. */
export function micErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Izin mikrofon ditolak. Aktifkan mikrofon untuk situs ini lalu coba lagi.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'Tidak ada mikrofon yang terdeteksi di perangkat ini.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.';
    case 'NotSupportedError':
      return 'Browser ini tidak mendukung rekaman mikrofon.';
    default:
      return error?.message || 'Gagal memulai rekaman mikrofon.';
  }
}

/**
 * Mulai merekam. Rekaman berhenti otomatis setelah `maxSeconds`.
 *
 * @param {{ maxSeconds?: number, onTick?: (seconds: number) => void }} [options]
 * @returns {Promise<{ done: Promise<Blob|null>, stop: () => void, cancel: () => void, get seconds(): number }>}
 */
export async function startMicRecording({ maxSeconds = MIC_MAX_SECONDS, onTick = () => {} } = {}) {
  if (!isMicSupported()) throw new Error('Browser ini tidak mendukung rekaman mikrofon.');

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const mimeType = pickMimeType();
  let recorder;
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }

  const chunks = [];
  const startedAt = performance.now();
  let ticker = null;
  let stopped = null;

  const done = new Promise((resolve) => {
    stopped = resolve;
  });

  const stopTracks = () => stream.getTracks().forEach((track) => track.stop());

  const finish = () => {
    if (recorder.state !== 'inactive') recorder.stop();
  };

  recorder.addEventListener('dataavailable', (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  });

  recorder.addEventListener('stop', () => {
    if (ticker) clearInterval(ticker);
    ticker = null;
    stopTracks();
    const type = recorder.mimeType || mimeType || 'audio/webm';
    stopped(chunks.length ? new Blob(chunks, { type }) : null);
  });

  recorder.addEventListener('error', () => {
    if (ticker) clearInterval(ticker);
    ticker = null;
    stopTracks();
    stopped(null);
  });

  recorder.start(250);
  ticker = setInterval(() => {
    const seconds = (performance.now() - startedAt) / 1000;
    onTick(seconds);
    if (seconds >= maxSeconds) finish();
  }, 200);

  return {
    done,
    stop: finish,
    cancel: () => {
      chunks.length = 0;
      finish();
    },
    get seconds() {
      return (performance.now() - startedAt) / 1000;
    },
  };
}
