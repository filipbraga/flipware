"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryWarning,
  Plug,
  Unplug,
  Clock,
  Activity,
  AlertTriangle,
  RotateCcw,
  Zap,
} from "lucide-react";

interface BatteryManager extends EventTarget {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
}

interface LogEntry {
  time: string;
  event: string;
  level: number;
  charging: boolean;
}

export default function TesteBateria() {
  const [supported, setSupported] = useState<boolean>(true);
  const [charging, setCharging] = useState<boolean>(false);
  const [level, setLevel] = useState<number>(0);
  const [chargingTime, setChargingTime] = useState<number>(Infinity);
  const [dischargingTime, setDischargingTime] = useState<number>(Infinity);

  // Monitoramento de variação na sessão
  const [initialLevel, setInitialLevel] = useState<number | null>(null);
  const [plugCount, setPlugCount] = useState<number>(0);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const batteryRef = useRef<BatteryManager | null>(null);
  const lastChargingRef = useRef<boolean | null>(null);
  const lastLevelRef = useRef<number | null>(null);

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return "Calculando / N/A";
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}min`;
    return `${mins} min`;
  };

  const addLog = useCallback((event: string, currentLvl: number, isCharging: boolean) => {
    const now = new Date().toLocaleTimeString("pt-BR");
    setLogs((prev) => [
      { time: now, event, level: currentLvl, charging: isCharging },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const resetSession = () => {
    const bat = batteryRef.current;
    const currentPct = bat ? Math.round(bat.level * 100) : level;
    const currentCharging = bat ? bat.charging : charging;

    setInitialLevel(currentPct);
    setPlugCount(0);
    setElapsedSeconds(0);
    lastChargingRef.current = currentCharging;
    lastLevelRef.current = currentPct;
    setLogs([
      {
        time: new Date().toLocaleTimeString("pt-BR"),
        event: currentCharging
          ? "Sessão reiniciada (Conectado à tomada)"
          : "Sessão reiniciada (Modo Bateria)",
        level: currentPct,
        charging: currentCharging,
      },
    ]);
  };

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };

    if (!nav.getBattery) {
      setSupported(false);
      return;
    }

    let isMounted = true;
    let batteryObj: BatteryManager | null = null;
    let handleUpdate: (() => void) | null = null;

    const updateBatteryState = (bat: BatteryManager, isInitial = false) => {
      if (!isMounted) return;
      const pct = Math.round(bat.level * 100);
      setCharging(bat.charging);
      setLevel(pct);
      setChargingTime(bat.chargingTime);
      setDischargingTime(bat.dischargingTime);

      if (isInitial) {
        setInitialLevel(pct);
        lastChargingRef.current = bat.charging;
        lastLevelRef.current = pct;
        addLog(
          bat.charging ? "Sessão iniciada (Conectado à tomada)" : "Sessão iniciada (Modo Bateria)",
          pct,
          bat.charging
        );
        return;
      }

      if (lastChargingRef.current !== null && lastChargingRef.current !== bat.charging) {
        setPlugCount((c) => c + 1);
        addLog(
          bat.charging ? "Carregador CONECTADO" : "Carregador DESCONECTADO",
          pct,
          bat.charging
        );
        lastChargingRef.current = bat.charging;
      }

      if (lastLevelRef.current !== null && lastLevelRef.current !== pct) {
        const diff = pct - lastLevelRef.current;
        addLog(
          diff > 0 ? `Carga subiu (+${diff}%)` : `Carga caiu (${diff}%)`,
          pct,
          bat.charging
        );
        lastLevelRef.current = pct;
      }
    };

    nav.getBattery().then((bat) => {
      if (!isMounted) return;
      batteryObj = bat;
      batteryRef.current = bat;
      updateBatteryState(bat, true);

      handleUpdate = () => updateBatteryState(bat, false);

      bat.addEventListener("chargingchange", handleUpdate);
      bat.addEventListener("levelchange", handleUpdate);
      bat.addEventListener("chargingtimechange", handleUpdate);
      bat.addEventListener("dischargingtimechange", handleUpdate);
    });

    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      isMounted = false;
      window.clearInterval(timer);
      if (batteryObj && handleUpdate) {
        batteryObj.removeEventListener("chargingchange", handleUpdate);
        batteryObj.removeEventListener("levelchange", handleUpdate);
        batteryObj.removeEventListener("chargingtimechange", handleUpdate);
        batteryObj.removeEventListener("dischargingtimechange", handleUpdate);
      }
    };
  }, [addLog]);

  if (!supported) {
    return (
      <div className="p-8 bg-slate-900 border border-amber-500/40 rounded-2xl text-center max-w-xl mx-auto mt-10">
        <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-100 mb-2">
          Navegador sem suporte à Battery API
        </h2>
        <p className="text-sm text-slate-400">
          O Firefox e o Safari bloqueiam a leitura da bateria por política de privacidade. Abra o{" "}
          <strong>Flipware</strong> no <strong>Google Chrome, Microsoft Edge ou Brave</strong> para usar este módulo.
        </p>
        <GuidedStep readings={[{ id: "bateria", label: "Bateria", verdict: "na", evidence: "API indisponível neste navegador." }]} />
      </div>
    );
  }

  const deltaSession = initialLevel !== null ? level - initialLevel : 0;
  const hourlyRate =
    elapsedSeconds >= 60 && deltaSession !== 0
      ? Number(((deltaSession / elapsedSeconds) * 3600).toFixed(1))
      : null;

  const getBatteryVisual = () => {
    if (charging) return { icon: BatteryCharging, color: "text-emerald-400", bar: "bg-emerald-400" };
    if (level <= 20) return { icon: BatteryWarning, color: "text-red-400", bar: "bg-red-500" };
    if (level <= 50) return { icon: BatteryLow, color: "text-amber-400", bar: "bg-amber-400" };
    return { icon: BatteryFull, color: "text-sky-400", bar: "bg-sky-400" };
  };

  const visual = getBatteryVisual();
  const StatusIcon = visual.icon;

  return (
    <div>
      {/* Cabeçalho */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
            <BatteryCharging className="w-7 h-7 text-emerald-400" />
            Diagnóstico de Bateria &amp; Carregamento
          </h1>
          <p className="text-slate-400 text-sm">
            Monitore o estado do circuito de carga, estabilidade do conector da fonte e taxa de descarga em tempo real.
          </p>
        </div>

        <button
          onClick={resetSession}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm rounded-xl flex items-center gap-1.5 transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Resetar Sessão
        </button>
      </div>

      {/* Alerta de Mau Contato no Conector / Jack DC */}
      {plugCount >= 3 && (
        <div className="p-4 mb-6 bg-red-950/60 border border-red-500/50 rounded-2xl flex items-center gap-3 text-red-200 text-sm">
          <AlertTriangle className="w-6 h-6 text-red-400 shrink-0" />
          <div>
            <strong className="block text-red-300">
              Instabilidade detectada na linha AC ({plugCount} oscilações)!
            </strong>
            <span className="text-xs text-red-200/80">
              Verifique folga no conector Jack DC / porta USB-C, cabo rompido ou falha de comutação no CI de carga.
            </span>
          </div>
        </div>
      )}

      {/* Painel Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Card 1: Medidor Visual de Carga */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs uppercase font-semibold text-slate-500">Nível Atual</span>
            <StatusIcon className={`w-7 h-7 ${visual.color}`} />
          </div>

          <div className="my-2">
            <div className="text-5xl font-mono font-bold text-slate-100 mb-4">{level}%</div>
            <div className="w-full h-5 bg-slate-950 rounded-full p-1 border border-slate-800">
              <div
                style={{ width: `${level}%` }}
                className={`h-full rounded-full transition-all duration-500 ${visual.bar}`}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Variação na bancada:</span>
              <span
                className={`font-mono font-bold ${
                  deltaSession > 0
                    ? "text-emerald-400"
                    : deltaSession < 0
                    ? "text-red-400"
                    : "text-slate-300"
                }`}
              >
                {deltaSession > 0 ? `+${deltaSession}%` : `${deltaSession}%`} em{" "}
                {Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s
              </span>
            </div>

            {hourlyRate !== null && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Taxa média estimada:
                </span>
                <span className="font-mono font-semibold text-slate-200">
                  {hourlyRate > 0 ? `+${hourlyRate}%/h` : `${hourlyRate}%/h`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Status da Fonte / Carregador */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Alimentação Externa (AC)
            </span>
            {charging ? (
              <Plug className="w-6 h-6 text-emerald-400" />
            ) : (
              <Unplug className="w-6 h-6 text-amber-400" />
            )}
          </div>

          <div>
            <div
              className={`text-2xl font-bold mb-1 ${
                charging ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {charging ? "Carregando (Plugado)" : "Descarregando (Na Bateria)"}
            </div>
            <p className="text-xs text-slate-400">
              {charging
                ? "O circuito de carga (charger IC) reconheceu a fonte externa."
                : "Operando exclusivamente pela carga armazenada nas células."}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-400">Oscilações de conector (Plug/Unplug):</span>
            <span
              className={`font-mono font-bold px-2 py-0.5 rounded ${
                plugCount > 2
                  ? "bg-red-500/20 text-red-300 border border-red-500/40"
                  : "bg-slate-800 text-slate-200"
              }`}
            >
              {plugCount}x
            </span>
          </div>
        </div>

        {/* Card 3: Estimativa de Autonomia / Recarga */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs uppercase font-semibold text-slate-500">
              Tempo Estimado (BIOS / ACPI)
            </span>
            <Clock className="w-6 h-6 text-sky-400" />
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 block">Tempo até 100% (Carga):</span>
              <span className="text-lg font-mono font-bold text-emerald-400">
                {charging ? formatTime(chargingTime) : "—"}
              </span>
            </div>

            <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl">
              <span className="text-[11px] text-slate-500 block">
                Autonomia Restante (Descarga):
              </span>
              <span className="text-lg font-mono font-bold text-sky-400">
                {!charging ? formatTime(dischargingTime) : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Log de Eventos de Energia */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-200">
              Histórico de Eventos de Energia (Mexa no cabo do carregador para testar mau contato)
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">{logs.length} evento(s)</span>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Aguardando leitura do controlador ACPI...</p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {logs.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 bg-slate-950/80 border border-slate-800/80 rounded-lg text-xs font-mono"
              >
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">{item.time}</span>
                  <span
                    className={
                      item.event.includes("CONECTADO") || item.event.includes("subiu")
                        ? "text-emerald-400 font-semibold"
                        : item.event.includes("DESCONECTADO") || item.event.includes("caiu")
                        ? "text-amber-400 font-semibold"
                        : "text-slate-300"
                    }
                  >
                    {item.event}
                  </span>
                </div>
                <span className="px-2 py-0.5 bg-slate-800 text-slate-200 rounded">
                  {item.level}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <GuidedStep readings={[
        { id: "bateria", label: "Bateria", evidence: initialLevel !== null ? `Carga: ${level}% · ${charging ? "Na tomada" : "Em bateria"} · Mudanças de alimentação: ${plugCount}` : "" },
      ]} />
    </div>
  );
}