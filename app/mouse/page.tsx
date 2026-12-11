"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Mouse,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Gauge,
  ArrowUpDown,
  MousePointerClick,
} from "lucide-react";

interface ButtonStats {
  count: number;
  doubleClicks: number;
  lastTime: number;
  minIntervalMs: number | null;
}

const INITIAL_STATS: Record<number, ButtonStats> = {
  0: { count: 0, doubleClicks: 0, lastTime: 0, minIntervalMs: null }, // Esquerdo
  1: { count: 0, doubleClicks: 0, lastTime: 0, minIntervalMs: null }, // Meio (Scroll)
  2: { count: 0, doubleClicks: 0, lastTime: 0, minIntervalMs: null }, // Direito
  3: { count: 0, doubleClicks: 0, lastTime: 0, minIntervalMs: null }, // Lateral Voltar
  4: { count: 0, doubleClicks: 0, lastTime: 0, minIntervalMs: null }, // Lateral Avançar
};

const BUTTON_LABELS: { id: number; name: string; short: string }[] = [
  { id: 0, name: "Esquerdo", short: "LMB" },
  { id: 1, name: "Meio (Scroll)", short: "MMB" },
  { id: 2, name: "Direito", short: "RMB" },
  { id: 3, name: "Lateral Voltar", short: "BTN 4" },
  { id: 4, name: "Lateral Avançar", short: "BTN 5" },
];

export default function TesteMouse() {
  const [activeButtons, setActiveButtons] = useState<Set<number>>(new Set());
  const [buttonStats, setButtonStats] = useState<Record<number, ButtonStats>>(INITIAL_STATS);

  // Scroll & detecção de falha de encoder (pulo reverso)
  const [scrollDir, setScrollDir] = useState<"up" | "down" | null>(null);
  const [scrollUpCount, setScrollUpCount] = useState<number>(0);
  const [scrollDownCount, setScrollDownCount] = useState<number>(0);
  const [scrollGlitches, setScrollGlitches] = useState<number>(0);

  // Polling Rate (Hz)
  const [currentHz, setCurrentHz] = useState<number>(0);
  const [maxHz, setMaxHz] = useState<number>(0);
  const [avgHz, setAvgHz] = useState<number>(0);

  const moveTimestamps = useRef<number[]>([]);
  const hzSamplesRef = useRef<number[]>([]);
  const lastHzUpdateRef = useRef<number>(0);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWheelEventRef = useRef<{ dir: "up" | "down"; time: number; streak: number }>({
    dir: "down",
    time: 0,
    streak: 0,
  });

  // Canvas de rastro do sensor óptico
  const trailCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailPointsRef = useRef<{ x: number; y: number; t: number }[]>([]);

  // Limiar em milissegundos para considerar falha mecânica de duplo clique
  const DOUBLE_CLICK_THRESHOLD_MS = 80;

  const drawSensorTrail = useCallback(() => {
    const canvas = trailCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const now = performance.now();
    trailPointsRef.current = trailPointsRef.current.filter((p) => now - p.t < 450);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const pts = trailPointsRef.current;
    if (pts.length < 2) return;

    for (let i = 1; i < pts.length; i++) {
      const age = (now - pts[i].t) / 450;
      const alpha = Math.max(0, 1 - age);

      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = `rgba(52, 211, 153, ${alpha * 0.75})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.9})`;
      ctx.fillRect(pts[i].x - 1.5, pts[i].y - 1.5, 3, 3);
    }
  }, []);

  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = trailCanvasRef.current;
      if (!canvas || !canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const btn = e.button;
    const now = performance.now();

    setActiveButtons((prev) => new Set(prev).add(btn));

    setButtonStats((prev) => {
      const current = prev[btn] || {
        count: 0,
        doubleClicks: 0,
        lastTime: 0,
        minIntervalMs: null,
      };
      const delta = current.lastTime > 0 ? Math.round(now - current.lastTime) : null;
      const isFaultyDoubleClick = delta !== null && delta < DOUBLE_CLICK_THRESHOLD_MS;

      const nextMinInterval =
        delta !== null
          ? current.minIntervalMs === null
            ? delta
            : Math.min(current.minIntervalMs, delta)
          : current.minIntervalMs;

      return {
        ...prev,
        [btn]: {
          count: current.count + 1,
          doubleClicks: isFaultyDoubleClick ? current.doubleClicks + 1 : current.doubleClicks,
          lastTime: now,
          minIntervalMs: nextMinInterval,
        },
      };
    });
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    e.preventDefault();
    const btn = e.button;
    setActiveButtons((prev) => {
      const next = new Set(prev);
      next.delete(btn);
      return next;
    });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.deltaY === 0) return;
    const now = performance.now();
    const dir: "up" | "down" = e.deltaY < 0 ? "up" : "down";

    setScrollDir(dir);
    if (dir === "up") setScrollUpCount((prev) => prev + 1);
    else setScrollDownCount((prev) => prev + 1);

    // Detecta pulo reverso do encoder (inversão brusca < 120ms após sequência contínua)
    const prevWheel = lastWheelEventRef.current;
    const dt = now - prevWheel.time;
    if (prevWheel.time > 0 && dt < 120 && prevWheel.dir !== dir && prevWheel.streak >= 2) {
      setScrollGlitches((prev) => prev + 1);
      lastWheelEventRef.current = { dir, time: now, streak: 0 };
    } else {
      const nextStreak = prevWheel.dir === dir && dt < 250 ? prevWheel.streak + 1 : 1;
      lastWheelEventRef.current = { dir, time: now, streak: nextStreak };
    }

    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => setScrollDir(null), 180);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nativeEvent = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof nativeEvent.getCoalescedEvents === "function"
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];

    const timestamps = moveTimestamps.current;

    for (const ev of coalesced) {
      const ts = ev.timeStamp || performance.now();
      timestamps.push(ts);
      trailPointsRef.current.push({
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
        t: performance.now(),
      });
    }

    const latestTs = timestamps[timestamps.length - 1] || performance.now();
    while (timestamps.length > 0 && latestTs - timestamps[0] > 1000) {
      timestamps.shift();
    }

    const now = performance.now();
    if (timestamps.length > 5 && now - lastHzUpdateRef.current >= 80) {
      lastHzUpdateRef.current = now;
      const hz = timestamps.length;
      setCurrentHz(hz);
      setMaxHz((prev) => (hz > prev ? hz : prev));

      hzSamplesRef.current = [...hzSamplesRef.current.slice(-49), hz];
      const sum = hzSamplesRef.current.reduce((a, b) => a + b, 0);
      setAvgHz(Math.round(sum / hzSamplesRef.current.length));
    }

    drawSensorTrail();
  };

  const resetTest = () => {
    setActiveButtons(new Set());
    setButtonStats(INITIAL_STATS);
    setScrollDir(null);
    setScrollUpCount(0);
    setScrollDownCount(0);
    setScrollGlitches(0);
    setCurrentHz(0);
    setMaxHz(0);
    setAvgHz(0);
    moveTimestamps.current = [];
    hzSamplesRef.current = [];
    trailPointsRef.current = [];
    drawSensorTrail();
  };

  const totalDoubleClicks = Object.values(buttonStats).reduce(
    (acc, item) => acc + item.doubleClicks,
    0
  );

  const totalScrollPulses = scrollUpCount + scrollDownCount;

  // Considera diagnóstico básico concluído quando LMB, RMB, MMB, Scroll Up/Down e sensor foram testados
  const isCoreComplete =
    buttonStats[0].count > 0 &&
    buttonStats[1].count > 0 &&
    buttonStats[2].count > 0 &&
    scrollUpCount > 0 &&
    scrollDownCount > 0 &&
    maxHz > 0;

  return (
    <div>
      {/* Cabeçalho */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
            <Mouse className="w-7 h-7 text-emerald-400" />
            Diagnóstico de Mouse &amp; Polling Rate
          </h1>
          <p className="text-slate-400 text-sm">
            Mova o cursor em círculos dentro da área de teste para medir os Hz reais do sensor e clique nos botões para detectar falhas de switch.
          </p>
        </div>

        <button
          onClick={resetTest}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm rounded-xl flex items-center gap-1.5 transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Resetar Teste
        </button>
      </div>

      {/* Banner de Conclusão / Alerta de Hardware */}
      {isCoreComplete && (
        <div
          className={`p-4 mb-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4 ${
            totalDoubleClicks > 0 || scrollGlitches > 0
              ? "bg-amber-950/60 border-amber-500/70"
              : "bg-emerald-950/70 border-emerald-500/70"
          }`}
        >
          <div className="flex items-center gap-3">
            {totalDoubleClicks > 0 || scrollGlitches > 0 ? (
              <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
            )}
            <div>
              <h2
                className={`text-base font-bold ${
                  totalDoubleClicks > 0 || scrollGlitches > 0
                    ? "text-amber-300"
                    : "text-emerald-300"
                }`}
              >
                {totalDoubleClicks > 0 || scrollGlitches > 0
                  ? "Atenção: Possível desgaste mecânico detectado no switch ou encoder!"
                  : "Tudo certo! Botões principais, scroll e sensor óptico operando normalmente."}
              </h2>
              <p className="text-xs text-slate-300/80">
                Pico de <strong>{maxHz} Hz</strong> (média {avgHz} Hz) • Duplos cliques acidentais:{" "}
                <strong>{totalDoubleClicks}</strong> • Pulos reversos no scroll:{" "}
                <strong>{scrollGlitches}</strong>.
              </p>
            </div>
          </div>

          <button
            onClick={resetTest}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-bold text-xs rounded-lg transition cursor-pointer"
          >
            Testar Outro Mouse
          </button>
        </div>
      )}

      {/* Painel de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-500 font-semibold">
              Polling Rate Atual
            </span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-emerald-400 mt-1">
            {currentHz} Hz
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Escritório: 125 Hz | Gamer: 1000 Hz+
          </p>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-500 font-semibold">
              Pico / Média (Hz)
            </span>
            <Gauge className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-sky-400 mt-1">
            {maxHz} <span className="text-sm text-slate-400">/ {avgHz} Hz</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Taxa máxima e média estabilizada
          </p>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-500 font-semibold">
              Duplo Clique Acidental
            </span>
            <MousePointerClick
              className={`w-4 h-4 ${
                totalDoubleClicks > 0 ? "text-red-400" : "text-emerald-400"
              }`}
            />
          </div>
          <div
            className={`text-2xl font-mono font-bold mt-1 ${
              totalDoubleClicks > 0 ? "text-red-400" : "text-emerald-400"
            }`}
          >
            {totalDoubleClicks} {totalDoubleClicks === 1 ? "falha" : "falhas"}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cliques com intervalo &lt; {DOUBLE_CLICK_THRESHOLD_MS} ms
          </p>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase text-slate-500 font-semibold">
              Scroll &amp; Encoder
            </span>
            <ArrowUpDown className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-amber-400 mt-1">
            {totalScrollPulses}{" "}
            <span className="text-xs text-slate-400 font-normal">
              (↑{scrollUpCount} / ↓{scrollDownCount})
            </span>
          </div>
          <p
            className={`text-xs mt-1 ${
              scrollGlitches > 0 ? "text-red-400 font-semibold" : "text-slate-500"
            }`}
          >
            {scrollGlitches > 0
              ? `${scrollGlitches} pulo(s) reverso(s) no encoder!`
              : `Direção: ${
                  scrollDir === "up" ? "Cima ↑" : scrollDir === "down" ? "Baixo ↓" : "Parado"
                }`}
          </p>
        </div>
      </div>

      {/* Área Interativa Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Desenho Visual do Mouse */}
        <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center">
          <span className="text-xs font-semibold text-slate-400 uppercase mb-6">
            Mapa Físico dos Botões
          </span>

          <div className="relative flex items-center">
            {/* Botões Laterais (Voltar / Avançar) */}
            <div className="flex flex-col gap-2 -mr-1.5 z-10">
              <div
                title="Botão Lateral Avançar (Button 4)"
                className={`w-3.5 h-12 rounded-l-md border transition ${
                  activeButtons.has(4)
                    ? "bg-emerald-400 border-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.7)]"
                    : buttonStats[4].count > 0
                    ? "bg-emerald-950/90 border-emerald-600/80"
                    : "bg-slate-800 border-slate-600"
                }`}
              />
              <div
                title="Botão Lateral Voltar (Button 3)"
                className={`w-3.5 h-12 rounded-l-md border transition ${
                  activeButtons.has(3)
                    ? "bg-emerald-400 border-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.7)]"
                    : buttonStats[3].count > 0
                    ? "bg-emerald-950/90 border-emerald-600/80"
                    : "bg-slate-800 border-slate-600"
                }`}
              />
            </div>

            {/* Corpo do Mouse */}
            <div className="w-44 h-72 bg-slate-950 border-2 border-slate-700 rounded-t-[70px] rounded-b-[85px] p-2 flex flex-col shadow-2xl">
              {/* Parte Superior: Esquerdo, Scroll e Direito */}
              <div className="grid grid-cols-2 gap-1.5 h-28 relative">
                {/* Botão Esquerdo */}
                <div
                  className={`rounded-tl-[60px] rounded-bl-md border transition flex items-center justify-center text-xs font-mono ${
                    activeButtons.has(0)
                      ? "bg-emerald-400 text-on-fill border-emerald-300 font-bold"
                      : buttonStats[0].count > 0
                      ? "bg-emerald-950/80 text-emerald-300 border-emerald-600/80"
                      : "bg-slate-800/80 text-slate-400 border-slate-700"
                  }`}
                >
                  LMB
                </div>

                {/* Botão Direito */}
                <div
                  className={`rounded-tr-[60px] rounded-br-md border transition flex items-center justify-center text-xs font-mono ${
                    activeButtons.has(2)
                      ? "bg-emerald-400 text-on-fill border-emerald-300 font-bold"
                      : buttonStats[2].count > 0
                      ? "bg-emerald-950/80 text-emerald-300 border-emerald-600/80"
                      : "bg-slate-800/80 text-slate-400 border-slate-700"
                  }`}
                >
                  RMB
                </div>

                {/* Roda do Scroll (Botão do Meio) */}
                <div
                  className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-16 rounded-full border-2 flex flex-col items-center justify-between py-1 transition ${
                    activeButtons.has(1)
                      ? "bg-emerald-400 border-emerald-200 text-on-fill"
                      : buttonStats[1].count > 0
                      ? "bg-emerald-950 border-emerald-500 text-emerald-300"
                      : "bg-slate-900 border-slate-600 text-slate-400"
                  }`}
                >
                  <span
                    className={`text-[10px] leading-none transition-transform ${
                      scrollDir === "up"
                        ? "text-amber-400 font-bold scale-125"
                        : scrollUpCount > 0
                        ? "text-emerald-400"
                        : ""
                    }`}
                  >
                    ▲
                  </span>
                  <span className="text-[9px] font-mono">MMB</span>
                  <span
                    className={`text-[10px] leading-none transition-transform ${
                      scrollDir === "down"
                        ? "text-amber-400 font-bold scale-125"
                        : scrollDownCount > 0
                        ? "text-emerald-400"
                        : ""
                    }`}
                  >
                    ▼
                  </span>
                </div>
              </div>

              {/* Apoio da Palma */}
              <div className="flex-1 mt-2 rounded-b-[75px] bg-slate-900/50 border border-slate-800/80 flex items-center justify-center">
                <span className="text-xs font-mono text-slate-600 tracking-widest">
                  FLIPWARE
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Área de Teste (Captura cliques, scroll e movimento com rastro visual) */}
        <div
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          onPointerMove={handlePointerMove}
          onContextMenu={(e) => e.preventDefault()}
          className="relative overflow-hidden lg:col-span-2 p-6 bg-slate-900/80 border-2 border-dashed border-slate-700 hover:border-emerald-500/60 rounded-2xl flex flex-col justify-between min-h-[360px] select-none cursor-crosshair transition"
        >
          {/* Canvas de rastro do sensor óptico */}
          <canvas
            ref={trailCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          <div className="relative z-10 text-center my-auto py-8 pointer-events-none">
            <p className="text-lg font-semibold text-slate-200 mb-1">
              Área de Teste do Mouse
            </p>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Faça círculos rápidos aqui dentro para medir o <strong>Polling Rate (Hz)</strong>, role o scroll para cima e para baixo e teste todos os botões.
            </p>
          </div>

          {/* Tabela de Contagem e Telemetria por Botão */}
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-2 pt-4 border-t border-slate-800/90">
            {BUTTON_LABELS.map((b) => {
              const stat = buttonStats[b.id];
              const isTested = (stat?.count || 0) > 0;
              return (
                <div
                  key={b.id}
                  className={`p-2.5 rounded-xl border text-center transition ${
                    stat?.doubleClicks > 0
                      ? "bg-red-950/50 border-red-700/70"
                      : isTested
                      ? "bg-emerald-950/35 border-emerald-800/70"
                      : "bg-slate-950/70 border-slate-800"
                  }`}
                >
                  <span className="text-xs text-slate-400 block">{b.name}</span>
                  <span className="text-lg font-mono font-bold text-slate-100">
                    {stat?.count || 0}
                  </span>
                  {stat?.minIntervalMs !== null && (
                    <span className="block text-[10px] font-mono text-slate-400">
                      mín: {stat.minIntervalMs} ms
                    </span>
                  )}
                  {stat?.doubleClicks > 0 && (
                    <span className="block text-[10px] text-red-400 font-semibold mt-0.5">
                      {stat.doubleClicks} duplo(s)!
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <GuidedStep readings={[
        { id: "mouse", label: "Mouse", evidence: avgHz || totalScrollPulses || Object.values(buttonStats).some(b => b.count) ? `Cliques: ${Object.values(buttonStats).reduce((n, b) => n + b.count, 0)} · Duplos suspeitos: ${totalDoubleClicks} · Scroll: ${totalScrollPulses} · Polling médio: ${avgHz || "—"} Hz` : "" },
      ]} />
    </div>
  );
}