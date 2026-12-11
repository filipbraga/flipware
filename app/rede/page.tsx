"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import { AlertTriangle, RotateCcw, Square, Wifi, WifiOff } from "lucide-react";

type TestPhase = "idle" | "ping" | "download" | "upload" | "perda" | "done";

interface SpeedMetrics {
  current: number | null;
  max: number | null;
  final: number | null;
}

interface PingMetrics {
  current: number | null;
  final: number | null;
  loaded: number | null;
}

const GAUGE_TICKS = [0, 5, 10, 50, 100, 250, 500, 750, 1000] as const;

const PHASE_PILLS: { id: Exclude<TestPhase, "idle" | "done">; label: string }[] = [
  { id: "ping", label: "Ping" },
  { id: "jitter", label: "Jitter" } as never, // tratado visualmente junto ao ping
  { id: "download", label: "Download" },
  { id: "upload", label: "Upload" },
  { id: "perda", label: "Perda" },
];

const PIPELINE_STEPS = [
  { id: "ping", label: "Ping" },
  { id: "jitter", label: "Jitter" },
  { id: "download", label: "Download" },
  { id: "upload", label: "Upload" },
  { id: "perda", label: "Perda" },
] as const;

// Converte Mbps para proporção (0..1) respeitando a escala não linear do velocímetro
function mbpsToGaugeRatio(mbps: number): number {
  if (mbps <= 0) return 0;
  if (mbps >= 1000) return 1;

  for (let i = 0; i < GAUGE_TICKS.length - 1; i++) {
    const start = GAUGE_TICKS[i];
    const end = GAUGE_TICKS[i + 1];
    if (mbps >= start && mbps <= end) {
      const localFraction = (mbps - start) / (end - start);
      return (i + localFraction) / (GAUGE_TICKS.length - 1);
    }
  }
  return 1;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export default function TesteRede() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [payloadMB, setPayloadMB] = useState<number>(25);

  const [phase, setPhase] = useState<TestPhase>("idle");
  const [activeSubStep, setActiveSubStep] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());

  const [gaugeValue, setGaugeValue] = useState<number>(0);
  const [gaugeRatio, setGaugeRatio] = useState<number>(0);

  const [download, setDownload] = useState<SpeedMetrics>({
    current: null,
    max: null,
    final: null,
  });
  const [upload, setUpload] = useState<SpeedMetrics>({
    current: null,
    max: null,
    final: null,
  });
  const [ping, setPing] = useState<PingMetrics>({
    current: null,
    final: null,
    loaded: null,
  });
  const [jitter, setJitter] = useState<number | null>(null);
  const [packetLoss, setPacketLoss] = useState<{
    pct: number | null;
    failed: number;
    sent: number;
  }>({
    pct: null,
    failed: 0,
    sent: 0,
  });

  const [ispName, setIspName] = useState<string | null>(null);
  const [ispDetail, setIspDetail] = useState<string>("Detectado a partir da sua conexão");
  const [errorMsg, setErrorMsg] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);

  const stopTest = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setPhase("idle");
    setActiveSubStep(null);
    setGaugeRatio(0);
    setGaugeValue(0);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const syncOnlineStatus = () => setIsOnline(navigator.onLine);
    syncOnlineStatus();

    window.addEventListener("online", syncOnlineStatus);
    window.addEventListener("offline", syncOnlineStatus);

    // Detecta provedor (ISP) e cidade via metadados públicos da Cloudflare
    fetch("https://speed.cloudflare.com/meta", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { asOrganization?: string; city?: string; country?: string } | null) => {
        if (cancelled || !data) return;
        if (data.asOrganization) {
          setIspName(data.asOrganization);
          const loc = [data.city, data.country].filter(Boolean).join(", ");
          if (loc) setIspDetail(loc);
        }
      })
      .catch(() => {
        if (cancelled) return;
        const nav = navigator as Navigator & {
          connection?: { effectiveType?: string };
        };
        if (nav.connection?.effectiveType) {
          setIspName(`Conexão ${nav.connection.effectiveType.toUpperCase()}`);
        }
      });

    return () => {
      cancelled = true;
      stopTest();
      window.removeEventListener("online", syncOnlineStatus);
      window.removeEventListener("offline", syncOnlineStatus);
    };
  }, [stopTest]);

  const runFullSpeedTest = async () => {
    if (phase !== "idle" && phase !== "done") return;

    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    // Reseta métricas anteriores
    setErrorMsg("");
    setCompletedSteps(new Set());
    setDownload({ current: null, max: null, final: null });
    setUpload({ current: null, max: null, final: null });
    setPing({ current: null, final: null, loaded: null });
    setJitter(null);
    setPacketLoss({ pct: null, failed: 0, sent: 0 });
    setGaugeValue(0);
    setGaugeRatio(0);

    try {
      // =========================================================
      // ETAPA 1: PING, JITTER E PERDA DE PACOTES (16 amostras)
      // =========================================================
      setPhase("ping");
      setActiveSubStep("ping");

      const totalPings = 16;
      const samples: number[] = [];
      let failedPings = 0;

      for (let i = 0; i < totalPings; i++) {
        if (signal.aborted) return;

        if (i === Math.floor(totalPings / 2)) {
          setCompletedSteps((prev) => new Set(prev).add("ping"));
          setActiveSubStep("jitter");
        }

        const pingTimeout = window.setTimeout(() => controller.abort(), 4000);
        const t0 = performance.now();

        try {
          await fetch(`https://speed.cloudflare.com/__down?bytes=0&p=${i}&t=${Date.now()}`, {
            mode: "cors",
            cache: "no-store",
            signal,
          });
          window.clearTimeout(pingTimeout);

          const rtt = Math.max(1, Math.round(performance.now() - t0));
          samples.push(rtt);

          const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
          setPing({ current: rtt, final: avg, loaded: null });
          setGaugeValue(rtt);
          setGaugeRatio(Math.min(1, (i + 1) / totalPings));

          if (samples.length > 1) {
            let diffSum = 0;
            for (let j = 1; j < samples.length; j++) {
              diffSum += Math.abs(samples[j] - samples[j - 1]);
            }
            setJitter(Math.round(diffSum / (samples.length - 1)));
          }
        } catch (err) {
          window.clearTimeout(pingTimeout);
          if (signal.aborted) return;
          failedPings += 1;
        }

        const sentNow = i + 1;
        setPacketLoss({
          pct: Math.round((failedPings / sentNow) * 100),
          failed: failedPings,
          sent: sentNow,
        });

        await new Promise((r) => setTimeout(r, 70));
      }

      setCompletedSteps((prev) => {
        const next = new Set(prev);
        next.add("ping");
        next.add("jitter");
        return next;
      });

      // =========================================================
      // ETAPA 2: DOWNLOAD + PING SOB CARGA (BUFFERBLOAT)
      // =========================================================
      setPhase("download");
      setActiveSubStep("download");
      setGaugeValue(0);
      setGaugeRatio(0);

      const totalDownloadBytes = payloadMB * 1024 * 1024;
      const dlResponse = await fetch(
        `https://speed.cloudflare.com/__down?bytes=${totalDownloadBytes}&t=${Date.now()}`,
        { cache: "no-store", signal }
      );

      if (!dlResponse.body) throw new Error("Stream de download indisponível");

      const reader = dlResponse.body.getReader();
      let receivedBytes = 0;
      let maxDl = 0;
      let lastDl = 0;
      const dlStart = performance.now();

      // Dispara ping paralelo no meio do download para medir latência sob carga
      const loadedPingPromise = (async () => {
        await new Promise((r) => setTimeout(r, 450));
        if (signal.aborted) return null;
        const pStart = performance.now();
        try {
          await fetch(`https://speed.cloudflare.com/__down?bytes=0&load=${Date.now()}`, {
            cache: "no-store",
            signal,
          });
          return Math.round(performance.now() - pStart);
        } catch {
          return null;
        }
      })();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          const elapsedSec = (performance.now() - dlStart) / 1000;

          if (elapsedSec > 0.12) {
            const mbps = Number(((receivedBytes * 8) / (elapsedSec * 1_000_000)).toFixed(1));
            lastDl = mbps;
            if (mbps > maxDl) maxDl = mbps;

            setDownload({ current: mbps, max: maxDl, final: null });
            setGaugeValue(mbps);
            setGaugeRatio(mbpsToGaugeRatio(mbps));
          }
        }
      }

      const finalDl =
        lastDl ||
        Number(
          ((receivedBytes * 8) / (Math.max(0.1, (performance.now() - dlStart) / 1000) * 1_000_000)).toFixed(1)
        );
      setDownload({ current: finalDl, max: Math.max(maxDl, finalDl), final: finalDl });

      const loadedRtt = await loadedPingPromise;
      if (loadedRtt !== null) {
        setPing((prev) => ({ ...prev, loaded: loadedRtt }));
      }

      setCompletedSteps((prev) => new Set(prev).add("download"));

      // =========================================================
      // ETAPA 3: UPLOAD
      // =========================================================
      setPhase("upload");
      setActiveSubStep("upload");
      setGaugeValue(0);
      setGaugeRatio(0);

      const uploadChunkBytes = 4 * 1024 * 1024;
      const uploadIterations = Math.max(2, Math.round(payloadMB / 8));
      const uploadPayload = new Uint8Array(uploadChunkBytes);

      let uploadedBytes = 0;
      let maxUl = 0;
      let lastUl = 0;
      const ulStart = performance.now();

      for (let i = 0; i < uploadIterations; i++) {
        if (signal.aborted) return;

        await fetch(`https://speed.cloudflare.com/__up?t=${Date.now()}-${i}`, {
          method: "POST",
          body: uploadPayload,
          cache: "no-store",
          signal,
        });

        uploadedBytes += uploadChunkBytes;
        const elapsedSec = Math.max(0.05, (performance.now() - ulStart) / 1000);
        const mbps = Number(((uploadedBytes * 8) / (elapsedSec * 1_000_000)).toFixed(1));
        lastUl = mbps;
        if (mbps > maxUl) maxUl = mbps;

        setUpload({ current: mbps, max: maxUl, final: null });
        setGaugeValue(mbps);
        setGaugeRatio(mbpsToGaugeRatio(mbps));
      }

      setUpload({ current: lastUl, max: Math.max(maxUl, lastUl), final: lastUl });
      setCompletedSteps((prev) => {
        const next = new Set(prev);
        next.add("upload");
        next.add("perda");
        return next;
      });

      // Finaliza exibindo a taxa final de Download no velocímetro
      setPhase("done");
      setActiveSubStep(null);
      setGaugeValue(finalDl);
      setGaugeRatio(mbpsToGaugeRatio(finalDl));
    } catch {
      if (!signal.aborted) {
        setErrorMsg(
          "Não foi possível concluir o teste. Verifique a conexão com a internet ou bloqueios de rede."
        );
        setPhase("idle");
        setActiveSubStep(null);
        setGaugeRatio(0);
      }
    } finally {
      abortRef.current = null;
    }
  };

  // Geometria do Velocímetro SVG (270 graus: 135° até 405°)
  const cx = 160;
  const cy = 155;
  const radius = 118;
  const startAngle = 135;
  const totalSweep = 270;
  const endAngle = startAngle + totalSweep;
  const currentAngle = startAngle + totalSweep * Math.min(1, Math.max(0, gaugeRatio));

  const trackArcPath = describeArc(cx, cy, radius, startAngle, endAngle);
  const progressArcPath =
    gaugeRatio > 0.004 ? describeArc(cx, cy, radius, startAngle, currentAngle) : "";

  const isRunning = phase !== "idle" && phase !== "done";

  const linkDiagnosis =
    download.final !== null && download.final >= 82 && download.final <= 98
      ? "Atenção: Taxa próxima de 95 Mbps — verifique se o cabo ou porta está negociando em Fast Ethernet (100 Mbps) em vez de Gigabit (1000 Mbps)."
      : null;

  return (
    <div className="space-y-4">
      {/* Barra superior discreta: Estado da Rede + Tamanho do Pacote */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-on-surface-variant">
          {isOnline ? (
            <Wifi className="size-4 text-primary" />
          ) : (
            <WifiOff className="size-4 text-red-400" />
          )}
          <span>Interface:</span>
          <strong className="font-semibold text-on-surface">
            {isOnline ? "Conectado" : "Sem Rede (Offline)"}
          </strong>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded border border-outline bg-surface p-0.5">
            {[15, 25, 50].map((mb) => (
              <button
                key={mb}
                type="button"
                disabled={isRunning}
                onClick={() => setPayloadMB(mb)}
                className={`rounded px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  payloadMB === mb
                    ? "bg-primary text-surface"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {mb} MB
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
            <span
              className={`size-2 rounded-full ${
                isOnline ? "bg-primary" : "bg-red-400"
              } ${isRunning ? "animate-pulse" : ""}`}
            />
            <span className={isOnline ? "font-semibold text-primary" : "font-semibold text-red-400"}>
              {isRunning ? "Medindo" : phase === "done" ? "Concluído" : "Pronto"}
            </span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-md border border-red-500/50 bg-surface-container px-4 py-3 text-xs text-red-400">
          <AlertTriangle className="size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Container Principal: Velocímetro à esquerda + Grade 2x3 à direita */}
      <div className="rounded-md border border-outline-variant bg-surface-container p-5 sm:p-7">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[360px_1fr]">
          {/* Coluna Esquerda: Velocímetro + Pílulas de Etapa */}
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-[320px]">
              <svg viewBox="0 0 320 275" className="h-auto w-full select-none overflow-visible">
                {/* Trilho de fundo do arco */}
                <path
                  d={trackArcPath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={22}
                  strokeLinecap="butt"
                  className="text-outline"
                />

                {/* Arco ativo em verde-menta (primary) */}
                {progressArcPath && (
                  <path
                    d={progressArcPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={22}
                    strokeLinecap="butt"
                    className="text-primary transition-all duration-150"
                  />
                )}

                {/* Marcações numéricas internas (0 a 1000) */}
                {GAUGE_TICKS.map((tick, index) => {
                  const tickRatio = index / (GAUGE_TICKS.length - 1);
                  const angle = startAngle + totalSweep * tickRatio;
                  const pos = polarToCartesian(cx, cy, radius - 31, angle);
                  const isPassed = gaugeRatio > 0 && gaugeRatio >= tickRatio - 0.01;

                  return (
                    <text
                      key={tick}
                      x={pos.x}
                      y={pos.y}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className={`font-mono text-[11px] font-semibold transition-colors ${
                        isPassed ? "fill-primary" : "fill-on-surface-variant"
                      }`}
                    >
                      {tick}
                    </text>
                  );
                })}
              </svg>

              {/* Botão / Leitura Central do Velocímetro */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-3">
                {phase === "idle" ? (
                  <button
                    type="button"
                    onClick={runFullSpeedTest}
                    className="rounded px-5 py-2 text-2xl font-bold tracking-wider text-on-surface transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer sm:text-3xl"
                  >
                    INICIAR
                  </button>
                ) : isRunning ? (
                  <div className="flex flex-col items-center text-center">
                    <span className="font-mono text-3xl font-bold tracking-tight text-primary sm:text-4xl">
                      {gaugeValue}
                    </span>
                    <span className="mt-0.5 font-mono text-[11px] uppercase tracking-widest text-on-surface-variant">
                      {phase === "ping" ? "ms" : "Mbps"}
                    </span>
                    <button
                      type="button"
                      onClick={stopTest}
                      className="mt-3 inline-flex items-center gap-1 rounded border border-outline bg-surface px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant transition-colors hover:border-primary hover:text-on-surface cursor-pointer"
                    >
                      <Square className="size-2.5 fill-current text-primary" /> Parar
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center">
                    <span className="font-mono text-3xl font-bold tracking-tight text-primary sm:text-4xl">
                      {download.final ?? 0}
                    </span>
                    <span className="mt-0.5 font-mono text-[11px] uppercase tracking-widest text-on-surface-variant">
                      Mbps
                    </span>
                    <button
                      type="button"
                      onClick={runFullSpeedTest}
                      className="mt-3 inline-flex items-center gap-1.5 rounded border border-primary bg-primary px-3 py-1 text-[11px] font-semibold text-surface transition-colors hover:bg-on-primary-container cursor-pointer"
                    >
                      <RotateCcw className="size-3" /> Repetir
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Pílulas de Etapa abaixo do Velocímetro */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {PIPELINE_STEPS.map((step) => {
                const isActive = activeSubStep === step.id;
                const isDone = completedSteps.has(step.id);

                return (
                  <span
                    key={step.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : isDone
                        ? "border-outline bg-surface text-on-surface"
                        : "border-outline-variant bg-surface text-on-surface-variant"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        isActive
                          ? "animate-pulse bg-primary"
                          : isDone
                          ? "bg-primary"
                          : "bg-on-surface-variant/50"
                      }`}
                    />
                    {step.label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Coluna Direita: Grade 2x3 de Cartões */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* 1. DOWNLOAD */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Download
              </span>
              <div className="my-1.5 font-mono text-2xl font-bold text-primary">
                {download.final !== null
                  ? `${download.final} Mbps`
                  : download.current !== null
                  ? `${download.current} Mbps`
                  : "--"}
              </div>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Atual {download.current !== null ? `${download.current}` : "--"} · Máximo{" "}
                {download.max !== null ? `${download.max}` : "--"} · Final{" "}
                {download.final !== null ? `${download.final}` : "--"}
              </span>
            </div>

            {/* 2. UPLOAD */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Upload
              </span>
              <div className="my-1.5 font-mono text-2xl font-bold text-primary">
                {upload.final !== null
                  ? `${upload.final} Mbps`
                  : upload.current !== null
                  ? `${upload.current} Mbps`
                  : "--"}
              </div>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Atual {upload.current !== null ? `${upload.current}` : "--"} · Máximo{" "}
                {upload.max !== null ? `${upload.max}` : "--"} · Final{" "}
                {upload.final !== null ? `${upload.final}` : "--"}
              </span>
            </div>

            {/* 3. PING */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Ping
              </span>
              <div className="my-1.5 font-mono text-2xl font-bold text-primary">
                {ping.final !== null ? `${ping.final} ms` : "--"}
              </div>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Atual {ping.current !== null ? `${ping.current}ms` : "--"} · Final{" "}
                {ping.final !== null ? `${ping.final}ms` : "--"}
                {ping.loaded !== null ? ` · Carga ${ping.loaded}ms` : ""}
              </span>
            </div>

            {/* 4. JITTER */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Jitter
              </span>
              <div className="my-1.5 font-mono text-2xl font-bold text-primary">
                {jitter !== null ? `${jitter} ms` : "--"}
              </div>
              <span className="text-[11px] text-on-surface-variant">
                Variação média entre pings
              </span>
            </div>

            {/* 5. PERDA DE PACOTES */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                Perda de Pacotes
              </span>
              <div
                className={`my-1.5 font-mono text-2xl font-bold ${
                  packetLoss.pct !== null && packetLoss.pct > 0 ? "text-red-400" : "text-primary"
                }`}
              >
                {packetLoss.pct !== null ? `${packetLoss.pct}%` : "--"}
              </div>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Falhou / Enviado:{" "}
                {packetLoss.sent > 0 ? `${packetLoss.failed} / ${packetLoss.sent}` : "--"}
              </span>
            </div>

            {/* 6. ISP */}
            <div className="flex min-h-[104px] flex-col justify-between rounded-md border border-outline-variant bg-surface p-4">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                ISP
              </span>
              <div className="my-1.5 truncate font-mono text-lg font-bold text-primary">
                {ispName ?? "--"}
              </div>
              <span className="truncate text-[11px] text-on-surface-variant">{ispDetail}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnóstico automático de negociação Fast Ethernet (100 Mbps) */}
      {linkDiagnosis && (
        <div className="rounded-md border border-amber-500/50 bg-surface-container px-4 py-3 text-xs text-amber-400">
          {linkDiagnosis}
        </div>
      )}
      <GuidedStep busy={phase !== "idle" && phase !== "done"} readings={[
        { id: "rede", label: "Rede", evidence: [errorMsg, ping.final !== null && `Ping: ${ping.final} ms`, jitter !== null && `Jitter: ${jitter} ms`, download.final !== null && `Download: ${download.final} Mbps`, upload.final !== null && `Upload: ${upload.final} Mbps`, packetLoss.pct !== null && `Perda: ${packetLoss.pct}%`].filter(Boolean).join(" · ") },
      ]} />
    </div>
  );
}