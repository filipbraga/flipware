"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Camera,
  RefreshCw,
  FlipHorizontal,
  Download,
  Grid3X3,
  Focus,
  Sun,
  Gauge,
  ZoomIn,
  AlertTriangle,
} from "lucide-react";

type ResolutionPreset = "auto" | "4k" | "1080p" | "720p" | "480p";

const RESOLUTION_PRESETS: {
  id: ResolutionPreset;
  label: string;
  width: number;
  height: number;
}[] = [
  { id: "auto", label: "Máxima (Auto)", width: 1920, height: 1080 },
  { id: "4k", label: "4K (2160p)", width: 3840, height: 2160 },
  { id: "1080p", label: "Full HD (1080p)", width: 1920, height: 1080 },
  { id: "720p", label: "HD (720p)", width: 1280, height: 720 },
  { id: "480p", label: "SD (480p)", width: 640, height: 480 },
];

export default function TesteWebcam() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [preset, setPreset] = useState<ResolutionPreset>("auto");
  const [isActive, setIsActive] = useState<boolean>(false);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [error, setError] = useState<string>("");

  // Telemetria real do stream de vídeo
  const [resolution, setResolution] = useState<string>("-");
  const [aspectInfo, setAspectInfo] = useState<string>("");
  const [nominalFps, setNominalFps] = useState<number>(0);
  const [measuredFps, setMeasuredFps] = useState<number>(0);
  const [sharpnessScore, setSharpnessScore] = useState<number>(0);
  const [brightnessPct, setBrightnessPct] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setResolution("-");
    setAspectInfo("");
    setNominalFps(0);
    setMeasuredFps(0);
    setSharpnessScore(0);
    setBrightnessPct(0);
  }, []);

  const refreshDeviceList = useCallback(async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === "videoinput");
      setDevices(cams);
      setSelectedDeviceId((prev) => {
        if (prev && cams.some((c) => c.deviceId === prev)) return prev;
        return cams[0]?.deviceId || "";
      });
    } catch {}
  }, []);

  useEffect(() => {
    refreshDeviceList();
    navigator.mediaDevices?.addEventListener("devicechange", refreshDeviceList);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", refreshDeviceList);
      stopCamera();
    };
  }, [refreshDeviceList, stopCamera]);

  const startCamera = async (
    deviceIdOverride?: string,
    presetOverride?: ResolutionPreset
  ) => {
    stopCamera();
    setError("");
    const targetId = deviceIdOverride ?? selectedDeviceId;
    const targetPreset = presetOverride ?? preset;
    const presetConfig =
      RESOLUTION_PRESETS.find((p) => p.id === targetPreset) || RESOLUTION_PRESETS[0];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: targetId ? { exact: targetId } : undefined,
          width: { ideal: presetConfig.width },
          height: { ideal: presetConfig.height },
        },
        audio: false,
      });

      await refreshDeviceList();

      const videoTrack = stream.getVideoTracks()[0];
      const settings = videoTrack.getSettings();

      const w = settings.width || 0;
      const h = settings.height || 0;
      if (w > 0 && h > 0) {
        setResolution(`${w} × ${h}`);
        const mp = ((w * h) / 1_000_000).toFixed(2);
        const ratio = (w / h).toFixed(2);
        const ratioLabel =
          Math.abs(w / h - 16 / 9) < 0.05
            ? "16:9"
            : Math.abs(w / h - 4 / 3) < 0.05
            ? "4:3"
            : `${ratio}:1`;
        setAspectInfo(`${ratioLabel} • ${mp} MP`);
      } else {
        setResolution("Detectando...");
      }

      setNominalFps(settings.frameRate ? Math.round(settings.frameRate) : 30);

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setIsActive(true);
    } catch {
      setError(
        "Não foi possível acessar a webcam. Verifique as permissões do navegador ou se outro programa está usando a câmera."
      );
    }
  };

  // Medição de FPS real entregue pelo elemento <video>
  useEffect(() => {
    if (!isActive || !videoRef.current) return;
    const video = videoRef.current;

    let cancelled = false;
    let frames = 0;
    let lastTime = performance.now();
    let vfcId: number | null = null;
    let rafId: number | null = null;

    const onFrame = (now: number) => {
      if (cancelled) return;
      frames += 1;

      if (now - lastTime >= 1000) {
        const realFps = Math.round((frames * 1000) / (now - lastTime));
        setMeasuredFps(realFps);
        frames = 0;
        lastTime = now;
      }

      if ("requestVideoFrameCallback" in video) {
        vfcId = video.requestVideoFrameCallback(onFrame);
      } else {
        rafId = requestAnimationFrame(onFrame);
      }
    };

    if ("requestVideoFrameCallback" in video) {
      vfcId = video.requestVideoFrameCallback(onFrame);
    } else {
      rafId = requestAnimationFrame(onFrame);
    }

    return () => {
      cancelled = true;
      if (vfcId !== null && "cancelVideoFrameCallback" in video) {
        video.cancelVideoFrameCallback(vfcId);
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isActive]);

  // Análise periódica de nitidez (foco) e luminância média do quadro
  useEffect(() => {
    if (!isActive) return;

    if (!analysisCanvasRef.current) {
      analysisCanvasRef.current = document.createElement("canvas");
      analysisCanvasRef.current.width = 160;
      analysisCanvasRef.current.height = 90;
    }

    const interval = setInterval(() => {
      const video = videoRef.current;
      const canvas = analysisCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      // Atualiza resolução real caso tenha estabilizado após o primeiro frame
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setResolution(`${video.videoWidth} × ${video.videoHeight}`);
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.drawImage(video, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);

      let lumaSum = 0;
      let edgeEnergySum = 0;
      const totalPixels = w * h;

      // Converte para luminância e calcula variação entre vizinhos (gradiente de foco)
      const gray = new Float32Array(totalPixels);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        gray[p] = luma;
        lumaSum += luma;
      }

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const laplacian = Math.abs(
            4 * gray[idx] -
              gray[idx - 1] -
              gray[idx + 1] -
              gray[idx - w] -
              gray[idx + w]
          );
          edgeEnergySum += laplacian;
        }
      }

      const avgBrightness = Math.round((lumaSum / totalPixels / 255) * 100);
      const rawSharpness = edgeEnergySum / ((w - 2) * (h - 2));
      const normalizedSharpness = Math.min(100, Math.round((rawSharpness / 28) * 100));

      setBrightnessPct(avgBrightness);
      setSharpnessScore(normalizedSharpness);
    }, 300);

    return () => clearInterval(interval);
  }, [isActive]);

  const takeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !isActive) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (isMirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const link = document.createElement("a");
    link.download = `flipware-webcam-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const hasLowLightDrop =
    isActive && nominalFps >= 24 && measuredFps > 0 && measuredFps < nominalFps * 0.65;

  return (
    <div>
      {/* Cabeçalho */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
          <Camera className="w-7 h-7 text-emerald-400" />
          Diagnóstico de Webcam &amp; Vídeo
        </h1>
        <p className="text-slate-400 text-sm">
          Verifique foco, nitidez da lente, taxa de quadros real (FPS), exposição e resolução suportada pelo sensor.
        </p>
      </div>

      {/* Telemetria da Câmera */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Resolução Real</span>
            <Camera className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-mono font-bold text-emerald-400">{resolution}</div>
          <span className="text-[11px] text-slate-500">
            {aspectInfo || `${devices.length} câmera(s) detectada(s)`}
          </span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">FPS Real / Driver</span>
            <Gauge className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-mono font-bold text-sky-400">
            {isActive ? `${measuredFps || nominalFps} FPS` : "-"}
            {isActive && nominalFps > 0 && (
              <span className="text-xs text-slate-400 font-normal ml-1.5">
                (alvo {nominalFps})
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Queda no escuro indica auto-exposição longa
          </span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Índice de Nitidez</span>
            <Focus className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-xl font-mono font-bold text-purple-400">
            {isActive ? `${sharpnessScore}%` : "-"}
          </div>
          <span className="text-[11px] text-slate-500">
            {!isActive
              ? "Mede contraste de bordas e foco"
              : sharpnessScore >= 45
              ? "Foco nítido na cena"
              : "Cena suave ou lente fora de foco"}
          </span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Exposição / Luz</span>
            <Sun className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-mono font-bold text-amber-400">
            {isActive ? `${brightnessPct}%` : "-"}
          </div>
          <span className="text-[11px] text-slate-500">
            {!isActive
              ? "Luminância média do quadro"
              : brightnessPct < 20
              ? "Ambiente escuro (eleva ruído ISO)"
              : brightnessPct > 85
              ? "Exposição estourada"
              : "Exposição equilibrada"}
          </span>
        </div>
      </div>

      {/* Barra de Controles */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedDeviceId}
            onChange={(e) => {
              setSelectedDeviceId(e.target.value);
              if (isActive) startCamera(e.target.value, preset);
            }}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 min-w-[210px]"
          >
            {devices.length === 0 && <option value="">Câmera Padrão</option>}
            {devices.map((cam, idx) => (
              <option key={cam.deviceId || idx} value={cam.deviceId}>
                {cam.label || `Webcam #${idx + 1}`}
              </option>
            ))}
          </select>

          <select
            value={preset}
            onChange={(e) => {
              const nextPreset = e.target.value as ResolutionPreset;
              setPreset(nextPreset);
              if (isActive) startCamera(selectedDeviceId, nextPreset);
            }}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
          >
            {RESOLUTION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => (isActive ? stopCamera() : startCamera())}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
              isActive
                ? "bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40"
                : "bg-emerald-500 hover:bg-emerald-400 text-on-fill"
            }`}
          >
            <Camera className="w-4 h-4" />
            {isActive ? "Desligar Câmera" : "Iniciar Webcam"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setZoom((z) => (z >= 2.5 ? 1 : Number((z + 0.5).toFixed(1))))}
            disabled={!isActive}
            title="Amplia o centro para inspecionar foco e ruído do sensor"
            className={`px-3 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
              zoom > 1
                ? "bg-slate-800 border-sky-500/50 text-sky-300"
                : "bg-slate-950 border-slate-800 text-slate-400"
            }`}
          >
            <ZoomIn className="w-4 h-4" />
            Zoom {zoom.toFixed(1)}×
          </button>

          <button
            onClick={() => setShowGrid((prev) => !prev)}
            className={`px-3 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer ${
              showGrid
                ? "bg-slate-800 border-emerald-500/50 text-emerald-300"
                : "bg-slate-950 border-slate-800 text-slate-400"
            }`}
          >
            <Grid3X3 className="w-4 h-4" />
            Grade 3×3
          </button>

          <button
            onClick={() => setIsMirrored((prev) => !prev)}
            className={`px-3 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer ${
              isMirrored
                ? "bg-slate-800 border-emerald-500/50 text-emerald-300"
                : "bg-slate-950 border-slate-800 text-slate-400"
            }`}
          >
            <FlipHorizontal className="w-4 h-4" />
            Espelhar
          </button>

          <button
            onClick={takeSnapshot}
            disabled={!isActive}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs font-medium text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Salvar Foto
          </button>
        </div>
      </div>

      {hasLowLightDrop && (
        <div className="p-3.5 mb-5 bg-amber-950/50 border border-amber-800/70 text-amber-300 text-xs rounded-xl flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            A taxa real caiu para <strong>{measuredFps} FPS</strong> (abaixo dos {nominalFps} FPS nominais). Isso geralmente ocorre quando o sensor aumenta o tempo de exposição em ambientes pouco iluminados.
          </span>
        </div>
      )}

      {error && (
        <div className="p-4 mb-6 bg-red-950/60 border border-red-800 text-red-300 text-sm rounded-xl">
          {error}
        </div>
      )}

      {/* Visor de Vídeo */}
      <div className="relative bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden aspect-video max-h-[540px] mx-auto flex items-center justify-center shadow-2xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            transform: `${isMirrored ? "scaleX(-1)" : "scaleX(1)"} scale(${zoom})`,
          }}
          className={`w-full h-full object-contain transition-transform duration-150 ${
            isActive ? "block" : "hidden"
          }`}
        />

        {/* Sobreposição de Grade dos Terços e Mira Central */}
        {isActive && showGrid && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="w-full h-full grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-emerald-400/25" />
              ))}
            </div>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 border border-emerald-400/60 rounded-full" />
          </div>
        )}

        {!isActive && (
          <div className="text-center p-6">
            <RefreshCw className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">
              Clique em <strong>Iniciar Webcam</strong> acima para visualizar a imagem ao vivo.
            </p>
          </div>
        )}
      </div>
      <GuidedStep readings={[
        { id: "webcam", label: "Webcam", evidence: error || (isActive && measuredFps > 0 ? `${resolution} · ${measuredFps} FPS medidos · Brilho: ${brightnessPct}%` : isActive && resolution.includes("×") ? resolution : ""), retainLast: true },
      ]} />
    </div>
  );
}