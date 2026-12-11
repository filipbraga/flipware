"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Monitor,
  Maximize,
  Minimize,
  Activity,
  Gauge,
  Grid,
  Palette,
  AlertTriangle,
  EyeOff,
  SlidersHorizontal,
} from "lucide-react";

type MonitorTab = "ghosting" | "deadpixel" | "gradients";

interface DisplaySpecs {
  width: number;
  height: number;
  dpr: number;
  colorDepth: number;
  gamut: "Rec.2020" | "Display P3" | "sRGB";
  hdr: boolean;
}

const SOLID_COLORS = [
  { name: "Preto (Backlight Bleed)", hex: "#000000", text: "text-white" },
  { name: "Branco (Uniformidade)", hex: "#FFFFFF", text: "text-black" },
  { name: "Vermelho Puro", hex: "#FF0000", text: "text-white" },
  { name: "Verde Puro", hex: "#00FF00", text: "text-black" },
  { name: "Azul Puro", hex: "#0000FF", text: "text-white" },
  { name: "Ciano", hex: "#00FFFF", text: "text-black" },
  { name: "Magenta", hex: "#FF00FF", text: "text-white" },
  { name: "Amarelo", hex: "#FFFF00", text: "text-black" },
  { name: "Cinza 50% (Banding / Dirty Screen)", hex: "#808080", text: "text-white" },
];

export default function TesteMonitor() {
  const [activeTab, setActiveTab] = useState<MonitorTab>("ghosting");

  // Especificações nativas do display
  const [specs, setSpecs] = useState<DisplaySpecs | null>(null);

  // Medição de Hz e Frame Pacing
  const [fps, setFps] = useState<number>(0);
  const [frameTimeMs, setFrameTimeMs] = useState<number>(0);
  const [droppedFrames, setDroppedFrames] = useState<number>(0);
  const fpsRef = useRef<number>(0);

  // Estado da aba Dead Pixel
  const [colorIndex, setColorIndex] = useState<number>(0);
  const [patternMode, setPatternMode] = useState<"solid" | "grid" | "inversion">("solid");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [hideHud, setHideHud] = useState<boolean>(false);

  // Estado da aba Ghosting / Motion Blur
  const [speedPxSec, setSpeedPxSec] = useState<number>(960);
  const [bgTheme, setBgTheme] = useState<"dark" | "cyan" | "gray">("dark");

  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Detecta resolução, DPR, profundidade de bits e espaço de cor do monitor
  useEffect(() => {
    const detectSpecs = () => {
      const gamut: DisplaySpecs["gamut"] = window.matchMedia("(color-gamut: rec2020)").matches
        ? "Rec.2020"
        : window.matchMedia("(color-gamut: p3)").matches
        ? "Display P3"
        : "sRGB";

      const hdr = window.matchMedia("(dynamic-range: high)").matches;

      setSpecs({
        width: window.screen.width,
        height: window.screen.height,
        dpr: Number(window.devicePixelRatio.toFixed(2)),
        colorDepth: window.screen.colorDepth,
        gamut,
        hdr,
      });
    };

    detectSpecs();
    window.addEventListener("resize", detectSpecs);
    return () => window.removeEventListener("resize", detectSpecs);
  }, []);

  // Monitoramento contínuo de Hz e estabilidade de quadros sem reiniciar o loop
  useEffect(() => {
    let animId: number;
    let frameCount = 0;
    let lastSecond = performance.now();
    let prevFrameTime = performance.now();

    const measureLoop = (now: number) => {
      const delta = now - prevFrameTime;
      prevFrameTime = now;
      frameCount += 1;

      const currentHz = fpsRef.current;
      if (currentHz > 0 && delta > (1000 / currentHz) * 1.8 && delta < 500) {
        setDroppedFrames((d) => d + 1);
      }

      if (now - lastSecond >= 1000) {
        const measuredFps = Math.round((frameCount * 1000) / (now - lastSecond));
        fpsRef.current = measuredFps;
        setFps(measuredFps);
        setFrameTimeMs(measuredFps > 0 ? Number((1000 / measuredFps).toFixed(2)) : 0);
        frameCount = 0;
        lastSecond = now;
      }

      animId = requestAnimationFrame(measureLoop);
    };

    animId = requestAnimationFrame(measureLoop);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Renderização do Canvas de Ghosting & Motion Blur sincronizado com VSync
  useEffect(() => {
    if (activeTab !== "ghosting") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let posX = 0;
    let lastTime = performance.now();

    const renderMotion = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const rect = canvas.getBoundingClientRect();
      const targetW = Math.floor(rect.width);
      const targetH = Math.floor(rect.height);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle =
        bgTheme === "dark" ? "#090D16" : bgTheme === "cyan" ? "#083344" : "#334155";
      ctx.fillRect(0, 0, w, h);

      const laneHeight = h / 3;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, laneHeight * i);
        ctx.lineTo(w, laneHeight * i);
        ctx.stroke();
      }

      posX = (posX + speedPxSec * dt) % (w + 160);

      const drawTestBlock = (x: number, centerY: number, label: string) => {
        const blockW = 90;
        const blockH = 44;
        const topY = centerY - blockH / 2;

        ctx.fillStyle = "#10B981";
        ctx.fillRect(x, topY, blockW, blockH);

        // Listras verticais de alto contraste para evidenciar ghosting e overshoot
        for (let sx = 6; sx < blockW - 6; sx += 12) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(x + sx, topY + 6, 4, blockH - 12);
          ctx.fillStyle = "#020617";
          ctx.fillRect(x + sx + 4, topY + 6, 4, blockH - 12);
        }

        ctx.fillStyle = "#94A3B8";
        ctx.font = "11px monospace";
        ctx.fillText(label, 14, topY + 12);
      };

      // Pista 1: Velocidade Total (100%)
      drawTestBlock(posX - 90, laneHeight * 0.5, `${speedPxSec} px/s (100%)`);

      // Pista 2: Meia Velocidade (50%)
      const posHalf = ((posX * 0.5) % (w + 160)) - 90;
      drawTestBlock(posHalf, laneHeight * 1.5, `${Math.round(speedPxSec * 0.5)} px/s (50%)`);

      // Pista 3: Barra Vertical Contínua (Detecção de Screen Tearing / VSync)
      const barX = posX - 20;
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(barX, laneHeight * 2 + 8, 6, laneHeight - 16);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "11px monospace";
      ctx.fillText(
        "Teste de VSync / Screen Tearing (A barra laranja deve permanecer reta)",
        14,
        laneHeight * 2 + 22
      );

      animId = requestAnimationFrame(renderMotion);
    };

    animId = requestAnimationFrame(renderMotion);
    return () => cancelAnimationFrame(animId);
  }, [activeTab, speedPxSec, bgTheme]);

  const nextColor = useCallback(() => {
    setPatternMode("solid");
    setColorIndex((prev) => (prev + 1) % SOLID_COLORS.length);
  }, []);

  const prevColor = useCallback(() => {
    setPatternMode("solid");
    setColorIndex((prev) => (prev - 1 + SOLID_COLORS.length) % SOLID_COLORS.length);
  }, []);

  // Controle de Fullscreen e atalhos de teclado para Dead Pixel
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) setHideHud(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== "deadpixel") return;
      if (e.code === "ArrowRight" || e.code === "Space") {
        if (isFullscreen) e.preventDefault();
        nextColor();
      } else if (e.code === "ArrowLeft") {
        if (isFullscreen) e.preventDefault();
        prevColor();
      } else if (e.code === "KeyH") {
        setHideHud((prev) => !prev);
      }
    };

    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeTab, isFullscreen, nextColor, prevColor]);

  const enterFullscreen = async () => {
    try {
      await fullscreenContainerRef.current?.requestFullscreen();
    } catch {}
  };

  const exitFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {}
  };

  const currentColor = SOLID_COLORS[colorIndex];

  const getDeadPixelBackground = () => {
    if (patternMode === "grid") {
      return {
        backgroundColor: "#090D16",
        backgroundImage:
          "linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
      };
    }
    if (patternMode === "inversion") {
      return {
        backgroundColor: "#000000",
        backgroundImage:
          "repeating-conic-gradient(#ffffff 0% 25%, #000000 0% 50%)",
        backgroundSize: "2px 2px",
      };
    }
    return {
      backgroundColor: currentColor.hex,
    };
  };

  return (
    <div>
      {/* Cabeçalho */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
          <Monitor className="w-7 h-7 text-emerald-400" />
          Diagnóstico de Monitor &amp; Painel
        </h1>
        <p className="text-slate-400 text-sm">
          Verifique a taxa de atualização real (Hz), tempo de resposta (Ghosting), Dead Pixels, vazamento de luz e gradiente de cores.
        </p>
      </div>

      {/* Telemetria em Tempo Real do Display */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Taxa de Atualização Real</span>
            <Monitor className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-emerald-400">
            {fps > 0 ? `${fps} Hz` : "Medindo..."}
          </div>
          <span className="text-[11px] text-slate-500">Sincronizado via VSync</span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Tempo por Quadro</span>
            <Gauge className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-mono font-bold text-sky-400">
            {frameTimeMs > 0 ? `${frameTimeMs} ms` : "—"}
          </div>
          <span className="text-[11px] text-slate-500">
            60Hz = 16.6ms | 144Hz = 6.9ms
          </span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs uppercase font-semibold">Resolução &amp; Cor</span>
            <SlidersHorizontal className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-lg font-mono font-bold text-slate-100 mt-0.5">
            {specs ? `${specs.width}×${specs.height}` : "—"}{" "}
            <span className="text-xs text-slate-400 font-normal">
              ({specs ? `${Math.round(specs.dpr * 100)}%` : ""})
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {specs
              ? `${specs.colorDepth}-bit • ${specs.gamut}${specs.hdr ? " • HDR" : ""}`
              : "Detectando perfil..."}
          </span>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-500 block mb-1">
              Engasgos (Drops)
            </span>
            <div
              className={`text-2xl font-mono font-bold ${
                droppedFrames > 5 ? "text-amber-400" : "text-slate-200"
              }`}
            >
              {droppedFrames}
            </div>
          </div>
          <button
            onClick={() => setDroppedFrames(0)}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-lg transition cursor-pointer"
          >
            Zerar
          </button>
        </div>
      </div>

      {/* Seletor de Modo de Teste */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-slate-800 pb-4">
        <button
          onClick={() => setActiveTab("ghosting")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "ghosting"
              ? "bg-emerald-500 text-on-fill"
              : "bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
          }`}
        >
          <Activity className="w-4 h-4" />
          Ghosting &amp; Fluidez (Motion Blur)
        </button>

        <button
          onClick={() => setActiveTab("deadpixel")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "deadpixel"
              ? "bg-emerald-500 text-on-fill"
              : "bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
          }`}
        >
          <Palette className="w-4 h-4" />
          Dead Pixel &amp; Backlight Bleed
        </button>

        <button
          onClick={() => setActiveTab("gradients")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "gradients"
              ? "bg-emerald-500 text-on-fill"
              : "bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          Gradientes &amp; Croma 4:4:4
        </button>
      </div>

      {/* ABA 1: GHOSTING & FLUIDEZ */}
      {activeTab === "ghosting" && (
        <div>
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-[11px] uppercase text-slate-500 font-semibold block mb-1">
                  Velocidade de Deslocamento
                </span>
                <div className="flex gap-1.5">
                  {[480, 960, 1440, 1920].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => setSpeedPxSec(spd)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer ${
                        speedPxSec === spd
                          ? "bg-sky-500 text-on-fill border-sky-400"
                          : "bg-slate-950 text-slate-300 border-slate-800"
                      }`}
                    >
                      {spd} px/s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] uppercase text-slate-500 font-semibold block mb-1">
                  Contraste do Fundo
                </span>
                <div className="flex gap-1.5">
                  {[
                    { id: "dark", label: "Escuro" },
                    { id: "cyan", label: "Ciano (UFO)" },
                    { id: "gray", label: "Cinza (GTG)" },
                  ].map((theme) => (
                    <button
                      key={theme.id}
                      onClick={() => setBgTheme(theme.id as "dark" | "cyan" | "gray")}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        bgTheme === theme.id
                          ? "bg-emerald-500 text-on-fill border-emerald-400"
                          : "bg-slate-950 text-slate-300 border-slate-800"
                      }`}
                    >
                      {theme.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {fps > 0 && fps <= 62 && (
              <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-950/50 border border-amber-800/70 px-3 py-2 rounded-lg">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Painel operando a <strong>{fps} Hz</strong>. Se o monitor for 120Hz+, verifique a taxa de atualização nas configurações de vídeo do sistema.
                </span>
              </div>
            )}
          </div>

          <div className="border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            <canvas ref={canvasRef} className="w-full h-[320px] block" />
          </div>

          <div className="mt-4 p-4 bg-slate-900/60 border border-slate-800 rounded-xl text-xs text-slate-400 space-y-1.5">
            <strong className="text-slate-200 block">Como interpretar o teste:</strong>
            <p>
              • <strong>Ghosting (Rastro escuro):</strong> Acompanhe o bloco verde com os olhos. Uma sombra borrada atrás das listras brancas e pretas indica tempo de resposta lento (comum em painéis VA ou LCDs antigos).
            </p>
            <p>
              • <strong>Inverse Ghosting (Coroa brilhante):</strong> Um contorno luminoso artificial indica <em>Overdrive</em> configurado alto demais no menu OSD do monitor.
            </p>
            <p>
              • <strong>Screen Tearing:</strong> Se a barra laranja inferior aparecer &ldquo;cortada&rdquo; horizontalmente durante o movimento, a sincronização vertical (VSync) está desativada.
            </p>
          </div>
        </div>
      )}

      {/* ABA 2: DEAD PIXEL & BACKLIGHT BLEED */}
      {activeTab === "deadpixel" && (
        <div>
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {SOLID_COLORS.map((col, idx) => (
                <button
                  key={col.name}
                  onClick={() => {
                    setPatternMode("solid");
                    setColorIndex(idx);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-2 transition cursor-pointer ${
                    patternMode === "solid" && colorIndex === idx
                      ? "border-emerald-400 bg-slate-800 text-on-surface"
                      : "border-slate-800 bg-slate-950 text-slate-400"
                  }`}
                >
                  <span
                    style={{ backgroundColor: col.hex }}
                    className="w-3 h-3 rounded-full border border-slate-600"
                  />
                  {col.name.split(" ")[0]}
                </button>
              ))}

              <button
                onClick={() =>
                  setPatternMode((prev) => (prev === "grid" ? "solid" : "grid"))
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer ${
                  patternMode === "grid"
                    ? "border-emerald-400 bg-slate-800 text-emerald-300"
                    : "border-slate-800 bg-slate-950 text-slate-400"
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                Grade Geométrica
              </button>

              <button
                onClick={() =>
                  setPatternMode((prev) =>
                    prev === "inversion" ? "solid" : "inversion"
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition cursor-pointer ${
                  patternMode === "inversion"
                    ? "border-emerald-400 bg-slate-800 text-emerald-300"
                    : "border-slate-800 bg-slate-950 text-slate-400"
                }`}
              >
                Pixel Inversion (1px)
              </button>
            </div>

            <button
              onClick={enterFullscreen}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer"
            >
              <Maximize className="w-4 h-4" />
              Abrir em Tela Cheia
            </button>
          </div>

          <div
            ref={fullscreenContainerRef}
            onClick={nextColor}
            style={getDeadPixelBackground()}
            className={`relative w-full h-[380px] rounded-2xl border border-slate-800 flex flex-col items-center justify-center select-none transition-colors ${
              isFullscreen && hideHud ? "cursor-none" : "cursor-pointer"
            }`}
          >
            {!hideHud && (
              <div
                className={`px-4 py-2.5 rounded-xl backdrop-blur-md bg-black/50 text-xs font-mono text-center space-y-1 ${
                  patternMode !== "solid" ? "text-white" : currentColor.text
                }`}
              >
                <div>
                  {patternMode === "grid"
                    ? "Grade de Geometria e Nitidez — Clique ou use ← → para alternar"
                    : patternMode === "inversion"
                    ? "Padrão Xadrez 1px (Detecta cintilação/flicker de subpixel)"
                    : `${currentColor.name} — Clique ou use ← → para trocar a cor`}
                </div>
                {isFullscreen && (
                  <div className="text-[11px] opacity-80">
                    Pressione <strong>H</strong> para ocultar este aviso •{" "}
                    <strong>ESC</strong> para sair
                  </div>
                )}
              </div>
            )}

            {isFullscreen && !hideHud && (
              <div className="fixed top-4 right-4 flex items-center gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setHideHud(true);
                  }}
                  className="px-3.5 py-2 bg-black/70 hover:bg-black text-white text-xs font-semibold rounded-lg border border-white/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Ocultar Aviso (H)
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    exitFullscreen();
                  }}
                  className="px-4 py-2 bg-black/70 hover:bg-black text-white text-xs font-semibold rounded-lg border border-white/20 flex items-center gap-2 cursor-pointer"
                >
                  <Minimize className="w-4 h-4" />
                  Sair (ESC)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: GRADIENTES (BANDING) & CROMA 4:4:4 */}
      {activeTab === "gradients" && (
        <div className="space-y-6">
          {/* Rampas de Gradiente (8-bit vs 10-bit Banding) */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Teste de Gradiente Suave (Color Banding)
              </h2>
              <p className="text-xs text-slate-400">
                As transições abaixo devem parecer contínuas, sem &ldquo;degraus&rdquo; ou faixas verticais bruscas.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  label: "Escala de Cinza (0 → 255)",
                  bg: "linear-gradient(to right, #000000, #ffffff)",
                },
                {
                  label: "Vermelho (Red Channel)",
                  bg: "linear-gradient(to right, #000000, #ff0000)",
                },
                {
                  label: "Verde (Green Channel)",
                  bg: "linear-gradient(to right, #000000, #00ff00)",
                },
                {
                  label: "Azul (Blue Channel)",
                  bg: "linear-gradient(to right, #000000, #0000ff)",
                },
              ].map((ramp) => (
                <div key={ramp.label}>
                  <span className="text-[11px] font-mono text-slate-400 block mb-1">
                    {ramp.label}
                  </span>
                  <div
                    style={{ backgroundImage: ramp.bg }}
                    className="w-full h-11 rounded-xl border border-slate-700"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Teste de Subamostragem de Croma 4:4:4 */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
            <h2 className="text-base font-bold text-slate-100 mb-1">
              Nitidez de Texto &amp; Subamostragem de Croma (4:4:4 vs 4:2:0)
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Se as linhas coloridas abaixo parecerem borradas ou ilegíveis, a placa de vídeo ou TV está comprimindo o sinal em YCbCr 4:2:0/4:2:2 em vez de RGB / 4:4:4 completo.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
              <div className="p-4 rounded-xl bg-[#0000FF] text-[#FF0000] font-bold tracking-wider leading-relaxed border border-slate-700">
                CHROMA 4:4:4 TEST — TEXT NITIDEZ 1PX
                <br />
                ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789
              </div>
              <div className="p-4 rounded-xl bg-[#FF0000] text-[#00FFFF] font-bold tracking-wider leading-relaxed border border-slate-700">
                RGB FULL RANGE — CONTRASTE CROMÁTICO
                <br />
                abcdefghijklmnopqrstuvwxyz !@#$%&amp;*()
              </div>
            </div>
          </div>
        </div>
      )}
      <GuidedStep readings={[
        { id: "monitor", label: "Monitor", evidence: specs ? `${specs.width} × ${specs.height} · ${specs.colorDepth} bits · ${specs.gamut} · Taxa observada: ${fps || "—"} FPS` : "" },
      ]} />
    </div>
  );
}