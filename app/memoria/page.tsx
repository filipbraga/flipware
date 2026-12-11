"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef } from "react";
import {
  MemoryStick,
  Play,
  Square,
  ShieldCheck,
  AlertTriangle,
  Gauge,
  CheckCircle2,
} from "lucide-react";

type TestStatus = "idle" | "running" | "done" | "error";

interface WorkerProgress {
  type: "progress" | "done" | "error";
  progress: number;
  currentPattern: string;
  pass: number;
  totalPasses: number;
  bandwidthGBs: number;
  errors: number;
  verifiedMB: number;
  message?: string;
}

export default function TesteMemoriaRAM() {
  const [deviceMemoryGB, setDeviceMemoryGB] = useState<number | null>(null);
  const [allocSizeMB, setAllocSizeMB] = useState<number>(512);
  const [fullCheck, setFullCheck] = useState(false);
  const [runSummary, setRunSummary] = useState("");
  const [passes, setPasses] = useState<number>(1);

  const [status, setStatus] = useState<TestStatus>("idle");
  const [progress, setProgress] = useState<number>(0);
  const [currentPattern, setCurrentPattern] = useState<string>("Aguardando início");
  const [currentPass, setCurrentPass] = useState<number>(0);
  const [bandwidthGBs, setBandwidthGBs] = useState<number | null>(null);
  const [bitErrors, setBitErrors] = useState<number>(0);
  const [verifiedMB, setVerifiedMB] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (typeof nav.deviceMemory === "number") {
      setDeviceMemoryGB(nav.deviceMemory);
    }

    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const stopTest = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setStatus("idle");
    setCurrentPattern("Teste interrompido — memória liberada.");
  };

  const startMemoryTest = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
    }

    setRunSummary(`${allocSizeMB} MiB · ${passes} passada(s) · ${fullCheck ? "100%" : "6,25%"} por padrão`);
    setStatus("running");
    setProgress(0);
    setCurrentPass(1);
    setBandwidthGBs(null);
    setBitErrors(0);
    setVerifiedMB(0);
    setErrorMsg("");
    setCurrentPattern("Alocando blocos na memória RAM...");

    // Worker inline para testar padrões binários sem congelar a thread principal
    const workerCode = `
      self.onmessage = function(e) {
        const { allocSizeMB, totalPasses, stride } = e.data;
        const chunkMB = 64;
        const numChunks = Math.max(1, Math.floor(allocSizeMB / chunkMB));
        const wordsPerChunk = (chunkMB * 1024 * 1024) / 4;

        const patterns = [
          { name: "0x55555555 (Bits Alternados 0101)", value: 0x55555555 },
          { name: "0xAAAAAAAA (Bits Alternados 1010)", value: 0xAAAAAAAA },
          { name: "0xFFFFFFFF (Todas as Células em 1)", value: 0xFFFFFFFF },
          { name: "0x00000000 (Zeramento Completo)", value: 0x00000000 },
          { name: "Endereço XOR (Endereçamento de Linha)", value: null }
        ];

        let buffers = [];
        try {
          for (let c = 0; c < numChunks; c++) {
            buffers.push(new Uint32Array(wordsPerChunk));
          }
        } catch (err) {
          self.postMessage({
            type: "error",
            message: "Não foi possível alocar " + allocSizeMB + " MB nesta aba. Tente um bloco menor (256 MB ou 512 MB)."
          });
          return;
        }

        let totalErrors = 0;
        let totalVerifiedMB = 0;
        const totalSteps = totalPasses * patterns.length;
        let completedSteps = 0;

        for (let pass = 1; pass <= totalPasses; pass++) {
          for (let pIdx = 0; pIdx < patterns.length; pIdx++) {
            const pat = patterns[pIdx];
            const startTime = performance.now();

            // Fase 1: Escrita e leitura verificada em cada bloco
            for (let c = 0; c < numChunks; c++) {
              const arr = buffers[c];
              const len = arr.length;

              if (pat.value !== null) {
                arr.fill(pat.value);
                for (let i = 0; i < len; i += stride) {
                  if (arr[i] !== pat.value) totalErrors++;
                }
              } else {
                for (let i = 0; i < len; i++) {
                  arr[i] = (i ^ 0xA5A5A5A5) >>> 0;
                }
                for (let i = 0; i < len; i += stride) {
                  if (arr[i] !== ((i ^ 0xA5A5A5A5) >>> 0)) totalErrors++;
                }
              }
            }

            const elapsedSec = Math.max(0.001, (performance.now() - startTime) / 1000);
            // Volume lógico escrito e comparado em cada padrão.
            const checkedMB = allocSizeMB / stride;
            const gbTransferred = (allocSizeMB + checkedMB) / 1024;
            const bandwidthGBs = Number((gbTransferred / elapsedSec).toFixed(2));

            totalVerifiedMB += checkedMB;
            completedSteps++;

            self.postMessage({
              type: "progress",
              progress: Math.round((completedSteps / totalSteps) * 100),
              currentPattern: pat.name,
              pass,
              totalPasses,
              bandwidthGBs,
              errors: totalErrors,
              verifiedMB: totalVerifiedMB
            });
          }
        }

        // Libera referências para o Garbage Collector
        buffers = null;
        self.postMessage({
          type: "done",
          progress: 100,
          currentPattern: "Verificação concluída — blocos liberados",
          pass: totalPasses,
          totalPasses,
          errors: totalErrors,
          verifiedMB: totalVerifiedMB
        });
      };
    `;

    const blob = new Blob([workerCode], { type: "application/javascript" });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);
    workerRef.current = worker;
    URL.revokeObjectURL(workerUrl);

    worker.onmessage = (event: MessageEvent<WorkerProgress>) => {
      const data = event.data;
      if (data.type === "error") {
        setErrorMsg(data.message || "Falha ao alocar memória RAM.");
        setStatus("error");
        worker.terminate();
        workerRef.current = null;
        return;
      }

      setProgress(data.progress);
      setCurrentPattern(data.currentPattern);
      setCurrentPass(data.pass);
      setBitErrors(data.errors);
      setVerifiedMB(data.verifiedMB);
      if (data.bandwidthGBs) {
        setBandwidthGBs(data.bandwidthGBs);
      }

      if (data.type === "done") {
        setStatus("done");
        worker.terminate();
        workerRef.current = null;

      }
    };

    worker.postMessage({ allocSizeMB, totalPasses: passes, stride: fullCheck ? 1 : 16 });
  };

  const isRunning = status === "running";

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-1">Estresse &amp; Integridade de Memória RAM</h1>
        <p className="text-slate-400 text-sm">
          Grava cinco padrões na área de memória alocada pelo navegador e compara os valores lidos.
        </p>
      </div>

      {/* Painel de Configuração */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <label className="text-xs uppercase font-semibold text-slate-500 block mb-1.5">
              Tamanho do Bloco Alocado
            </label>
            <div className="flex gap-2">
              {[256, 512, 1024, 2048].map((size) => (
                <button
                  key={size}
                  disabled={isRunning}
                  onClick={() => setAllocSizeMB(size)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer disabled:opacity-50 ${
                    allocSizeMB === size
                      ? "bg-emerald-500 text-on-fill border-emerald-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  {size >= 1024 ? `${size / 1024} GB` : `${size} MB`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs uppercase font-semibold text-slate-500 block mb-1.5">
              Ciclos (Passadas)
            </label>
            <div className="flex gap-2">
              {[1, 3, 5].map((p) => (
                <button
                  key={p}
                  disabled={isRunning}
                  onClick={() => setPasses(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer disabled:opacity-50 ${
                    passes === p
                      ? "bg-sky-500 text-on-fill border-sky-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  {p}x
                </button>
              ))}
            </div>
          </div>

          <label className="text-sm text-slate-300">
            Verificação
            <select className="ml-2 rounded bg-slate-950 p-2" value={fullCheck ? "full" : "quick"}
              disabled={isRunning} onChange={(event) => setFullCheck(event.target.value === "full")}>
              <option value="quick">Rápida (6,25%)</option>
              <option value="full">Completa (100%)</option>
            </select>
          </label>

          {deviceMemoryGB !== null && (
            <div className="hidden sm:block pl-4 border-l border-slate-800">
              <span className="text-xs text-slate-500 block">RAM Detectada (Sistema)</span>
              <span className="text-sm font-mono font-semibold text-slate-300">
                ~{deviceMemoryGB} GB+
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!isRunning ? (
            <button
              onClick={startMemoryTest}
              className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar Teste de RAM
            </button>
          ) : (
            <button
              onClick={stopTest}
              className="px-6 py-3 bg-red-500 hover:bg-red-400 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
            >
              <Square className="w-4 h-4 fill-current" />
              Parar e Liberar
            </button>
          )}
        </div>
      </div>

      {/* Barra de Progresso e Padrão Atual */}
      {(isRunning || status === "done") && (
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl mb-6">
          <div className="flex flex-wrap justify-between gap-2 text-xs font-mono mb-2">
            <span className="text-slate-300">
              {runSummary} · Passada {currentPass} • <span className="text-sky-400">{currentPattern}</span>
            </span>
            <span className="text-emerald-400 font-bold">{progress}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              style={{ width: `${progress}%` }}
              className="h-full bg-emerald-400 transition-all duration-150"
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 mb-6 bg-red-950/60 border border-red-800 text-red-300 text-sm rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Métricas de Resultado */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Largura de Banda */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Taxa de Transferência (RAM)
            </span>
            <Gauge className="w-5 h-5 text-sky-400" />
          </div>
          <div className="text-4xl font-mono font-bold text-sky-400">
            {bandwidthGBs !== null ? `${bandwidthGBs} GiB/s` : "—"}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Volume lógico escrito e comparado por segundo pelo navegador.
          </p>
        </div>

        {/* Volume Verificado */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Volume Total Auditado
            </span>
            <MemoryStick className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-4xl font-mono font-bold text-emerald-400">
            {verifiedMB > 0
              ? verifiedMB >= 1024
                ? `${(verifiedMB / 1024).toFixed(2)} GiB`
                : `${verifiedMB} MiB`
              : "—"}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Volume comparado, acumulado por padrão e por passada sobre a mesma área.
          </p>
        </div>

        {/* Integridade Bit-a-Bit */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs uppercase font-semibold text-slate-500">
                Comparação de palavras de 32 bits
              </span>
              {bitErrors > 0 ? (
                <AlertTriangle className="w-5 h-5 text-red-400" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              )}
            </div>
            <div
              className={`text-2xl font-bold ${
                status === "idle"
                  ? "text-slate-100"
                  : bitErrors === 0
                  ? "text-emerald-400"
                  : "text-red-400"
              }`}
            >
              {status === "idle"
                ? "Aguardando teste"
                : status === "error" ? "Teste inconclusivo"
                : bitErrors === 0
                ? (status === "running" ? "Em andamento" : "Nenhuma divergência")
                : `${bitErrors} comparação(ões) divergente(s)`}
            </div>
          </div>

          {status === "done" && bitErrors === 0 && (
            <div className="mt-4 pt-3 border-t border-slate-800 text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Nenhuma divergência nas posições verificadas
            </div>
          )}
        </div>
      </div>

      {/* Nota técnica para bancada */}
      <div className="mt-8 p-5 bg-slate-900/50 border border-slate-800/80 rounded-xl text-xs text-slate-400 space-y-1">
        <strong className="text-slate-200 block mb-1">Dicas de uso na bancada:</strong>
        <p>
          • <strong>Mau contato ou oxidação no slot:</strong> Se aparecer qualquer falha de bit (<em>bit-flip</em>) ou a aba travar durante a alocação de 1 GB / 2 GB, remova os módulos SO-DIMM/DIMM, limpe os contatos dourados com álcool isopropílico e teste um pente por vez.
        </p>
        <p>
          • <strong>Limite por aba:</strong> Navegadores baseados em Chromium limitam o heap de cada aba/worker a cerca de ~4 GB. Para notebooks com 4 GB de RAM total, utilize blocos de <strong>512 MB</strong> ou <strong>1 GB</strong> para evitar paginação excessiva em disco (Swap).
        </p>
      </div>
      <GuidedStep busy={status === "running"} readings={[
        { id: "memoria", label: "Memória RAM", verdict: bitErrors > 0 ? "fail" : status === "done" ? "ok" : "pending",
          evidence: status === "done" || status === "error" ? [runSummary, errorMsg, `Verificados: ${verifiedMB} MiB · Erros de bit: ${bitErrors}`, bandwidthGBs !== null && `${bandwidthGBs} GB/s`].filter(Boolean).join(" · ") : "" },
      ]} />
    </div>
  );
}