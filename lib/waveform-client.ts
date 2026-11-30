export const DEFAULT_WAVEFORM_PEAKS = [
  0.48, 0.62, 0.71, 0.78, 0.64, 0.88, 0.72, 0.65, 0.9, 0.92,
  0.84, 0.95, 0.75, 0.83, 0.58, 0.8, 0.85, 0.94, 0.79, 0.86,
  0.9, 0.98, 0.92, 0.97, 1.0, 0.85, 0.71, 0.68, 0.76, 0.93,
  0.96, 0.66, 0.75, 0.84, 0.88, 0.65, 0.35, 0.41, 0.28, 0.32,
];

const MAX_DECODE_FILE_BYTES = 45 * 1024 * 1024;

export function extractFastAudioDuration(source: File | string): Promise<number> {
  return new Promise((resolve) => {
    const isFile = typeof source !== 'string';
    const url = isFile ? URL.createObjectURL(source) : source;
    if (!url) {
      resolve(0);
      return;
    }

    const audio = new Audio();
    audio.preload = 'metadata';

    let settled = false;
    let triedSeekFix = false;

    const finish = (seconds: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      audio.onloadedmetadata = null;
      audio.ondurationchange = null;
      audio.ontimeupdate = null;
      audio.onerror = null;
      audio.src = '';
      if (isFile) {
        URL.revokeObjectURL(url);
      }
      resolve(seconds > 0 ? Math.round(seconds) : 0);
    };

    const tryReadDuration = () => {
      const d = audio.duration;
      if (Number.isFinite(d) && d > 0) {
        finish(d);
        return true;
      }
      if (d === Infinity && !triedSeekFix) {
        triedSeekFix = true;
        try {
          audio.currentTime = 1e101;
        } catch {
          // Ignore seek errors on streaming sources
        }
      }
      return false;
    };

    const timeoutId = setTimeout(() => {
      const d = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      finish(d);
    }, 5000);

    audio.onloadedmetadata = () => {
      tryReadDuration();
    };

    audio.ondurationchange = () => {
      tryReadDuration();
    };

    audio.ontimeupdate = () => {
      if (triedSeekFix && Number.isFinite(audio.duration) && audio.duration > 0) {
        finish(audio.duration);
      }
    };

    audio.onerror = () => {
      finish(0);
    };

    audio.src = url;
  });
}

export async function extractAudioAnalysis(
  file: File,
  barCount = 40
): Promise<{ durationSec: number; peaks: number[] }> {
  const fastDuration = await extractFastAudioDuration(file);

  if (file.size > MAX_DECODE_FILE_BYTES) {
    return { durationSec: fastDuration, peaks: DEFAULT_WAVEFORM_PEAKS };
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      return { durationSec: fastDuration, peaks: DEFAULT_WAVEFORM_PEAKS };
    }

    const arrayBuffer = await file.arrayBuffer();
    const audioCtx = new AudioCtx();
    try {
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const decodedDur = Number.isFinite(audioBuffer.duration)
        ? Math.round(audioBuffer.duration)
        : 0;
      const durationSec = decodedDur > 0 ? decodedDur : fastDuration;

      const channelData = audioBuffer.getChannelData(0);
      const samplesPerBar = Math.max(1, Math.floor(channelData.length / barCount));
      const rawPeaks: number[] = [];

      for (let i = 0; i < barCount; i++) {
        const start = i * samplesPerBar;
        const end = Math.min(channelData.length, start + samplesPerBar);
        const step = Math.max(1, Math.floor((end - start) / 300));
        let sumSq = 0;
        let count = 0;

        for (let s = start; s < end; s += step) {
          const v = channelData[s];
          sumSq += v * v;
          count++;
        }
        rawPeaks.push(Math.sqrt(sumSq / Math.max(1, count)));
      }

      const maxPeak = Math.max(...rawPeaks, 0.0001);
      const peaks = rawPeaks.map((p) =>
        Math.max(0.18, Math.min(1, Number((p / maxPeak).toFixed(2))))
      );

      return { durationSec, peaks };
    } finally {
      await audioCtx.close().catch(() => {});
    }
  } catch {
    return {
      durationSec: fastDuration,
      peaks: DEFAULT_WAVEFORM_PEAKS,
    };
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
