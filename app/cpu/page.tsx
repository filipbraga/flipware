"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Play, Square, Flame } from "lucide-react";

type DurationOption = 15 | 30 | 60 | 0; // 0 = Ilimitado
type StressLevel = "baixo" | "medio" | "alto" | "extremo" | "ultra";
type TestStatus = "pronto" | "executando" | "concluido";

interface StressConfig {
  id: StressLevel;
  label: string;
  batchSize: number;
  yieldMs: number;
  useMessageChannel: boolean;
}

const DURATIONS: { value: DurationOption; label: string }[] = [
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 0, label: "Ilimitado" },
];

const STRESS_LEVELS: StressConfig[] = [
  { id: "baixo", label: "Baixo", batchSize: 350_000, yieldMs: 14, useMessageChannel: false },
  { id: "medio", label: "Médio", batchSize: 950_000, yieldMs: 4, useMessageChannel: false },
  { id: "alto", label: "Alto", batchSize: 1_800_000, yieldMs: 0, useMessageChannel: false },
  { id: "extremo", label: "Extremo", batchSize: 2_500_000, yieldMs: 0, useMessageChannel: true },
  { id: "ultra", label: "Ultra", batchSize: 4_500_000, yieldMs: 0, useMessageChannel: true },
];

const SCORE_GUIDE = [
  { threshold: "550+", label: "Lendário", highlight: true },
  { threshold: "320+", label: "Excepcional", highlight: true },
  { threshold: "180+", label: "Excelente", highlight: true },
  { threshold: "90+", label: "Bom", highlight: false },
  { threshold: "40+", label: "Razoável", highlight: false },
  { threshold: "< 40", label: "Fraco", highlight: false },
];

function getScoreRating(score: number): { label: string; isStrong: boolean } {
  if (score >= 550) return { label: "Lendário", isStrong: true };
  if (score >= 320) return { label: "Excepcional", isStrong: true };
  if (score >= 180) return { label: "Excelente", isStrong: true };
  if (score >= 90) return { label: "Bom", isStrong: false };
  if (score >= 40) return { label: "Razoável", isStrong: false };
  return { label: "Fraco", isStrong: false };
}

function formatTimer(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

// Leituras seguras do navegador sem divergência SSR/Cliente
const noopSubscribe = () => () => {};
const getLogicalCores = () => navigator.hardwareConcurrency || 8;
const getServerCores = () => 8;
const getPlatform = () => {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return nav.userAgentData?.platform || navigator.platform || "Desconhecido";
};
const getServerPlatform = () => "Detectando...";

export default function TesteCpu() {
  const logicalCores = useSyncExternalStore(noopSubscribe, getLogicalCores, getServerCores);
  const platformInfo = useSyncExternalStore(noopSubscribe, getPlatform, getServerPlatform);

  const [duration, setDuration] = useState<DurationOption>(30);
  const [stress, setStress] = useState<StressLevel>("medio");
  const [status, setStatus] = useState<TestStatus>("pronto");

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [currentOpsPerSec, setCurrentOpsPerSec] = useState<number>(0);
  const [avgOpsPerSec, setAvgOpsPerSec] = useState<number>(0);
  const [peakOpsPerSec, setPeakOpsPerSec] = useState<number>(0);
  const [totalOps, setTotalOps] = useState<number>(0);
  const [throttlingDropPct, setThrottlingDropPct] = useState<number>(0);
  const [threadOpsPerSec, setThreadOpsPerSec] = useState<number[]>([]);

  const workersRef = useRef<Worker[]>([]);
  const workerOpsRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const currentStress = STRESS_LEVELS.find((s) => s.id === stress) ?? STRESS_LEVELS[1];

  const cleanupWorkers = useCallback(() => {
    workersRef.current.forEach((w) => w.terminate());
    workersRef.current = [];
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cleanupWorkers, [cleanupWorkers]);

  const finishBenchmark = useCallback(() => {
    cleanupWorkers();
    setStatus("concluido");
  }, [cleanupWorkers]);

  const startCpuStress = () => {
    cleanupWorkers();

    const threadsCount = logicalCores;
    setStatus("executando");
    setElapsedSeconds(0);
    setCurrentOpsPerSec(0);
    setAvgOpsPerSec(0);
    setPeakOpsPerSec(0);
    setTotalOps(0);
    setThrottlingDropPct(0);
    setThreadOpsPerSec(new Array(threadsCount).fill(0));

    workerOpsRef.current = new Array(threadsCount).fill(0);

    const workerScript = `
      let running = false;
      let batchSize = 950000;
      let yieldMs = 4;
      let useChannel = false;
      const channel = new MessageChannel();

      function executeBatch() {
        if (!running) return;
        let acc = 1.0001;
        for (let i = 1; i <= batchSize; i++) {
          acc = (acc * 1.000001 + Math.sqrt(i)) % 9973.13;
        }
        self.postMessage(batchSize);
        if (useChannel) {
          channel.port2.postMessage(null);
        } else {
          setTimeout(executeBatch, yieldMs);
        }
      }

      channel.port1.onmessage = executeBatch;

      self.onmessage = function(e) {
        if (e.data === "stop") {
          running = false;
          return;
        }
        if (e.data && e.data.type === "start") {
          batchSize = e.data.batchSize;
          yieldMs = e.data.yieldMs;
          useChannel = e.data.useChannel;
          running = true;
          executeBatch();
        }
      };
    `;

    const blob = new Blob([workerScript], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);

    for (let t = 0; t < threadsCount; t++) {
      const worker = new Worker(url);
      const threadIdx = t;
      worker.onmessage = (e: MessageEvent<number>) => {
        workerOpsRef.current[threadIdx] += e.data;
      };
      worker.postMessage({
        type: "start",
        batchSize: currentStress.batchSize,
        yieldMs: currentStress.yieldMs,
        useChannel: currentStress.useMessageChannel,
      });
      workersRef.current.push(worker);
    }

    URL.revokeObjectURL(url);

    let secCounter = 0;
    let accumulatedOps = 0;
    let localPeak = 0;

    timerRef.current = setInterval(() => {
      secCounter += 1;

      const snapshotPerThread = [...workerOpsRef.current];
      workerOpsRef.current.fill(0);

      const opsThisSecond = snapshotPerThread.reduce((sum, val) => sum + val, 0);
      accumulatedOps += opsThisSecond;
      const meanOps = Math.round(accumulatedOps / secCounter);

      setElapsedSeconds(secCounter);
      setCurrentOpsPerSec(opsThisSecond);
      setAvgOpsPerSec(meanOps);
      setTotalOps(accumulatedOps);
      setThreadOpsPerSec(snapshotPerThread);

      if (secCounter >= 2 && opsThisSecond > localPeak) {
        localPeak = opsThisSecond;
        setPeakOpsPerSec(opsThisSecond);
      }

      if (localPeak > 0 && secCounter >= 3) {
        const drop = Math.max(0, Math.round(((localPeak - opsThisSecond) / localPeak) * 100));
        setThrottlingDropPct(drop);
      }

      if (duration > 0 && secCounter >= duration) {
        finishBenchmark();
      }
    }, 1000);
  };

  const handleReset = () => {
    cleanupWorkers();
    setStatus("pronto");
    setElapsedSeconds(0);
    setCurrentOpsPerSec(0);
    setAvgOpsPerSec(0);
    setPeakOpsPerSec(0);
    setTotalOps(0);
    setThrottlingDropPct(0);
    setThreadOpsPerSec([]);
  };

  const hasResults = status === "concluido" || (status === "executando" && totalOps > 0);
  const benchmarkScore = hasResults && avgOpsPerSec > 0 ? Math.round(avgOpsPerSec / 5085) : null;
  const scoreRating = benchmarkScore !== null ? getScoreRating(benchmarkScore) : null;

  const progressPct =
    status === "concluido"
      ? 100
      : status === "executando"
      ? duration > 0
        ? Math.min(100, (elapsedSeconds / duration) * 100)
        : ((elapsedSeconds % 10) / 10) * 100
      : 0;

  const timeDisplay =
    status === "pronto"
      ? duration === 0
        ? "∞"
        : `${duration}s`
      : status === "executando"
      ? duration > 0
        ? formatTimer(Math.max(0, duration - elapsedSeconds))
        : formatTimer(elapsedSeconds)
      : "0:00";

  const threadsDisplay =
    status === "pronto" ? "—" : status === "executando" ? String(logicalCores) : "0";

  const heroOps =
    status === "pronto"
      ? "--"
      : (status === "executando" ? currentOpsPerSec : avgOpsPerSec).toLocaleString("pt-BR");

  const maxThreadOps = Math.max(1, ...threadOpsPerSec);
  const threadRows = Array.from({ length: logicalCores }, (_, idx) => threadOpsPerSec[idx] ?? 0);

  const exportReport = (format: "json" | "txt") => {
    const payload = {
      data: new Date().toISOString(),
      plataforma: platformInfo,
      nucleosLogicos: logicalCores,
      duracaoSegundos: duration === 0 ? "Ilimitado" : duration,
      tempoExecutadoSegundos: elapsedSeconds,
      nivelEstresse: currentStress.label,
      pontuacao: benchmarkScore ?? 0,
      notaDesempenho: scoreRating?.label ?? "N/A",
      opsPorSegundoMedio: avgOpsPerSec,
      opsPicoPorSegundo: peakOpsPerSec,
      opsTotal: totalOps,
      quedaThrottlingPct: throttlingDropPct,
    };

    const content =
      format === "json"
        ? JSON.stringify(payload, null, 2)
        : [
            "=== RELATÓRIO DE BENCHMARK DE CPU ===",
            `Data: ${new Date().toLocaleString("pt-BR")}`,
            `Plataforma: ${payload.plataforma} | Núcleos Lógicos: ${payload.nucleosLogicos}`,
            `Duração: ${payload.duracaoSegundos} | Nível de Estresse: ${payload.nivelEstresse}`,
            `Pontuação do Benchmark: ${payload.pontuacao} (${payload.notaDesempenho})`,
            `Ops/Seg Médio: ${payload.opsPorSegundoMedio.toLocaleString("pt-BR")}`,
            `Ops Total: ${payload.opsTotal.toLocaleString("pt-BR")}`,
            `Queda por Throttling: ${payload.quedaThrottlingPct}%`,
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `benchmark-cpu-${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: Núcleos de CPU + Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-on-surface-variant">
          <span>Núcleos de CPU:</span>
          <strong className="font-semibold text-on-surface">{logicalCores}</strong>
          <span className="hidden text-outline sm:inline">•</span>
          <span className="hidden font-mono text-[11px] text-on-surface-variant sm:inline">
            {platformInfo}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
          <span
            className={`size-2 rounded-full bg-primary ${
              status === "executando" ? "animate-pulse" : ""
            }`}
          />
          <span className="font-semibold text-primary">
            {status === "executando" ? "Executando" : "Pronto"}
          </span>
        </div>
      </div>

      {/* Grid Principal: Painel Esquerdo + Barra Lateral Direita */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_285px]">
        {/* Coluna Esquerda */}
        <div className="space-y-3">
          <div className="rounded-md border border-outline-variant bg-surface-container p-4 sm:p-5">
            {/* Controles de Duração e Nível de Estresse */}
            <div className="flex flex-wrap items-end gap-5">
              <div>
                <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                  Duração
                </span>
                <div className="inline-flex rounded border border-outline bg-surface p-1">
                  {DURATIONS.map((item) => {
                    const active = duration === item.value;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        disabled={status === "executando"}
                        onClick={() => setDuration(item.value)}
                        className={`rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          active
                            ? "bg-primary text-surface"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-widest text-on-surface-variant">
                  Nível de Estresse
                </span>
                <div className="inline-flex flex-wrap rounded border border-outline bg-surface p-1">
                  {STRESS_LEVELS.map((item) => {
                    const active = stress === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={status === "executando"}
                        onClick={() => setStress(item.id)}
                        className={`rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          active
                            ? "bg-primary text-surface"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Linha de Contadores */}
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
                  {heroOps}
                </span>
                <span className="font-mono text-xs uppercase tracking-wider text-on-surface-variant">
                  Ops/Seg
                </span>
              </div>

              <div className="flex items-center gap-6 font-mono">
                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Ops Total
                  </span>
                  <span className="text-sm font-semibold text-on-surface">
                    {hasResults ? totalOps.toLocaleString("pt-BR") : "--"}
                  </span>
                </div>

                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Threads
                  </span>
                  <span className="text-sm font-semibold text-on-surface">{threadsDisplay}</span>
                </div>

                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Tempo
                  </span>
                  <span className="text-sm font-semibold text-on-surface">{timeDisplay}</span>
                </div>
              </div>
            </div>

            {/* Barra de Progresso */}
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-outline-variant">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-primary transition-[width] duration-300"
              />
            </div>

            {/* Área Central: Atividade das Threads + Overlay */}
            <div className="relative mt-4 min-h-[285px] overflow-hidden rounded-md border border-outline-variant bg-surface p-4">
              {/* Barras por Thread */}
              <div
                className={`space-y-2.5 transition-all duration-300 ${
                  status !== "executando" ? "opacity-20 blur-[2px] select-none" : "opacity-100"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-on-surface-variant">
                  <span>Atividade das Threads</span>
                  {status === "executando" && (
                    <span className="text-[10px] text-primary">
                      {logicalCores} Workers Ativos
                    </span>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {threadRows.map((ops, idx) => {
                    const barWidth =
                      status === "pronto"
                        ? 85
                        : status === "concluido"
                        ? 96
                        : Math.max(12, Math.min(100, Math.round((ops / maxThreadOps) * 100)));

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-[64px_1fr_76px] items-center gap-3 text-[11px]"
                      >
                        <span className="font-mono text-on-surface-variant">Thread {idx + 1}</span>
                        <div className="h-3 overflow-hidden rounded-sm bg-surface-container">
                          <div
                            style={{ width: `${barWidth}%` }}
                            className="h-full rounded-sm bg-primary/65 transition-all duration-300"
                          />
                        </div>
                        <span className="text-right font-mono text-[10px] text-on-surface-variant">
                          {status === "executando"
                            ? `${(ops / 1_000_000).toFixed(2)}M/s`
                            : status === "concluido"
                            ? "Concluído"
                            : "Inativo"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Botão para parar manualmente durante a execução */}
              {status === "executando" && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={finishBenchmark}
                    className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary cursor-pointer"
                  >
                    <Square className="size-3 fill-current text-primary" /> Parar Teste
                  </button>
                </div>
              )}

              {/* Overlay central quando Pronto ou Concluído */}
              {status !== "executando" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/80 p-6 text-center backdrop-blur-[2px]">
                  <div className="mb-3 grid size-11 place-items-center rounded-md border border-outline bg-surface-container text-primary">
                    <Play className="size-5" />
                  </div>

                  <h3 className="text-base font-semibold tracking-tight text-on-surface">
                    {status === "concluido" ? "Teste Concluído" : "Pronto para o teste"}
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-on-surface-variant">
                    {status === "concluido"
                      ? "Veja seus resultados na barra lateral, ou execute outro teste."
                      : "Escolha uma duração e um nível de estresse acima, depois inicie o teste para sobrecarregar todos os núcleos ativos."}
                  </p>

                  <button
                    type="button"
                    onClick={startCpuStress}
                    className="mt-4 inline-flex items-center gap-2 rounded border border-primary bg-primary px-4 py-2 text-sm font-semibold text-surface transition-colors hover:bg-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                  >
                    {status === "concluido" ? "Executar Novamente" : "Iniciar Teste"}
                  </button>
                </div>
              )}
            </div>

            {/* Rodapé do Card: Redefinir + Indicador de Throttling */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="rounded border border-outline bg-surface px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
              >
                Redefinir
              </button>

              {hasResults && (
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
                    throttlingDropPct >= 20 ? "text-amber-400" : "text-primary"
                  }`}
                >
                  <Flame className="size-3.5" />
                  {throttlingDropPct >= 20
                    ? `Queda térmica detectada (-${throttlingDropPct}%)`
                    : `Estabilidade: -${throttlingDropPct}%`}
                </span>
              )}
            </div>
          </div>

          {/* Nota de aviso abaixo do painel */}
          <p className="px-1 text-[11px] leading-relaxed text-on-surface-variant">
            Esta é uma verificação baseada em navegador, não um substituto para ferramentas nativas
            como o Prime95 — o sistema operacional reduz o desempenho de abas do navegador e elas
            não conseguem exigir tanto da CPU. Mantenha as sessões razoáveis, não deixe um teste
            rodando sem supervisão por horas, e pare imediatamente se o seu dispositivo ficar
            desconfortavelmente quente.
          </p>
        </div>

        {/* Coluna Direita: Resultados do Benchmark + Guia de Pontuação */}
        <div className="space-y-4">
          {/* Card Resultados do Benchmark */}
          <div className="rounded-md border border-outline-variant bg-surface-container p-4">
            <h3 className="text-xs font-semibold text-on-surface">Resultados do Benchmark</h3>

            {/* Pontuação do Benchmark */}
            <div className="mt-3 rounded-md border border-outline-variant bg-surface p-4 text-center">
              <span className="block font-mono text-3xl font-bold text-primary">
                {benchmarkScore !== null ? benchmarkScore.toLocaleString("pt-BR") : "--"}
              </span>
              <span className="mt-1.5 block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                Pontuação do Benchmark
              </span>
            </div>

            {/* Nota de Desempenho */}
            <div
              className={`mt-2.5 rounded-md border p-3.5 text-center transition-colors ${
                scoreRating
                  ? "border-primary bg-primary/10"
                  : "border-outline-variant bg-surface"
              }`}
            >
              <span
                className={`block text-base font-bold ${
                  scoreRating
                    ? scoreRating.isStrong
                      ? "text-primary"
                      : "text-on-surface"
                    : "text-on-surface-variant"
                }`}
              >
                {scoreRating ? scoreRating.label : "—"}
              </span>
              <span className="mt-1 block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                Nota de Desempenho
              </span>
            </div>

            {/* OPS/SEG e OPS TOTAL */}
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-md border border-outline-variant bg-surface p-3">
                <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                  Ops/Seg
                </span>
                <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                  {hasResults && avgOpsPerSec > 0 ? avgOpsPerSec.toLocaleString("pt-BR") : "--"}
                </span>
              </div>

              <div className="rounded-md border border-outline-variant bg-surface p-3">
                <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                  Ops Total
                </span>
                <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                  {hasResults && totalOps > 0 ? totalOps.toLocaleString("pt-BR") : "--"}
                </span>
              </div>
            </div>

            {/* THREADS USADAS */}
            <div className="mt-2.5 rounded-md border border-outline-variant bg-surface p-3">
              <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                Threads Usadas
              </span>
              <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                {hasResults ? logicalCores : "--"}
              </span>
            </div>

            {/* Botões JSON e TXT */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!hasResults}
                onClick={() => exportReport("json")}
                className="rounded border border-outline bg-surface py-2 font-mono text-xs font-semibold text-on-surface transition-colors hover:border-primary disabled:opacity-40 cursor-pointer"
              >
                JSON
              </button>
              <button
                type="button"
                disabled={!hasResults}
                onClick={() => exportReport("txt")}
                className="rounded border border-outline bg-surface py-2 font-mono text-xs font-semibold text-on-surface transition-colors hover:border-primary disabled:opacity-40 cursor-pointer"
              >
                TXT
              </button>
            </div>
          </div>

          {/* Card Guia de Pontuação */}
          <div className="rounded-md border border-outline-variant bg-surface-container p-4">
            <h3 className="text-xs font-semibold text-on-surface">Guia de Pontuação</h3>

            <ul className="mt-3 space-y-2 text-xs">
              {SCORE_GUIDE.map((item) => (
                <li key={item.threshold} className="flex items-center justify-between">
                  <span
                    className={`font-mono font-semibold ${
                      item.highlight ? "text-primary" : "text-on-surface-variant"
                    }`}
                  >
                    {item.threshold}
                  </span>
                  <span className="text-on-surface-variant">{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <GuidedStep busy={status === "executando"} readings={[
        { id: "cpu", label: "CPU", evidence: status === "concluido" ? `${elapsedSeconds} s · Média: ${avgOpsPerSec.toLocaleString("pt-BR")} operações/s · Pico: ${peakOpsPerSec.toLocaleString("pt-BR")} operações/s · Queda observada: ${throttlingDropPct}%` : "" },
      ]} />
    </div>
  );
}