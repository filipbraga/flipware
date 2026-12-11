"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect } from "react";
import {
  HardDrive,
  Play,
  ShieldCheck,
  AlertTriangle,
  Gauge,
  Zap,
  Info,
} from "lucide-react";

type TestStatus = "idle" | "writing" | "reading" | "verifying" | "random" | "done" | "error";

const chunkSize = 4 * 1024 * 1024;

function expectedByte(offset: number) {
  const block = Math.floor(offset / chunkSize);
  const position = offset % chunkSize;
  return ((position * 31 + 17) ^ (position >>> 8) ^ (position >>> 16) ^ block) & 255;
}

export default function TesteDisco() {
  const [supported, setSupported] = useState<boolean>(true);
  const [quotaInfo, setQuotaInfo] = useState<{ usageMB: number; quotaGB: number } | null>(null);

  // Configuração e status
  const [testSizeMB, setTestSizeMB] = useState<number>(128);
  const [status, setStatus] = useState<TestStatus>("idle");
  const [progress, setProgress] = useState<number>(0);
  const [liveMBs, setLiveMBs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");

  // Resultados
  const [writeSpeed, setWriteSpeed] = useState<number | null>(null);
  const [readSpeed, setReadSpeed] = useState<number | null>(null);
  const [randomLatencyMs, setRandomLatencyMs] = useState<number | null>(null);
  const [randomIops, setRandomIops] = useState<number | null>(null);
  const [integrityOk, setIntegrityOk] = useState<boolean | null>(null);
  const [verifiedBytes, setVerifiedBytes] = useState<number>(0);

  useEffect(() => {
    const checkStorage = async () => {
      if (!navigator.storage || !navigator.storage.getDirectory) {
        setSupported(false);
        return;
      }

      if (navigator.storage.estimate) {
        try {
          const est = await navigator.storage.estimate();
          setQuotaInfo({
            usageMB: Math.round((est.usage || 0) / (1024 * 1024)),
            quotaGB: Math.round((est.quota || 0) / (1024 * 1024 * 1024)),
          });
        } catch {}
      }
    };

    checkStorage();
  }, []);

  const runBenchmark = async () => {
    setStatus("writing");
    setProgress(0);
    setLiveMBs(null);
    setWriteSpeed(null);
    setReadSpeed(null);
    setRandomLatencyMs(null);
    setRandomIops(null);
    setIntegrityOk(null);
    setVerifiedBytes(0);
    setErrorMsg("");

    const fileName = `flipware-bench-${Date.now()}.bin`;
    const totalBytes = testSizeMB * 1024 * 1024;
    const totalChunks = Math.ceil(totalBytes / chunkSize);

    const writeBuffer = new Uint8Array(chunkSize);

    let rootDir: FileSystemDirectoryHandle | null = null;

    try {
      rootDir = await navigator.storage.getDirectory();
      const fileHandle = await rootDir.getFileHandle(fileName, { create: true });

      // 1. FASE DE ESCRITA SEQUENCIAL (WRITE)
      const writable = await fileHandle.createWritable();
      let writeMs = 0;

      for (let i = 0; i < totalChunks; i++) {
        const base = i * chunkSize;
        for (let j = 0; j < writeBuffer.length; j++) {
          writeBuffer[j] = expectedByte(base + j);
        }
        const start = performance.now();
        await writable.write(writeBuffer);
        writeMs += performance.now() - start;
        const elapsedSec = Math.max(0.001, writeMs / 1000);
        const writtenMB = ((i + 1) * chunkSize) / (1024 * 1024);
        setLiveMBs(Math.round(writtenMB / elapsedSec));
        setProgress(Math.round(((i + 1) / totalChunks) * 40)); // 0% a 40%
      }

      const closeStart = performance.now();
      await writable.close();
      writeMs += performance.now() - closeStart;

      const writeSeconds = Math.max(0.001, writeMs / 1000);
      const calcWriteMBs = Math.round(testSizeMB / writeSeconds);
      setWriteSpeed(calcWriteMBs);

      // 2. FASE DE LEITURA SEQUENCIAL (READ) & CHECKSUM REAL
      setStatus("reading");
      setLiveMBs(null);
      await new Promise((r) => setTimeout(r, 120));

      const readStart = performance.now();
      const file = await fileHandle.getFile();
      const reader = file.stream().getReader();

      let bytesRead = 0;


      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          bytesRead += value.byteLength;
          const elapsedSec = Math.max(0.001, (performance.now() - readStart) / 1000);
          setLiveMBs(Math.round(bytesRead / (1024 * 1024) / elapsedSec));
          setProgress(40 + Math.round((bytesRead / totalBytes) * 20)); // 40% a 60%
        }
      }

      const readEnd = performance.now();
      const readSeconds = Math.max(0.001, (readEnd - readStart) / 1000);
      const calcReadMBs = Math.round(bytesRead / (1024 * 1024) / readSeconds);

      setReadSpeed(calcReadMBs);
      setStatus("verifying");
      setLiveMBs(null);
      const verifier = file.stream().getReader();
      let compared = 0;
      let matches = true;
      while (true) {
        const { done, value } = await verifier.read();
        if (done) break;
        for (let j = 0; j < value.length; j++) {
          if (value[j] !== expectedByte(compared + j)) matches = false;
        }
        compared += value.length;
        setVerifiedBytes(compared);
        setProgress(60 + Math.round(20 * compared / totalBytes));
      }
      setIntegrityOk(matches && compared === totalBytes && bytesRead === totalBytes);

      // 3. FASE DE ACESSO ALEATÓRIO (4 KB RANDOM READS - LATÊNCIA & IOPS)
      setStatus("random");
      setLiveMBs(null);
      await new Promise((r) => setTimeout(r, 80));

      const block4K = 4096;
      const maxOffset = Math.max(0, totalBytes - block4K);
      const opsCount = 64;
      const randomStart = performance.now();

      for (let op = 0; op < opsCount; op++) {
        const randPos = Math.floor(Math.random() * maxOffset);
        const slice = file.slice(randPos, randPos + block4K);
        const buf = await slice.arrayBuffer();
        if (buf.byteLength !== block4K) {
          setIntegrityOk(false);
        }
        setProgress(80 + Math.round(((op + 1) / opsCount) * 20)); // 80% a 100%
      }

      const randomEnd = performance.now();
      const totalRandomMs = Math.max(0.1, randomEnd - randomStart);
      const avgLatency = Number((totalRandomMs / opsCount).toFixed(2));
      const estIops = Math.round((opsCount / totalRandomMs) * 1000);

      setRandomLatencyMs(avgLatency);
      setRandomIops(estIops);
      setStatus("done");
    } catch (err) {
      console.error(err);
      setErrorMsg(
        "Falha de I/O durante o teste. Verifique se há espaço livre em disco ou se você está em janela anônima (que restringe o Origin Private File System)."
      );
      setStatus("error");
    } finally {
      if (rootDir) {
        try {
          await rootDir.removeEntry(fileName);
        } catch {}
      }
    }
  };

  const getDriveClassification = (write: number | null, read: number | null) => {
    const refSpeed = write && read ? Math.min(write, read * 0.85) : read;
    if (!refSpeed) return null;

    if (refSpeed < 135) {
      return {
        label: "Perfil: HD Mecânico (HDD 5400/7200 RPM) ou Pendrive USB",
        color: "text-amber-400",
      };
    }
    if (refSpeed < 600) {
      return {
        label: "Perfil: SSD SATA III (2.5\" ou M.2 SATA)",
        color: "text-sky-400",
      };
    }
    return {
      label: "Perfil: SSD NVMe PCIe de Alta Velocidade",
      color: "text-emerald-400",
    };
  };

  if (!supported) {
    return (
      <div className="p-8 bg-slate-900 border border-amber-500/40 rounded-2xl text-center max-w-xl mx-auto mt-10">
        <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-100 mb-2">
          Navegador sem suporte à API de Armazenamento
        </h2>
        <p className="text-sm text-slate-400">
          Utilize uma versão atualizada do Chrome, Edge, Opera ou Firefox em modo normal (fora da aba anônima) para rodar o benchmark de disco.
        </p>
        <GuidedStep readings={[{ id: "disco", label: "Armazenamento", verdict: "na", evidence: "API indisponível neste navegador." }]} />
      </div>
    );
  }

  const isRunning = status === "writing" || status === "reading" || status === "verifying" || status === "random";
  const classification = getDriveClassification(writeSpeed, readSpeed);
  const isRamCachedRead = readSpeed !== null && readSpeed > 3500;

  return (
    <div>
      {/* Cabeçalho */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
          <HardDrive className="w-7 h-7 text-emerald-400" />
          Benchmark de Armazenamento (HD / SSD)
        </h1>
        <p className="text-slate-400 text-sm">
          Mede transferência sequencial (MB/s), latência de acesso aleatório (4 KB) e integridade de I/O gravando blocos temporários no disco.
        </p>
      </div>

      {/* Controles do Benchmark */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="text-xs uppercase font-semibold text-slate-500 block mb-1.5">
              Tamanho do Arquivo de Teste
            </label>
            <div className="flex gap-2">
              {[64, 128, 256, 512].map((size) => (
                <button
                  key={size}
                  disabled={isRunning}
                  onClick={() => setTestSizeMB(size)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer disabled:opacity-50 ${
                    testSizeMB === size
                      ? "bg-emerald-500 text-on-fill border-emerald-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  {size} MB
                </button>
              ))}
            </div>
          </div>

          {quotaInfo && (
            <div className="hidden sm:block pl-4 border-l border-slate-800">
              <span className="text-xs text-slate-500 block">Cota Disponível no Navegador</span>
              <span className="text-sm font-mono font-semibold text-slate-300">
                ~{quotaInfo.quotaGB} GB livres
              </span>
            </div>
          )}
        </div>

        <button
          onClick={runBenchmark}
          disabled={isRunning}
          className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
        >
          <Play className="w-4 h-4 fill-current" />
          {status === "writing"
            ? "Gravando blocos..."
            : status === "reading"
            ? "Medindo leitura..."
            : status === "verifying"
            ? "Verificando arquivo..."
            : status === "random"
            ? "Testando 4K..."
            : "Iniciar Teste de Disco"}
        </button>
      </div>

      {/* Barra de Progresso */}
      {(isRunning || status === "done") && (
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl mb-6">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-mono mb-2">
            <span className="text-slate-400">
              {status === "writing" && "Fase 1/4: Escrevendo arquivo temporário no disco..."}
              {status === "reading" && "Fase 2/4: Medindo leitura sequencial..."}
              {status === "verifying" && "Fase 3/4: Comparando cada byte do arquivo..."}
              {status === "random" && "Fase 4/4: Medindo latência de leitura aleatória (4 KB)..."}
              {status === "done" && "Benchmark concluído."}
            </span>
            <div className="flex items-center gap-3">
              {liveMBs !== null && isRunning && (
                <span className="text-sky-400 font-semibold">{liveMBs} MB/s</span>
              )}
              <span className="text-emerald-400 font-bold">{progress}%</span>
            </div>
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
        <div className="p-4 mb-6 bg-red-950/60 border border-red-800 text-red-300 text-sm rounded-xl">
          {errorMsg}
        </div>
      )}

      {isRamCachedRead && (
        <div className="p-3.5 mb-6 bg-sky-950/50 border border-sky-800/70 text-sky-200 text-xs rounded-xl flex items-center gap-2.5">
          <Info className="w-4 h-4 text-sky-400 shrink-0" />
          <span>
            A leitura do arquivo recém-gravado pode usar o cache do sistema. A velocidade medida inclui esse efeito.
          </span>
        </div>
      )}

      {/* Resultados (Escrita, Leitura, Latência 4K e Integridade) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Escrita (Write) */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Escrita Sequencial
            </span>
            <Gauge className="w-5 h-5 text-sky-400" />
          </div>
          <div className="text-3xl font-mono font-bold text-sky-400">
            {writeSpeed !== null ? `${writeSpeed} MB/s` : "—"}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Tempo de escrita e fechamento do arquivo pelo navegador.
          </p>
        </div>

        {/* Leitura (Read) */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Leitura Sequencial
            </span>
            <HardDrive className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl font-mono font-bold text-emerald-400">
            {readSpeed !== null ? `${readSpeed} MB/s` : "—"}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Taxa de transferência sustentada de leitura.
          </p>
        </div>

        {/* Latência 4K & IOPS */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Acesso Aleatório 4K
            </span>
            <Zap className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl font-mono font-bold text-amber-400">
            {randomLatencyMs !== null ? `${randomLatencyMs} ms` : "—"}
          </div>
          <p className="text-xs text-slate-500 mt-2 font-mono">
            {randomIops !== null
              ? `~${randomIops.toLocaleString("pt-BR")} IOPS (64 leituras)`
              : "Tempo médio de resposta por bloco"}
          </p>
        </div>

        {/* Integridade e Classificação */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs uppercase font-semibold text-slate-500">
                Integridade de I/O
              </span>
              <ShieldCheck
                className={`w-5 h-5 ${
                  integrityOk === false ? "text-red-400" : "text-emerald-400"
                }`}
              />
            </div>
            <div className="text-lg font-bold text-slate-100">
              {integrityOk === null
                ? "Aguardando teste"
                : integrityOk
                ? "Arquivo de teste íntegro"
                : "Divergência no arquivo"}
            </div>
            {verifiedBytes > 0 && (
              <span className="text-[11px] font-mono text-slate-500 block mt-1">
                {Math.round(verifiedBytes / (1024 * 1024))} MB verificados
              </span>
            )}
          </div>

          {classification && (
            <div
              className={`mt-3 pt-3 border-t border-slate-800 text-xs font-semibold ${classification.color}`}
            >
              {classification.label}
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Referência para Bancada */}
      <div className="mt-8 p-5 bg-slate-900/50 border border-slate-800/80 rounded-xl text-xs text-slate-400">
        <strong className="text-slate-200 block mb-2">
          Referência rápida para interpretação na bancada:
        </strong>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-2.5 bg-slate-950/60 rounded border border-slate-800">
            <span className="text-amber-400 block font-bold">50 – 130 MB/s</span>
            HD Mecânico (HDD) ou Pendrive USB
          </div>
          <div className="p-2.5 bg-slate-950/60 rounded border border-slate-800">
            <span className="text-sky-400 block font-bold">350 – 550 MB/s</span>
            SSD SATA 2.5&quot; ou M.2 SATA
          </div>
          <div className="p-2.5 bg-slate-950/60 rounded border border-slate-800">
            <span className="text-emerald-400 block font-bold">800 – 3.000+ MB/s</span>
            SSD NVMe PCIe (via browser)
          </div>
        </div>
      </div>
      <GuidedStep busy={isRunning} readings={[
        { id: "disco", label: "Armazenamento", verdict: integrityOk === false ? "fail" : status === "done" && integrityOk ? "ok" : "pending",
          evidence: status === "done" || errorMsg ? [errorMsg, writeSpeed !== null && `Escrita: ${writeSpeed} MB/s`, readSpeed !== null && `Leitura: ${readSpeed} MB/s`, integrityOk !== null && `Integridade: ${integrityOk ? "verificada" : "falhou"} (${verifiedBytes} bytes)`].filter(Boolean).join(" · ") : "" },
      ]} />
    </div>
  );
}