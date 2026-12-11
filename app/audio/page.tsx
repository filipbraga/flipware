"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Radio,
  Play,
  Square,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";

type ChannelTest = "none" | "left" | "right" | "both" | "phase" | "pink" | "sweep";

const FREQ_PRESETS = [
  { label: "60 Hz", value: 60 },
  { label: "250 Hz", value: 250 },
  { label: "440 Hz", value: 440 },
  { label: "1 kHz", value: 1000 },
  { label: "8 kHz", value: 8000 },
  { label: "12 kHz", value: 12000 },
];

const STEREO_CHANNELS: { id: "left" | "both" | "right"; code: string; label: string }[] = [
  { id: "left", code: "L", label: "Esquerdo" },
  { id: "both", code: "L + R", label: "Centro" },
  { id: "right", code: "R", label: "Direito" },
];

const SPECIAL_TESTS: { id: "phase" | "pink" | "sweep"; label: string }[] = [
  { id: "phase", label: "Fase 180°" },
  { id: "pink", label: "Ruído Rosa" },
  { id: "sweep", label: "Varredura 6s" },
];

export default function TesteAudio() {
  // Estados de Saída de Áudio
  const [testedChannels, setTestedChannels] = useState<string[]>([]);
  const [activeChannel, setActiveChannel] = useState<ChannelTest>("none");
  const [frequency, setFrequency] = useState<number>(440);
  const [masterVolume, setMasterVolume] = useState<number>(0.25);
  const [sweepLiveFreq, setSweepLiveFreq] = useState<number | null>(null);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedOutputId, setSelectedOutputId] = useState<string>("");

  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const noiseNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sweepTimerRef = useRef<number | null>(null);

  // Estados de Entrada de Áudio (Microfone)
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string>("");
  const [isMicActive, setIsMicActive] = useState<boolean>(false);
  const [micLevelPct, setMicLevelPct] = useState<number>(0);
  const [rmsDb, setRmsDb] = useState<number>(-60);
  const [peakDb, setPeakDb] = useState<number>(-60);
  const [sampleRate, setSampleRate] = useState<number>(0);
  const [micError, setMicError] = useState<string>("");

  // Gravação Loopback (5s)
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimeoutRef = useRef<number | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<{ db: number; ts: number }>({ db: -60, ts: 0 });

  const stopTone = useCallback(() => {
    if (sweepTimerRef.current) {
      window.clearInterval(sweepTimerRef.current);
      sweepTimerRef.current = null;
    }
    setSweepLiveFreq(null);

    if (oscRef.current) {
      try {
        oscRef.current.stop();
        oscRef.current.disconnect();
      } catch {}
      oscRef.current = null;
    }
    if (noiseNodeRef.current) {
      try {
        noiseNodeRef.current.stop();
        noiseNodeRef.current.disconnect();
      } catch {}
      noiseNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    gainNodeRef.current = null;
    setActiveChannel("none");
  }, []);

  const stopMic = useCallback(() => {
    if (recordTimeoutRef.current) {
      window.clearTimeout(recordTimeoutRef.current);
      recordTimeoutRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    setIsRecording(false);

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setIsMicActive(false);
    setMicLevelPct(0);
    setRmsDb(-60);
    setPeakDb(-60);
    setSampleRate(0);
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const inputs = allDevices.filter((d) => d.kind === "audioinput");
      const outputs = allDevices.filter((d) => d.kind === "audiooutput");

      setInputDevices(inputs);
      setOutputDevices(outputs);

      setSelectedInputId((prev) =>
        prev && inputs.some((d) => d.deviceId === prev) ? prev : inputs[0]?.deviceId || ""
      );
      setSelectedOutputId((prev) =>
        prev && outputs.some((d) => d.deviceId === prev) ? prev : outputs[0]?.deviceId || ""
      );
    } catch {}
  }, []);

  useEffect(() => {
    loadDevices();
    navigator.mediaDevices?.addEventListener("devicechange", loadDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", loadDevices);
      stopTone();
      stopMic();
    };
  }, [loadDevices, stopTone, stopMic]);

  // --- SAÍDA ESTÉREO ---
  const playTone = async (channel: ChannelTest) => {
    if (activeChannel === channel) {
      stopTone();
      return;
    }

    stopTone();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();

    if (
      selectedOutputId &&
      "setSinkId" in ctx &&
      typeof (ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> }).setSinkId ===
        "function"
    ) {
      try {
        await (ctx as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(
          selectedOutputId
        );
      } catch {}
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = masterVolume;
    masterGain.connect(ctx.destination);
    gainNodeRef.current = masterGain;

    if (channel === "pink") {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      noise.connect(masterGain);
      noise.start();
      noiseNodeRef.current = noise;
    } else if (channel === "phase") {
      const osc = ctx.createOscillator();
      const splitter = ctx.createChannelMerger(2);
      const invertGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = frequency;
      invertGain.gain.value = -1;

      osc.connect(splitter, 0, 0);
      osc.connect(invertGain);
      invertGain.connect(splitter, 0, 1);
      splitter.connect(masterGain);

      osc.start();
      oscRef.current = osc;
    } else {
      const osc = ctx.createOscillator();
      const panner = ctx.createStereoPanner();
      osc.type = "sine";

      if (channel === "left") {
        panner.pan.value = -1;
        osc.frequency.value = frequency;
      } else if (channel === "right") {
        panner.pan.value = 1;
        osc.frequency.value = frequency;
      } else if (channel === "both") {
        panner.pan.value = 0;
        osc.frequency.value = frequency;
      } else if (channel === "sweep") {
        panner.pan.value = 0;
        const startFreq = 60;
        const endFreq = 14000;
        const durationSec = 6;
        const startTime = ctx.currentTime;

        osc.frequency.setValueAtTime(startFreq, startTime);
        osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec);
        osc.onended = () => stopTone();

        setSweepLiveFreq(startFreq);
        sweepTimerRef.current = window.setInterval(() => {
          const elapsed = ctx.currentTime - startTime;
          if (elapsed >= durationSec) return;
          const current = Math.round(
            startFreq * Math.pow(endFreq / startFreq, elapsed / durationSec)
          );
          setSweepLiveFreq(current);
        }, 60);
      }

      osc.connect(panner);
      panner.connect(masterGain);
      osc.start();

      if (channel === "sweep") {
        osc.stop(ctx.currentTime + 6);
      }
      oscRef.current = osc;
    }

    audioCtxRef.current = ctx;
    setActiveChannel(channel);
    const labels = { left: "esquerdo", right: "direito", both: "estéreo", phase: "fase", pink: "ruído rosa", sweep: "varredura", none: "" };
    setTestedChannels(prev => [...new Set([...prev, labels[channel]])]);
  };

  const handleFrequencyChange = (newFreq: number) => {
    setFrequency(newFreq);
    if (oscRef.current && audioCtxRef.current && activeChannel !== "sweep") {
      oscRef.current.frequency.setValueAtTime(newFreq, audioCtxRef.current.currentTime);
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setMasterVolume(newVol);
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime(newVol, audioCtxRef.current.currentTime);
    }
  };

  // --- ENTRADA DE MICROFONE ---
  const startMic = async (deviceIdOverride?: string) => {
    stopMic();
    setMicError("");
    const targetId = deviceIdOverride ?? selectedInputId;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: targetId ? { exact: targetId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      await loadDevices();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      setSampleRate(ctx.sampleRate);

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;

      source.connect(analyser);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setIsMicActive(true);

      const freqLength = analyser.frequencyBinCount;
      const freqData = new Uint8Array(freqLength);
      const timeData = new Float32Array(analyser.fftSize);

      const drawVisualizer = () => {
        analyser.getByteFrequencyData(freqData);
        analyser.getFloatTimeDomainData(timeData);

        let sumSquares = 0;
        let maxAbs = 0;
        for (let i = 0; i < timeData.length; i++) {
          const sample = timeData[i];
          sumSquares += sample * sample;
          const abs = Math.abs(sample);
          if (abs > maxAbs) maxAbs = abs;
        }

        const rms = Math.sqrt(sumSquares / timeData.length);
        const currentRmsDb = rms > 0.0001 ? Math.max(-60, 20 * Math.log10(rms)) : -60;
        const currentPeakDb = maxAbs > 0.0001 ? Math.max(-60, 20 * Math.log10(maxAbs)) : -60;

        const now = performance.now();
        if (currentPeakDb >= peakHoldRef.current.db || now - peakHoldRef.current.ts > 1500) {
          peakHoldRef.current = { db: currentPeakDb, ts: now };
        }

        setRmsDb(Number(currentRmsDb.toFixed(1)));
        setPeakDb(Number(peakHoldRef.current.db.toFixed(1)));
        setMicLevelPct(Math.max(0, Math.min(100, Math.round(((currentRmsDb + 60) / 60) * 100))));

        const canvas = canvasRef.current;
        if (canvas) {
          const canvasCtx = canvas.getContext("2d");
          if (canvasCtx) {
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

            const usableBins = Math.floor(freqLength * 0.75);
            const barWidth = canvas.width / usableBins;
            let x = 0;

            for (let i = 0; i < usableBins; i++) {
              const barHeight = (freqData[i] / 255) * canvas.height;
              canvasCtx.fillStyle =
                freqData[i] > 235 ? "#ef4444" : freqData[i] > 205 ? "#f59e0b" : "#10b981";
              canvasCtx.fillRect(
                x,
                canvas.height - barHeight,
                Math.max(1.5, barWidth - 2),
                barHeight
              );
              x += barWidth;
            }
          }
        }

        animFrameRef.current = requestAnimationFrame(drawVisualizer);
      };

      drawVisualizer();
    } catch {
      setMicError(
        "Permissão negada ou nenhum microfone encontrado. Verifique as permissões de áudio do navegador."
      );
    }
  };

  const recordLoopbackSample = () => {
    if (!micStreamRef.current || isRecording) return;

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(micStreamRef.current);

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "audio/webm" });
      setRecordedUrl(URL.createObjectURL(blob));
      setIsRecording(false);
    };

    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);

    recordTimeoutRef.current = window.setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, 5000);
  };

  const isBusy = activeChannel !== "none" || isMicActive;

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="space-y-1">
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
          <Volume2 className="size-7 shrink-0 text-primary" />
          Diagnóstico de Áudio &amp; Microfone
        </h1>
        <p className="text-sm text-on-surface-variant">
          Valide canais estéreo (Esquerda/Direita), polaridade de fase, varredura de frequência e captação do microfone em dBFS.
        </p>
      </div>

      {/* Barra superior minimalista: Dispositivos detectados + Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-on-surface-variant">
          <span>
            Saídas: <strong className="font-semibold text-on-surface">{outputDevices.length}</strong>
          </span>
          <span className="text-outline">•</span>
          <span>
            Entradas: <strong className="font-semibold text-on-surface">{inputDevices.length}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
          <span
            className={`size-2 rounded-full bg-primary ${isBusy ? "animate-pulse" : ""}`}
          />
          <span className="font-semibold text-primary">
            {activeChannel !== "none"
              ? "Reproduzindo"
              : isMicActive
              ? "Capturando"
              : "Pronto"}
          </span>
        </div>
      </div>

      {/* Grid Principal 2 Colunas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* COLUNA 1: SAÍDA ESTÉREO */}
        <div className="flex flex-col justify-between space-y-4 rounded-md border border-outline-variant bg-surface-container p-4 sm:p-5">
          <div className="space-y-4">
            {/* Cabeçalho do Card */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="grid size-8 place-items-center rounded border border-outline bg-surface text-primary">
                  <Volume2 className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">Saída Estéreo</h2>
                  <p className="text-xs text-on-surface-variant">Alto-falantes, fones e fase</p>
                </div>
              </div>

              {activeChannel !== "none" && (
                <button
                  type="button"
                  onClick={stopTone}
                  className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary cursor-pointer"
                >
                  <VolumeX className="size-3.5 text-primary" />
                  Parar
                </button>
              )}
            </div>

            {/* Seletor de Saída */}
            {outputDevices.length > 0 && (
              <select
                value={selectedOutputId}
                onChange={(e) => {
                  setSelectedOutputId(e.target.value);
                  if (activeChannel !== "none") stopTone();
                }}
                aria-label="Dispositivo de saída de áudio"
                className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              >
                {outputDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Saída de Áudio #${i + 1}`}
                  </option>
                ))}
              </select>
            )}

            {/* Canais L / L+R / R */}
            <div>
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Canais Estéreo
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {STEREO_CHANNELS.map((ch) => {
                  const active = activeChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => playTone(ch.id)}
                      className={`rounded-md border p-3 text-center transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary text-surface"
                          : "border-outline bg-surface text-on-surface hover:border-primary"
                      }`}
                    >
                      <span className="block font-mono text-base font-bold">{ch.code}</span>
                      <span
                        className={`mt-0.5 block text-[11px] ${
                          active ? "text-surface/85" : "text-on-surface-variant"
                        }`}
                      >
                        {ch.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Testes Acústicos Especiais */}
            <div>
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Diagnóstico Acústico
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SPECIAL_TESTS.map((item) => {
                  const active = activeChannel === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => playTone(item.id)}
                      className={`rounded border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-outline bg-surface text-on-surface-variant hover:border-primary hover:text-on-surface"
                      }`}
                    >
                      {item.id === "sweep" && sweepLiveFreq !== null
                        ? `${sweepLiveFreq} Hz`
                        : item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Controles de Frequência e Volume */}
          <div className="space-y-3.5 rounded-md border border-outline-variant bg-surface p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-variant">
                  Frequência
                </span>
                <span className="font-mono font-semibold text-primary">
                  {sweepLiveFreq !== null ? `${sweepLiveFreq} Hz` : `${frequency} Hz`}
                </span>
              </div>

              <input
                type="range"
                min="40"
                max="14000"
                step="10"
                value={sweepLiveFreq ?? frequency}
                onChange={(e) => handleFrequencyChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />

              <div className="grid grid-cols-3 gap-1.5 pt-1 sm:grid-cols-6">
                {FREQ_PRESETS.map((p) => {
                  const active = frequency === p.value && activeChannel !== "sweep";
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => handleFrequencyChange(p.value)}
                      className={`rounded border py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary text-surface"
                          : "border-outline bg-surface-container text-on-surface-variant hover:border-primary hover:text-on-surface"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-outline-variant pt-3">
              <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-variant">
                Volume
              </span>
              <input
                type="range"
                min="0.05"
                max="0.85"
                step="0.05"
                value={masterVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
              <span className="w-10 text-right font-mono text-xs font-semibold text-on-surface">
                {Math.round(masterVolume * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* COLUNA 2: ENTRADA DE MICROFONE */}
        <div className="flex flex-col justify-between space-y-4 rounded-md border border-outline-variant bg-surface-container p-4 sm:p-5">
          <div className="space-y-4">
            {/* Cabeçalho do Card */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="grid size-8 place-items-center rounded border border-outline bg-surface text-primary">
                  <Mic className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">Entrada de Microfone</h2>
                  <p className="text-xs text-on-surface-variant">Captação bruta e espectro FFT</p>
                </div>
              </div>

              {sampleRate > 0 && (
                <span className="rounded border border-outline bg-surface px-2.5 py-1 font-mono text-[11px] text-on-surface-variant">
                  {(sampleRate / 1000).toFixed(1)} kHz
                </span>
              )}
            </div>

            {/* Seletor de Microfone */}
            {inputDevices.length > 0 && (
              <select
                value={selectedInputId}
                onChange={(e) => {
                  setSelectedInputId(e.target.value);
                  if (isMicActive) startMic(e.target.value);
                }}
                aria-label="Dispositivo de entrada de microfone"
                className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              >
                {inputDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Microfone #${i + 1}`}
                  </option>
                ))}
              </select>
            )}

            {micError && (
              <div className="flex items-center gap-2 rounded-md border border-red-500/50 bg-surface px-3 py-2.5 text-xs text-red-400">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{micError}</span>
              </div>
            )}

            {/* Espectro FFT em Tempo Real */}
            <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface">
              <canvas ref={canvasRef} width={480} height={144} className="block h-full w-full" />
              {!isMicActive && (
                <span className="absolute font-mono text-xs text-on-surface-variant">
                  Espectro inativo
                </span>
              )}
            </div>

            {/* Medidores dBFS */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-outline-variant bg-surface p-3">
                  <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                    Nível RMS
                  </span>
                  <span className="mt-1 block font-mono text-sm font-semibold text-on-surface">
                    {isMicActive ? `${rmsDb} dBFS` : "--"}
                  </span>
                </div>

                <div className="rounded-md border border-outline-variant bg-surface p-3">
                  <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                    Pico (Hold)
                  </span>
                  <span
                    className={`mt-1 block font-mono text-sm font-semibold ${
                      isMicActive && peakDb > -2 ? "text-red-400" : "text-primary"
                    }`}
                  >
                    {isMicActive ? `${peakDb} dBFS` : "--"}
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-outline-variant">
                <div
                  style={{ width: `${micLevelPct}%` }}
                  className={`h-full rounded-full transition-[width] duration-75 ${
                    peakDb > -2 ? "bg-red-500" : "bg-primary"
                  }`}
                />
              </div>
            </div>

            {/* Gravador Loopback Rápido (5s) */}
            {isMicActive && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-outline-variant bg-surface p-3">
                <button
                  type="button"
                  onClick={recordLoopbackSample}
                  disabled={isRecording}
                  className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isRecording
                      ? "animate-pulse border-red-500 bg-red-500 text-white"
                      : "border-outline bg-surface-container text-on-surface hover:border-primary"
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="size-3 fill-current" />
                      Gravando 5s...
                    </>
                  ) : (
                    <>
                      <Radio className="size-3.5 text-primary" />
                      Gravar 5s
                    </>
                  )}
                </button>

                {recordedUrl && (
                  <div className="flex min-w-[180px] flex-1 items-center gap-2">
                    <audio src={recordedUrl} controls className="h-8 w-full" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(recordedUrl);
                        setRecordedUrl(null);
                      }}
                      title="Descartar gravação"
                      className="rounded border border-outline bg-surface-container p-1.5 text-on-surface-variant transition-colors hover:border-primary hover:text-on-surface cursor-pointer"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Botão Principal do Microfone */}
          <button
            type="button"
            onClick={isMicActive ? stopMic : () => startMic()}
            className={`inline-flex w-full items-center justify-center gap-2 rounded border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
              isMicActive
                ? "border-outline bg-surface text-on-surface hover:border-primary"
                : "border-primary bg-primary text-surface hover:bg-on-primary-container"
            }`}
          >
            {isMicActive ? (
              <>
                <MicOff className="size-4 text-primary" />
                Parar Captura
              </>
            ) : (
              <>
                <Play className="size-4" />
                Iniciar Microfone
              </>
            )}
          </button>
        </div>
      </div>
      <GuidedStep readings={[
        { id: "audio", label: "Saída de áudio", evidence: testedChannels.length ? `Sinais reproduzidos: ${testedChannels.join(", ")}` : "" },
        { id: "mic", label: "Microfone", retainLast: true, evidence: micError || (isMicActive && sampleRate ? `${sampleRate} Hz · Pico observado: ${peakDb} dB` : "") },
      ]} />
    </div>
  );
}