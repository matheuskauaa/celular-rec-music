'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sliders,
  Upload,
  Play,
  Pause,
  Save,
  Trash2,
  Download,
  CloudUpload,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Loader2,
  Volume2,
  Mic2,
  Pencil,
} from 'lucide-react';
import { WorshipSession, formatTime, slugify } from '@/lib/worship-data';
import {
  BUILTIN_MASTERING_PRESETS,
  DEFAULT_MASTERING_PARAMS,
  FLAT_MASTERING_PARAMS,
  MasteringParams,
  MasteringPreset,
  readCustomMasteringPresets,
  saveCustomMasteringPresets,
} from '@/lib/mastering-presets';

interface AudioRemasterStudioProps {
  catalogSessions: WorshipSession[];
}

interface R2StatusState {
  checked: boolean;
  configured: boolean;
  bucketName: string | null;
  missingVars: string[];
}

interface EqBandConfig {
  key: keyof Pick<
    MasteringParams,
    'weight' | 'body' | 'warmth' | 'clarity' | 'presence' | 'air'
  >;
  label: string;
  hint: string;
  freqHz: number;
  type: BiquadFilterType;
  q?: number;
}

const EQ_BANDS: EqBandConfig[] = [
  {
    key: 'weight',
    label: 'Peso',
    hint: 'Sub-grave',
    freqHz: 60,
    type: 'lowshelf',
  },
  {
    key: 'body',
    label: 'Corpo',
    hint: 'Grave',
    freqHz: 180,
    type: 'peaking',
    q: 1.0,
  },
  {
    key: 'warmth',
    label: 'Calor',
    hint: 'Médio-grave',
    freqHz: 480,
    type: 'peaking',
    q: 1.1,
  },
  {
    key: 'clarity',
    label: 'Voz',
    hint: 'Clareza',
    freqHz: 1800,
    type: 'peaking',
    q: 1.0,
  },
  {
    key: 'presence',
    label: 'Presença',
    hint: 'Brilho',
    freqHz: 4800,
    type: 'peaking',
    q: 1.1,
  },
  {
    key: 'air',
    label: 'Ar',
    hint: 'Agudo suave',
    freqHz: 11000,
    type: 'highshelf',
  },
];

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function makeWarmthCurve(amountPercent: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0, amountPercent) * 0.45;
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / n - 1;
    if (k < 0.01) {
      curve[i] = x;
    } else {
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
  }
  return curve;
}

function createChurchImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.6,
  decay = 2.6
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

function pickSupportedOpusMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'audio/ogg;codecs=opus',
    'audio/webm;codecs=opus',
    'audio/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return null;
}

interface MasteringChainNodes {
  input: GainNode;
  filters: BiquadFilterNode[];
  waveshaper: WaveShaperNode;
  compressor: DynamicsCompressorNode;
  dryGain: GainNode;
  wetGain: GainNode;
  convolver: ConvolverNode;
  loudness: GainNode;
  limiter: DynamicsCompressorNode;
  output: GainNode;
}

function buildMasteringChain(
  ctx: BaseAudioContext,
  params: MasteringParams,
  impulseBuffer: AudioBuffer
): MasteringChainNodes {
  const input = ctx.createGain();
  const filters = EQ_BANDS.map((band) => {
    const f = ctx.createBiquadFilter();
    f.type = band.type;
    f.frequency.value = band.freqHz;
    if (band.q) f.Q.value = band.q;
    f.gain.value = params[band.key];
    return f;
  });

  const waveshaper = ctx.createWaveShaper();
  waveshaper.curve = makeWarmthCurve(params.analogDrive);
  waveshaper.oversample = '2x';

  const compressor = ctx.createDynamicsCompressor();
  const firmRatio = params.firmness / 100;
  compressor.threshold.value = -8 - firmRatio * 20;
  compressor.knee.value = 18;
  compressor.ratio.value = 1 + firmRatio * 4.5;
  compressor.attack.value = 0.012;
  compressor.release.value = 0.16;

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const wetAmount = Math.max(0, Math.min(0.42, params.ambience / 120));
  dryGain.gain.value = 1 - wetAmount * 0.25;
  wetGain.gain.value = wetAmount;

  const convolver = ctx.createConvolver();
  convolver.buffer = impulseBuffer;

  const loudness = ctx.createGain();
  loudness.gain.value = dbToGain(params.loudnessDb);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = params.ceilingDb;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.06;

  const output = ctx.createGain();
  output.gain.value = 1;

  // Wire serial chain
  let node: AudioNode = input;
  for (const f of filters) {
    node.connect(f);
    node = f;
  }
  node.connect(waveshaper);
  waveshaper.connect(compressor);

  // Dry + reverb send
  compressor.connect(dryGain);
  compressor.connect(convolver);
  convolver.connect(wetGain);

  dryGain.connect(loudness);
  wetGain.connect(loudness);

  loudness.connect(limiter);
  limiter.connect(output);

  return {
    input,
    filters,
    waveshaper,
    compressor,
    dryGain,
    wetGain,
    convolver,
    loudness,
    limiter,
    output,
  };
}

function updateMasteringChain(
  nodes: MasteringChainNodes,
  params: MasteringParams,
  now: number
): void {
  EQ_BANDS.forEach((band, idx) => {
    const f = nodes.filters[idx];
    if (f) f.gain.setTargetAtTime(params[band.key], now, 0.025);
  });

  nodes.waveshaper.curve = makeWarmthCurve(params.analogDrive);

  const firmRatio = params.firmness / 100;
  nodes.compressor.threshold.setTargetAtTime(-8 - firmRatio * 20, now, 0.03);
  nodes.compressor.ratio.setTargetAtTime(1 + firmRatio * 4.5, now, 0.03);

  const wetAmount = Math.max(0, Math.min(0.42, params.ambience / 120));
  nodes.dryGain.gain.setTargetAtTime(1 - wetAmount * 0.25, now, 0.03);
  nodes.wetGain.gain.setTargetAtTime(wetAmount, now, 0.03);

  nodes.loudness.gain.setTargetAtTime(dbToGain(params.loudnessDb), now, 0.025);
  nodes.limiter.threshold.setTargetAtTime(params.ceilingDb, now, 0.025);
}

export default function AudioRemasterStudio({
  catalogSessions,
}: AudioRemasterStudioProps) {
  const singerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of catalogSessions) {
      const name = (s.ministry?.name || '').trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [catalogSessions]);

  const [params, setParams] = useState<MasteringParams>({
    ...DEFAULT_MASTERING_PARAMS,
  });
  const [bypassed, setBypassed] = useState(false);

  // Presets state
  const [customPresets, setCustomPresets] = useState<MasteringPreset[]>(() =>
    readCustomMasteringPresets()
  );
  const [activePresetId, setActivePresetId] = useState<string>(
    BUILTIN_MASTERING_PRESETS[0].id
  );
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetSingerInput, setPresetSingerInput] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetToast, setPresetToast] = useState<string | null>(null);

  // Audio state
  const [fileName, setFileName] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [uploadSlug, setUploadSlug] = useState('');
  const [durationSec, setDurationSec] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Export & R2 state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedBlob, setExportedBlob] = useState<Blob | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedExt, setExportedExt] = useState<'opus' | 'webm'>('opus');
  const [r2Status, setR2Status] = useState<R2StatusState>({
    checked: false,
    configured: false,
    bucketName: null,
    missingVars: [],
  });
  const [isUploadingR2, setIsUploadingR2] = useState(false);
  const [r2ResultUrl, setR2ResultUrl] = useState<string | null>(null);
  const [r2Error, setR2Error] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Web Audio refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const impulseRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const chainRef = useRef<MasteringChainNodes | null>(null);
  const bypassGainRef = useRef<GainNode | null>(null);
  const wetBranchGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef(0);
  const offsetSecRef = useRef(0);

  // Check Cloudflare R2 status silently on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/r2/upload', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setR2Status({
          checked: true,
          configured: Boolean(data.configured),
          bucketName: data.bucketName || null,
          missingVars: Array.isArray(data.missingVars) ? data.missingVars : [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setR2Status({
            checked: true,
            configured: false,
            bucketName: null,
            missingVars: [],
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup audio URLs and AudioContext on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        sourceRef.current?.stop();
      } catch {
        // Ignore
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [exportedUrl]);

  // Live param updates into active Web Audio graph
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const chain = chainRef.current;
    if (!ctx || !chain) return;
    updateMasteringChain(chain, params, ctx.currentTime);
  }, [params]);

  // Live A/B bypass toggle
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const bGain = bypassGainRef.current;
    const wGain = wetBranchGainRef.current;
    if (!ctx || !bGain || !wGain) return;
    bGain.gain.setTargetAtTime(bypassed ? 1 : 0, ctx.currentTime, 0.02);
    wGain.gain.setTargetAtTime(bypassed ? 0 : 1, ctx.currentTime, 0.02);
  }, [bypassed]);

  const stopPlayback = useCallback((resetOffset = false) => {
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceRef.current = null;
    }
    if (resetOffset) {
      offsetSecRef.current = 0;
      setCurrentSec(0);
    } else if (audioCtxRef.current && startTimeRef.current > 0) {
      const elapsed = audioCtxRef.current.currentTime - startTimeRef.current;
      const dur = audioBufferRef.current?.duration || 0;
      offsetSecRef.current = Math.max(0, Math.min(dur, offsetSecRef.current + elapsed));
    }
    startTimeRef.current = 0;
    setIsPlaying(false);
  }, []);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      impulseRef.current = createChurchImpulse(ctx);
      const chain = buildMasteringChain(ctx, params, impulseRef.current);
      chainRef.current = chain;

      const wetBranchGain = ctx.createGain();
      const bypassGain = ctx.createGain();
      wetBranchGain.gain.value = bypassed ? 0 : 1;
      bypassGain.gain.value = bypassed ? 1 : 0;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;

      chain.output.connect(wetBranchGain);
      wetBranchGain.connect(analyser);
      bypassGain.connect(analyser);
      analyser.connect(ctx.destination);

      wetBranchGainRef.current = wetBranchGain;
      bypassGainRef.current = bypassGain;
      analyserRef.current = analyser;
    }
    return audioCtxRef.current;
  }, [bypassed, params]);

  const startPlaybackFrom = useCallback(
    async (offsetSec: number) => {
      const buffer = audioBufferRef.current;
      if (!buffer) return;
      const ctx = ensureAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      if (sourceRef.current) {
        try {
          sourceRef.current.onended = null;
          sourceRef.current.stop();
          sourceRef.current.disconnect();
        } catch {
          // Ignore
        }
      }

      const clampedOffset = Math.max(0, Math.min(buffer.duration - 0.05, offsetSec));
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      if (chainRef.current && bypassGainRef.current) {
        src.connect(chainRef.current.input);
        src.connect(bypassGainRef.current);
      }

      src.onended = () => {
        if (sourceRef.current === src) {
          sourceRef.current = null;
          offsetSecRef.current = 0;
          startTimeRef.current = 0;
          setCurrentSec(0);
          setIsPlaying(false);
        }
      };

      offsetSecRef.current = clampedOffset;
      startTimeRef.current = ctx.currentTime;
      sourceRef.current = src;
      src.start(0, clampedOffset);
      setIsPlaying(true);
    },
    [ensureAudioContext]
  );

  // Real-time live frequency spectrum canvas (current second only)
  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          const width = canvas.width;
          const height = canvas.height;
          ctx2d.clearRect(0, 0, width, height);

          // Subtle baseline grid
          ctx2d.fillStyle = 'rgba(255,255,255,0.03)';
          ctx2d.fillRect(0, Math.round(height * 0.25), width, 1);
          ctx2d.fillRect(0, Math.round(height * 0.5), width, 1);
          ctx2d.fillRect(0, Math.round(height * 0.75), width, 1);

          const barsCount = 48;
          const gap = 4;
          const barW = Math.max(3, (width - gap * (barsCount - 1)) / barsCount);

          let freqData: Uint8Array | null = null;
          if (isPlaying && analyserRef.current) {
            freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
            analyserRef.current.getByteFrequencyData(
              freqData as unknown as Uint8Array<ArrayBuffer>
            );
          }

          for (let i = 0; i < barsCount; i += 1) {
            let norm = 0.06;
            if (freqData && freqData.length > 0) {
              // Logarithmic-ish mapping so bass/mids/highs are balanced visually
              const t = i / (barsCount - 1);
              const binIdx = Math.min(
                freqData.length - 1,
                Math.floor(Math.pow(t, 1.45) * (freqData.length * 0.78))
              );
              norm = Math.max(0.05, freqData[binIdx] / 255);
            } else {
              // Calm flat pulse when paused
              const t = i / (barsCount - 1);
              norm = 0.06 + Math.sin(t * Math.PI) * 0.04;
            }

            const barH = Math.max(4, norm * (height - 16));
            const x = i * (barW + gap);
            const y = height - barH - 6;

            const grad = ctx2d.createLinearGradient(0, y, 0, height);
            if (bypassed && isPlaying) {
              grad.addColorStop(0, '#D4D4D8');
              grad.addColorStop(1, 'rgba(161,161,170,0.28)');
            } else {
              grad.addColorStop(0, '#FF9E6D');
              grad.addColorStop(0.55, '#E85D24');
              grad.addColorStop(1, 'rgba(217,78,24,0.24)');
            }

            ctx2d.fillStyle = grad;
            ctx2d.beginPath();
            ctx2d.roundRect(x, y, barW, barH, [4, 4, 2, 2]);
            ctx2d.fill();
          }
        }
      }

      if (isPlaying && audioCtxRef.current && startTimeRef.current > 0) {
        const elapsed = audioCtxRef.current.currentTime - startTimeRef.current;
        const pos = Math.min(
          audioBufferRef.current?.duration || 0,
          offsetSecRef.current + elapsed
        );
        setCurrentSec(pos);
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, bypassed]);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setAudioError(null);
    setR2ResultUrl(null);
    setR2Error(null);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      setExportedUrl(null);
    }
    setExportedBlob(null);
    stopPlayback(true);
    setIsDecoding(true);

    try {
      const ctx = ensureAudioContext();
      const rawBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
      audioBufferRef.current = decoded;
      setFileName(file.name);
      setFileSizeBytes(file.size);
      setDurationSec(decoded.duration);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      setUploadSlug(slugify(cleanName) || 'louvor-remaster');
      offsetSecRef.current = 0;
      setCurrentSec(0);
    } catch {
      setAudioError(
        'Não foi possível ler este arquivo de áudio. Tente MP3, WAV, M4A, OGG ou OPUS.'
      );
      audioBufferRef.current = null;
      setFileName('');
      setDurationSec(0);
    } finally {
      setIsDecoding(false);
    }
  };

  const handleTogglePlay = () => {
    if (!audioBufferRef.current) return;
    if (isPlaying) {
      stopPlayback(false);
    } else {
      void startPlaybackFrom(offsetSecRef.current);
    }
  };

  const handleSeek = (nextSec: number) => {
    const dur = audioBufferRef.current?.duration || 0;
    const clamped = Math.max(0, Math.min(dur, nextSec));
    offsetSecRef.current = clamped;
    setCurrentSec(clamped);
    if (isPlaying) {
      void startPlaybackFrom(clamped);
    }
  };

  const handleApplyPreset = (preset: MasteringPreset) => {
    setParams({ ...preset.params });
    setActivePresetId(preset.id);
    setEditingPresetId(null);
    setPresetNameInput(preset.isBuiltin ? '' : preset.name);
    setPresetSingerInput(preset.isBuiltin ? '' : preset.singerName);
    setPresetToast(`Preset "${preset.name}" aplicado.`);
    window.setTimeout(() => setPresetToast(null), 2400);
  };

  const handleSavePreset = () => {
    const cleanName = presetNameInput.trim();
    if (!cleanName) {
      setPresetToast('Digite um nome para salvar o preset.');
      return;
    }
    const cleanSinger = presetSingerInput.trim() || 'Geral / Igreja';

    let next: MasteringPreset[];
    if (editingPresetId) {
      next = customPresets.map((p) =>
        p.id === editingPresetId
          ? {
              ...p,
              name: cleanName,
              singerName: cleanSinger,
              params: { ...params },
              updatedAt: new Date().toISOString(),
            }
          : p
      );
      setActivePresetId(editingPresetId);
      setEditingPresetId(null);
      setPresetToast(`Preset "${cleanName}" atualizado.`);
    } else {
      const newPreset: MasteringPreset = {
        id: `custom-${Date.now()}`,
        name: cleanName,
        singerName: cleanSinger,
        params: { ...params },
        isBuiltin: false,
        updatedAt: new Date().toISOString(),
      };
      next = [newPreset, ...customPresets];
      setActivePresetId(newPreset.id);
      setPresetToast(`Preset "${cleanName}" salvo para ${cleanSinger}.`);
    }

    setCustomPresets(next);
    saveCustomMasteringPresets(next);
    window.setTimeout(() => setPresetToast(null), 2800);
  };

  const handleDeletePreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomMasteringPresets(next);
    if (activePresetId === id) {
      setActivePresetId(BUILTIN_MASTERING_PRESETS[0].id);
    }
    if (editingPresetId === id) {
      setEditingPresetId(null);
      setPresetNameInput('');
      setPresetSingerInput('');
    }
  };

  const handleExportOpus = async (): Promise<Blob | null> => {
    const srcBuffer = audioBufferRef.current;
    if (!srcBuffer) return null;

    const mimeType = pickSupportedOpusMime();
    if (!mimeType) {
      setAudioError(
        'Seu navegador não suporta exportação direta em .opus/.webm. Use Chrome, Edge ou Firefox atualizado.'
      );
      return null;
    }

    stopPlayback(false);
    setIsExporting(true);
    setExportProgress(5);
    setAudioError(null);
    setR2Error(null);

    try {
      // 1) Render mastered audio fast via OfflineAudioContext
      const offline = new OfflineAudioContext(
        srcBuffer.numberOfChannels,
        srcBuffer.length,
        srcBuffer.sampleRate
      );
      const impulse = createChurchImpulse(offline);
      const chain = buildMasteringChain(offline, params, impulse);
      const offlineSrc = offline.createBufferSource();
      offlineSrc.buffer = srcBuffer;
      offlineSrc.connect(chain.input);
      chain.output.connect(offline.destination);
      offlineSrc.start(0);

      setExportProgress(25);
      const rendered = await offline.startRendering();
      setExportProgress(45);

      // 2) Encode rendered AudioBuffer into Opus via MediaRecorder
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const encodeCtx = new AudioCtx();
      const dest = encodeCtx.createMediaStreamDestination();
      const encodeSrc = encodeCtx.createBufferSource();
      encodeSrc.buffer = rendered;
      encodeSrc.connect(dest);

      const recorder = new MediaRecorder(dest.stream, {
        mimeType,
        audioBitsPerSecond: 96000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const totalMs = Math.max(400, rendered.duration * 1000);
      const startedAt = Date.now();
      const progTimer = window.setInterval(() => {
        const pct = Math.min(95, 45 + ((Date.now() - startedAt) / totalMs) * 50);
        setExportProgress(Math.round(pct));
      }, 250);

      const blob = await new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error('Erro ao codificar áudio Opus.'));
        recorder.onstop = () => {
          window.clearInterval(progTimer);
          resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.start(250);
        encodeSrc.start(0);
        encodeSrc.onended = () => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        };
      });

      void encodeCtx.close().catch(() => {});
      setExportProgress(100);

      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(blob);
      const isOgg = mimeType.includes('ogg');
      setExportedExt(isOgg ? 'opus' : 'webm');
      setExportedBlob(blob);
      setExportedUrl(url);
      return blob;
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o arquivo .opus.'
      );
      return null;
    } finally {
      setIsExporting(false);
    }
  };

  const handleUploadToR2 = async () => {
    setR2Error(null);
    setR2ResultUrl(null);
    let targetBlob = exportedBlob;
    if (!targetBlob) {
      targetBlob = await handleExportOpus();
      if (!targetBlob) return;
    }

    setIsUploadingR2(true);
    try {
      const safeSlug = slugify(uploadSlug || fileName) || 'louvor-remaster';
      const fd = new FormData();
      fd.append('slug', safeSlug);
      fd.append(
        'file',
        new File([targetBlob], `${safeSlug}.opus`, {
          type: targetBlob.type || 'audio/ogg',
        })
      );

      const res = await fetch('/api/r2/upload', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (data.needsConfig && Array.isArray(data.missingVars)) {
          setR2Status({
            checked: true,
            configured: false,
            bucketName: null,
            missingVars: data.missingVars,
          });
        }
        setR2Error(data.error || 'Falha ao enviar áudio para o Cloudflare R2.');
        return;
      }

      setR2ResultUrl(data.url);
    } catch {
      setR2Error('Erro de conexão ao enviar para o Cloudflare R2.');
    } finally {
      setIsUploadingR2(false);
    }
  };

  const allPresets = useMemo(
    () => [...customPresets, ...BUILTIN_MASTERING_PRESETS],
    [customPresets]
  );

  return (
    <section className="flex flex-col gap-5">
      {/* Header card */}
      <div className="rounded-3xl bg-[#16161B] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#FF8A5B] font-condensed text-[11px] uppercase tracking-[0.16em] font-bold">
              <Sliders className="w-3.5 h-3.5" />
              <span>Estúdio de Áudio</span>
            </div>
            <h2 className="font-sans text-[20px] sm:text-[24px] font-extrabold text-white mt-0.5">
              Remasterização por Cantor
            </h2>
            <p className="font-sans text-[12.5px] text-white/55 mt-0.5">
              Ajuste o som em linguagem simples, acompanhe as frequências do segundo atual ao vivo, salve presets por ministro e gere o link .opus no Cloudflare R2.
            </p>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isDecoding}
            className="h-11 px-5 rounded-full bg-[#E85D24] hover:opacity-95 text-white font-sans text-[13px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
          >
            {isDecoding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>{fileName ? 'Trocar Áudio' : 'Adicionar Áudio'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.opus,.ogg,.mp3,.wav,.m4a,.webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              void handleFileSelected(f);
              e.currentTarget.value = '';
            }}
          />
        </div>

        {audioError && (
          <div className="rounded-2xl bg-red-500/10 border border-red-400/25 px-4 py-3 flex items-start gap-2.5 text-red-200 text-[12.5px]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{audioError}</span>
          </div>
        )}

        {/* File info + transport */}
        <div className="rounded-2xl bg-[#101014] border border-white/[0.06] p-4 flex flex-col gap-3">
          {/* Live Frequency Spectrum Analyzer (Current Second) */}
          <div className="relative rounded-xl bg-[#09090C] border border-white/[0.06] px-3 pt-3 pb-2 overflow-hidden">
            <div className="flex items-center justify-between text-[10.5px] font-condensed uppercase tracking-wider mb-1.5">
              <span className="text-white/50">
                Frequências ao vivo (segundo atual)
              </span>
              <span
                className={
                  bypassed ? 'text-white/60 font-bold' : 'text-[#FF8A5B] font-bold'
                }
              >
                {bypassed ? 'Comparando: Original' : 'Masterização Ativa'}
              </span>
            </div>

            <canvas
              ref={canvasRef}
              width={720}
              height={132}
              className="w-full h-[116px] sm:h-[132px] block"
            />

            <div className="grid grid-cols-6 gap-1 pt-1 border-t border-white/[0.05] text-center font-condensed text-[10px] uppercase tracking-wider text-white/45">
              <span>Peso</span>
              <span>Corpo</span>
              <span>Calor</span>
              <span>Voz</span>
              <span>Presença</span>
              <span>Ar</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={!fileName || isDecoding}
                onClick={handleTogglePlay}
                className="w-11 h-11 rounded-full bg-white text-[#111115] disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0 active:scale-95 transition-transform"
                aria-label={isPlaying ? 'Pausar' : 'Ouvir'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                disabled={!fileName}
                onClick={() => setBypassed((prev) => !prev)}
                className={`h-9 px-3.5 rounded-full text-[11.5px] font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                  bypassed
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'bg-[#E85D24]/15 border-[#E85D24]/45 text-[#FF8A5B]'
                }`}
              >
                {bypassed ? 'A/B: Original' : 'A/B: Remaster'}
              </button>
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-white/85 font-semibold truncate">
                  {fileName || 'Nenhum arquivo carregado ainda'}
                </span>
                <span className="text-white/45 tabular-nums shrink-0">
                  {formatTime(currentSec)} / {formatTime(durationSec)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, durationSec)}
                step={0.1}
                value={currentSec}
                disabled={!fileName}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="w-full accent-[#E85D24] cursor-pointer disabled:opacity-35"
              />
              {fileName && (
                <span className="text-[11px] text-white/40">
                  Tamanho original: {(fileSizeBytes / (1024 * 1024)).toFixed(2)} MB (processado localmente no navegador)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main grid: Controls + Presets */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* EQ & Mastering controls */}
        <div className="xl:col-span-2 rounded-3xl bg-[#16161B] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-sans text-[16px] font-bold text-white">
                Equalizador Visual
              </h3>
              <p className="font-sans text-[12px] text-white/45">
                Deslize para cima para dar mais presença ou para baixo para suavizar
              </p>
            </div>
            <button
              type="button"
              onClick={() => setParams({ ...FLAT_MASTERING_PARAMS })}
              className="h-8 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-white/75 text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Zerar</span>
            </button>
          </div>

          {/* 6 EQ bands */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {EQ_BANDS.map((band) => {
              const val = params[band.key];
              return (
                <div
                  key={band.key}
                  className="rounded-2xl bg-[#101014] border border-white/[0.06] p-3 flex flex-col items-center gap-2"
                >
                  <span className="font-sans text-[12px] font-bold text-white text-center">
                    {band.label}
                  </span>
                  <span className="font-condensed text-[10px] uppercase tracking-wider text-white/45 -mt-1">
                    {band.hint}
                  </span>

                  <div className="w-full h-28 flex items-center justify-center">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) =>
                        setParams((prev) => ({
                          ...prev,
                          [band.key]: Number(e.target.value),
                        }))
                      }
                      aria-label={band.label}
                      className="w-24 -rotate-90 accent-[#E85D24] cursor-pointer"
                    />
                  </div>

                  <span
                    className={`font-condensed text-[12px] font-bold tabular-nums ${
                      val > 0
                        ? 'text-[#FF8A5B]'
                        : val < 0
                        ? 'text-sky-300'
                        : 'text-white/50'
                    }`}
                  >
                    {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)} dB
                  </span>
                </div>
              );
            })}
          </div>

          {/* Mastering dynamics controls */}
          <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-3">
            <h3 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF8A5B]" />
              <span>Acabamento Master (Estilo BandLab)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="rounded-2xl bg-[#101014] border border-white/[0.06] p-3.5 flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold text-white">Firmeza (Compressor)</span>
                  <span className="text-[#FF8A5B] font-bold tabular-nums">
                    {Math.round(params.firmness)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={params.firmness}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, firmness: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E85D24] cursor-pointer"
                />
                <span className="text-[11px] text-white/40">
                  Deixa partes baixas mais presentes e evita picos altos
                </span>
              </label>

              <label className="rounded-2xl bg-[#101014] border border-white/[0.06] p-3.5 flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold text-white">Encorpamento (Calor)</span>
                  <span className="text-[#FF8A5B] font-bold tabular-nums">
                    {Math.round(params.analogDrive)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={params.analogDrive}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, analogDrive: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E85D24] cursor-pointer"
                />
                <span className="text-[11px] text-white/40">
                  Dá sensação cheia e encorpada de estúdio analógico
                </span>
              </label>

              <label className="rounded-2xl bg-[#101014] border border-white/[0.06] p-3.5 flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold text-white">Ambiência (Igreja)</span>
                  <span className="text-[#FF8A5B] font-bold tabular-nums">
                    {Math.round(params.ambience)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={params.ambience}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, ambience: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E85D24] cursor-pointer"
                />
                <span className="text-[11px] text-white/40">
                  Toque suave de profundidade e respiro ao vivo
                </span>
              </label>

              <label className="rounded-2xl bg-[#101014] border border-white/[0.06] p-3.5 flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold text-white flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-[#FF8A5B]" />
                    Volume Final (Potência)
                  </span>
                  <span className="text-[#FF8A5B] font-bold tabular-nums">
                    {params.loudnessDb > 0 ? `+${params.loudnessDb}` : params.loudnessDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={10}
                  step={0.5}
                  value={params.loudnessDb}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, loudnessDb: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E85D24] cursor-pointer"
                />
                <span className="text-[11px] text-white/40">
                  Teto de proteção automático ativo em {params.ceilingDb} dB (sem distorcer)
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Presets per singer + Export/R2 */}
        <div className="flex flex-col gap-5">
          {/* Save Preset Box */}
          <div className="rounded-3xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-3">
            <h3 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
              <Mic2 className="w-4 h-4 text-[#FF8A5B]" />
              <span>Presets por Cantor / Ministro</span>
            </h3>

            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder="Nome do preset (ex.: Culto Domingo)"
                maxLength={60}
                className="h-10 px-3 rounded-xl bg-[#101014] border border-white/10 text-white text-[12.5px] focus:outline-none focus:border-[#E85D24]"
              />
              <input
                type="text"
                list="remaster-singers-list"
                value={presetSingerInput}
                onChange={(e) => setPresetSingerInput(e.target.value)}
                placeholder="Cantor/Ministro (opcional)"
                maxLength={60}
                className="h-10 px-3 rounded-xl bg-[#101014] border border-white/10 text-white text-[12.5px] focus:outline-none focus:border-[#E85D24]"
              />
              <datalist id="remaster-singers-list">
                {singerOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>

              <button
                type="button"
                onClick={handleSavePreset}
                className="h-10 rounded-xl bg-white text-[#111115] font-sans text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingPresetId ? 'Atualizar Preset' : 'Salvar Preset'}</span>
              </button>

              {presetToast && (
                <p className="text-[11.5px] font-semibold text-[#FF8A5B]">
                  {presetToast}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pr-1 pt-1">
              {allPresets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[#E85D24]/15 border-[#E85D24]/50'
                        : 'bg-[#101014] border-white/[0.06] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="block font-sans text-[12.5px] font-bold text-white truncate">
                        {preset.name}
                      </span>
                      <span className="block font-sans text-[10.5px] text-white/45 truncate">
                        {preset.singerName}
                        {preset.isBuiltin ? ' · Padrão' : ' · Personalizado'}
                      </span>
                    </button>

                    {!preset.isBuiltin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPresetId(preset.id);
                            setPresetNameInput(preset.name);
                            setPresetSingerInput(preset.singerName);
                            setParams({ ...preset.params });
                          }}
                          title="Editar preset"
                          className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-white/75 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(preset.id)}
                          title="Excluir preset"
                          className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Export .opus & Upload to Cloudflare R2 */}
          <div className="rounded-3xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-3">
            <h3 className="font-sans text-[15px] font-bold text-white flex items-center gap-2">
              <CloudUpload className="w-4 h-4 text-[#FF8A5B]" />
              <span>Exportar .opus & Cloudflare R2</span>
            </h3>

            <input
              type="text"
              value={uploadSlug}
              onChange={(e) => setUploadSlug(e.target.value)}
              placeholder="Nome do arquivo (ex.: culto-domingo-noite)"
              className="h-10 px-3 rounded-xl bg-[#101014] border border-white/10 text-white text-[12.5px] focus:outline-none focus:border-[#E85D24]"
            />

            <button
              type="button"
              disabled={!fileName || isExporting}
              onClick={() => void handleExportOpus()}
              className="h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-sans text-[12.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Convertendo em .opus ({exportProgress}%)</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#FF8A5B]" />
                  <span>Gerar .opus Remasterizado</span>
                </>
              )}
            </button>

            {exportedUrl && exportedBlob && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2.5 flex items-center justify-between gap-2 text-[12px] text-emerald-200">
                <span className="truncate">
                  Pronto: {(exportedBlob.size / (1024 * 1024)).toFixed(2)} MB (.{exportedExt})
                </span>
                <a
                  href={exportedUrl}
                  download={`${slugify(uploadSlug || fileName) || 'louvor'}.opus`}
                  className="inline-flex items-center gap-1 font-bold text-white hover:underline shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </a>
              </div>
            )}

            <button
              type="button"
              disabled={!fileName || isExporting || isUploadingR2}
              onClick={() => void handleUploadToR2()}
              className="h-11 rounded-xl bg-[#E85D24] hover:opacity-95 text-white font-sans text-[13px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {isUploadingR2 ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando para o Cloudflare R2...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-4 h-4" />
                  <span>Enviar .opus para o Cloudflare R2</span>
                </>
              )}
            </button>

            {r2Status.checked && !r2Status.configured && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 text-[11.5px] text-amber-100 leading-relaxed">
                <strong className="block mb-1">Cloudflare R2 aguardando configuração:</strong>
                Adicione as variáveis no servidor:{' '}
                <span className="font-mono text-[10.5px]">
                  {(r2Status.missingVars.length > 0
                    ? r2Status.missingVars
                    : [
                        'R2_ACCOUNT_ID',
                        'R2_ACCESS_KEY_ID',
                        'R2_SECRET_ACCESS_KEY',
                        'R2_BUCKET_NAME',
                        'R2_PUBLIC_URL',
                      ]
                  ).join(', ')}
                </span>
              </div>
            )}

            {r2Error && (
              <div className="rounded-xl bg-red-500/10 border border-red-400/25 px-3 py-2 text-[11.5px] text-red-200">
                {r2Error}
              </div>
            )}

            {r2ResultUrl && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3 flex flex-col gap-2">
                <span className="text-[11.5px] font-bold text-emerald-200">
                  Áudio .opus publicado no Cloudflare R2!
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={r2ResultUrl}
                    className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0B0F] border border-white/15 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(r2ResultUrl);
                      setCopiedUrl(true);
                      window.setTimeout(() => setCopiedUrl(false), 1800);
                    }}
                    className="h-8 px-2.5 rounded-lg bg-white text-[#111115] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
