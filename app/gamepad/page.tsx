"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Gamepad2,
  RotateCcw,
  CheckCircle2,
  Vibrate,
  Crosshair,
  Sliders,
  Activity,
} from "lucide-react";

type ControllerModel = "xbox" | "ps4" | "ps5";

interface GamepadState {
  id: string;
  index: number;
  mapping: string;
  buttons: { pressed: boolean; value: number }[];
  axes: number[];
  hasVibration: boolean;
}

interface StickCalibration {
  offsetX: number;
  offsetY: number;
  sectors: (number | null)[];
  trail: { x: number; y: number }[];
}

const MODEL_BUTTON_NAMES: Record<ControllerModel, Record<number, string>> = {
  xbox: {
    0: "A",
    1: "B",
    2: "X",
    3: "Y",
    4: "LB",
    5: "RB",
    6: "LT",
    7: "RT",
    8: "View",
    9: "Menu",
    10: "LS (L3)",
    11: "RS (R3)",
    12: "D-Pad ↑",
    13: "D-Pad ↓",
    14: "D-Pad ←",
    15: "D-Pad →",
    16: "Xbox",
  },
  ps4: {
    0: "✕ (Cruz)",
    1: "○ (Círculo)",
    2: "□ (Quadrado)",
    3: "△ (Triângulo)",
    4: "L1",
    5: "R1",
    6: "L2",
    7: "R2",
    8: "Share",
    9: "Options",
    10: "L3",
    11: "R3",
    12: "D-Pad ↑",
    13: "D-Pad ↓",
    14: "D-Pad ←",
    15: "D-Pad →",
    16: "PS",
    17: "Touchpad",
  },
  ps5: {
    0: "✕ (Cruz)",
    1: "○ (Círculo)",
    2: "□ (Quadrado)",
    3: "△ (Triângulo)",
    4: "L1",
    5: "R1",
    6: "L2",
    7: "R2",
    8: "Create",
    9: "Options",
    10: "L3",
    11: "R3",
    12: "D-Pad ↑",
    13: "D-Pad ↓",
    14: "D-Pad ←",
    15: "D-Pad →",
    16: "PS",
    17: "Touchpad",
    18: "Mute",
  },
};

function detectControllerModel(id: string): ControllerModel {
  const lower = id.toLowerCase();
  if (
    lower.includes("dualsense") ||
    lower.includes("ps5") ||
    lower.includes("0ce6") ||
    lower.includes("0df2")
  ) {
    return "ps5";
  }
  if (
    lower.includes("dualshock") ||
    lower.includes("ps4") ||
    lower.includes("054c") ||
    lower.includes("05c4") ||
    lower.includes("09cc") ||
    lower.includes("playstation") ||
    lower.includes("wireless controller")
  ) {
    return "ps4";
  }
  return "xbox";
}

function createEmptyCalibration(): StickCalibration {
  return {
    offsetX: 0,
    offsetY: 0,
    sectors: new Array(8).fill(null),
    trail: [],
  };
}

function computeCircularityError(sectors: (number | null)[]): {
  testedSectors: number;
  avgErrorPct: number | null;
} {
  const valid = sectors.filter((v): v is number => v !== null);
  if (valid.length === 0) return { testedSectors: 0, avgErrorPct: null };

  const totalError = valid.reduce((acc, r) => acc + Math.abs(r - 1.0) * 100, 0);
  return {
    testedSectors: valid.length,
    avgErrorPct: Number((totalError / valid.length).toFixed(1)),
  };
}

export default function TesteGamepad() {
  const [gamepads, setGamepads] = useState<GamepadState[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [modelOverride, setModelOverride] = useState<ControllerModel | "auto">("auto");
  const [deadzone, setDeadzone] = useState<number>(0.05);
  const [vibratingMode, setVibratingMode] = useState<"none" | "dual" | "strong" | "weak">("none");

  const [testedButtons, setTestedButtons] = useState<Set<number>>(new Set());
  const [buttonCounts, setButtonCounts] = useState<Record<number, number>>({});
  const prevPressedRef = useRef<Record<number, boolean>>({});

  const leftCalRef = useRef<StickCalibration>(createEmptyCalibration());
  const rightCalRef = useRef<StickCalibration>(createEmptyCalibration());
  const [, setTick] = useState<number>(0);

  const requestRef = useRef<number | null>(null);

  const updateStickTelemetry = useCallback(
    (cal: StickCalibration, rawX: number, rawY: number) => {
      const x = Math.max(-1, Math.min(1, rawX - cal.offsetX));
      const y = Math.max(-1, Math.min(1, rawY - cal.offsetY));
      const mag = Math.hypot(x, y);

      if (mag > 0.12) {
        const last = cal.trail[cal.trail.length - 1];
        if (!last || Math.hypot(x - last.x, y - last.y) > 0.03) {
          cal.trail = [...cal.trail.slice(-65), { x, y }];
        }
      }

      if (mag >= 0.72) {
        const angle = Math.atan2(y, x);
        const normalized = (angle + Math.PI) / (2 * Math.PI);
        const sectorIdx = Math.min(7, Math.floor(normalized * 8));
        const currentBest = cal.sectors[sectorIdx];
        if (currentBest === null || mag > currentBest) {
          cal.sectors[sectorIdx] = mag;
        }
      }

      return { x, y, mag };
    },
    []
  );

  useEffect(() => {
    const scanGamepads = () => {
      const rawGamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      const activeList: GamepadState[] = [];

      for (const gp of rawGamepads) {
        if (gp) {
          activeList.push({
            id: gp.id,
            index: gp.index,
            mapping: gp.mapping || "padrão",
            buttons: gp.buttons.map((b) => ({
              pressed: b.pressed,
              value: b.value,
            })),
            axes: [...gp.axes],
            hasVibration: Boolean(gp.vibrationActuator),
          });
        }
      }

      setGamepads(activeList);

      const target =
        activeList.find((g) => g.index === selectedIndex) || activeList[0] || null;

      if (target) {
        let changed = false;
        const nextTested = new Set<number>();

        target.buttons.forEach((btn, idx) => {
          const wasPressed = Boolean(prevPressedRef.current[idx]);
          if (btn.pressed && !wasPressed) {
            changed = true;
            nextTested.add(idx);
            setButtonCounts((prev) => ({
              ...prev,
              [idx]: (prev[idx] || 0) + 1,
            }));
          }
          prevPressedRef.current[idx] = btn.pressed;
        });

        if (changed) {
          setTestedButtons((prev) => {
            const merged = new Set(prev);
            nextTested.forEach((id) => merged.add(id));
            return merged;
          });
        }

        updateStickTelemetry(leftCalRef.current, target.axes[0] ?? 0, target.axes[1] ?? 0);
        updateStickTelemetry(rightCalRef.current, target.axes[2] ?? 0, target.axes[3] ?? 0);
        setTick((t) => (t + 1) % 10000);
      }

      requestRef.current = requestAnimationFrame(scanGamepads);
    };

    requestRef.current = requestAnimationFrame(scanGamepads);

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [selectedIndex, updateStickTelemetry]);

  const currentGp =
    gamepads.find((g) => g.index === selectedIndex) || gamepads[0] || null;

  const activeModel: ControllerModel =
    modelOverride !== "auto"
      ? modelOverride
      : currentGp
      ? detectControllerModel(currentGp.id)
      : "xbox";

  const buttonNames = MODEL_BUTTON_NAMES[activeModel];
  const isPlayStation = activeModel === "ps4" || activeModel === "ps5";

  const triggerVibration = async (mode: "dual" | "strong" | "weak") => {
    if (!currentGp) return;
    const rawGp = navigator.getGamepads()[currentGp.index];
    if (rawGp && rawGp.vibrationActuator) {
      setVibratingMode(mode);
      const strongMagnitude = mode === "dual" || mode === "strong" ? 1.0 : 0.0;
      const weakMagnitude = mode === "dual" || mode === "weak" ? 1.0 : 0.0;

      try {
        await rawGp.vibrationActuator.playEffect("dual-rumble", {
          startDelay: 0,
          duration: 750,
          weakMagnitude,
          strongMagnitude,
        });
      } catch (err) {
        console.error("Erro ao vibrar controle:", err);
      } finally {
        setTimeout(() => setVibratingMode("none"), 750);
      }
    }
  };

  const calibrateCenter = () => {
    if (!currentGp) return;
    leftCalRef.current.offsetX = currentGp.axes[0] ?? 0;
    leftCalRef.current.offsetY = currentGp.axes[1] ?? 0;
    rightCalRef.current.offsetX = currentGp.axes[2] ?? 0;
    rightCalRef.current.offsetY = currentGp.axes[3] ?? 0;
  };

  const resetTest = () => {
    setTestedButtons(new Set());
    setButtonCounts({});
    prevPressedRef.current = {};
    leftCalRef.current = createEmptyCalibration();
    rightCalRef.current = createEmptyCalibration();
  };

  const leftX = Math.max(-1, Math.min(1, (currentGp?.axes[0] ?? 0) - leftCalRef.current.offsetX));
  const leftY = Math.max(-1, Math.min(1, (currentGp?.axes[1] ?? 0) - leftCalRef.current.offsetY));
  const rightX = Math.max(-1, Math.min(1, (currentGp?.axes[2] ?? 0) - rightCalRef.current.offsetX));
  const rightY = Math.max(-1, Math.min(1, (currentGp?.axes[3] ?? 0) - rightCalRef.current.offsetY));

  const leftMag = Math.hypot(leftX, leftY);
  const rightMag = Math.hypot(rightX, rightY);

  const leftCirc = computeCircularityError(leftCalRef.current.sectors);
  const rightCirc = computeCircularityError(rightCalRef.current.sectors);

  const standardCount = currentGp ? Math.min(16, currentGp.buttons.length) : 16;
  const testedStandardCount = Array.from(testedButtons).filter((id) => id < standardCount).length;
  const isAllStandardTested = currentGp !== null && testedStandardCount >= standardCount;

  // Helpers para o desenho vetorial SVG
  const isBtnPressed = (idx: number) => Boolean(currentGp?.buttons[idx]?.pressed);
  const btnValue = (idx: number) => currentGp?.buttons[idx]?.value ?? 0;

  const svgFill = (idx: number, defaultFill = "#1e293b") => {
    if (isBtnPressed(idx)) return "#34d399";
    if (testedButtons.has(idx)) return "#064e3b";
    return defaultFill;
  };

  const svgStroke = (idx: number, defaultStroke = "#475569") => {
    if (isBtnPressed(idx)) return "#a7f3d0";
    if (testedButtons.has(idx)) return "#10b981";
    return defaultStroke;
  };

  const svgText = (idx: number, defaultColor = "#cbd5e1") => {
    if (isBtnPressed(idx)) return "#020617";
    if (testedButtons.has(idx)) return "#6ee7b7";
    return defaultColor;
  };

  const ltVal = btnValue(6);
  const rtVal = btnValue(7);

  return (
    <div>
      {/* Cabeçalho */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
            <Gamepad2 className="w-7 h-7 text-emerald-400" />
            Diagnóstico de Gamepad &amp; Controles
          </h1>
          <p className="text-slate-400 text-sm">
            Conecte um controle via USB ou Bluetooth e pressione qualquer botão para ativar a telemetria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Seletor de Layout Visual */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "xbox", label: "Xbox" },
                { id: "ps4", label: "PS4" },
                { id: "ps5", label: "PS5" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setModelOverride(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  modelOverride === opt.id
                    ? "bg-sky-500 text-on-fill"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {gamepads.length > 1 && (
            <select
              value={currentGp?.index ?? 0}
              onChange={(e) => {
                setSelectedIndex(Number(e.target.value));
                resetTest();
              }}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-slate-200"
            >
              {gamepads.map((gp) => (
                <option key={gp.index} value={gp.index}>
                  Controle #{gp.index + 1}: {gp.id.slice(0, 28)}
                </option>
              ))}
            </select>
          )}

          {currentGp && (
            <>
              <button
                onClick={calibrateCenter}
                title="Define a posição atual em repouso como centro (0.0000)"
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-xl flex items-center gap-1.5 transition cursor-pointer"
              >
                <Crosshair className="w-4 h-4 text-sky-400" />
                Zerar Centro
              </button>

              <button
                onClick={resetTest}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm rounded-xl flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Resetar Teste
              </button>
            </>
          )}
        </div>
      </div>

      {!currentGp ? (
        <div className="p-12 bg-slate-900/70 border-2 border-dashed border-slate-800 rounded-2xl text-center">
          <Gamepad2 className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-lg font-semibold text-slate-300 mb-2">
            Nenhum controle detectado no momento
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Por segurança, os navegadores só liberam a leitura do controle após você conectá-lo e{" "}
            <strong className="text-slate-300">pressionar qualquer botão</strong> nele.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Banner de Conclusão */}
          {isAllStandardTested && (
            <div className="p-4 bg-emerald-950/70 border border-emerald-500/70 rounded-2xl flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-emerald-300">
                    Tudo certo! Todos os {standardCount} botões principais do controle responderam.
                  </h2>
                  <p className="text-xs text-emerald-200/80">
                    Gire os analógicos em 360° para conferir a circularidade e o retorno ao centro.
                  </p>
                </div>
              </div>
              <button
                onClick={resetTest}
                className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-xs rounded-lg transition cursor-pointer"
              >
                Testar Outro Controle
              </button>
            </div>
          )}

          {/* Barra de Identificação + Deadzone + Motores de Vibração */}
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl flex flex-wrap justify-between items-center gap-4">
            <div>
              <span className="text-xs uppercase text-emerald-400 font-semibold">
                Layout:{" "}
                {activeModel === "ps5"
                  ? "PlayStation 5 (DualSense)"
                  : activeModel === "ps4"
                  ? "PlayStation 4 (DualShock 4)"
                  : "Xbox / XInput"}{" "}
                • Mapeamento: {currentGp.mapping}
              </span>
              <h2 className="text-lg font-mono font-bold text-slate-100 mt-0.5 break-all">
                {currentGp.id}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="bg-slate-950/80 border border-slate-800 px-3.5 py-2 rounded-xl">
                <label className="text-xs text-slate-400 flex items-center justify-between gap-3 mb-1">
                  <span className="flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    Deadzone:
                  </span>
                  <strong className="font-mono text-amber-400">
                    {(deadzone * 100).toFixed(0)}%
                  </strong>
                </label>
                <input
                  type="range"
                  min="0.01"
                  max="0.25"
                  step="0.01"
                  value={deadzone}
                  onChange={(e) => setDeadzone(parseFloat(e.target.value))}
                  className="w-32 accent-emerald-400 cursor-pointer block"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                <button
                  onClick={() => triggerVibration("strong")}
                  disabled={!currentGp.hasVibration || vibratingMode !== "none"}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  Motor Grave (L)
                </button>
                <button
                  onClick={() => triggerVibration("weak")}
                  disabled={!currentGp.hasVibration || vibratingMode !== "none"}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  Motor Agudo (R)
                </button>
                <button
                  onClick={() => triggerVibration("dual")}
                  disabled={!currentGp.hasVibration || vibratingMode !== "none"}
                  className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-on-fill font-bold text-xs rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Vibrate className="w-3.5 h-3.5" />
                  {vibratingMode !== "none"
                    ? "Vibrando..."
                    : currentGp.hasVibration
                    ? "Dual Rumble"
                    : "Sem Vibração"}
                </button>
              </div>
            </div>
          </div>

          {/* Desenho Anatômico Vetorial (SVG) por Modelo */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center">
            <svg
              viewBox="0 0 800 490"
              className="w-full max-w-2xl mx-auto select-none drop-shadow-2xl"
            >
              {/* Gatilhos Analógicos Superiores (LT/L2 e RT/R2) */}
              <g>
                <path
                  d="M 152 24 Q 202 14 252 24 L 258 50 L 146 50 Z"
                  fill="#090d16"
                  stroke="#334155"
                  strokeWidth="2"
                />
                <rect
                  x="148"
                  y="24"
                  width={108 * ltVal}
                  height="25"
                  rx="6"
                  fill="#34d399"
                  opacity={0.75}
                />
                <text
                  x="202"
                  y="41"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "L2" : "LT"} {Math.round(ltVal * 100)}%
                </text>

                <path
                  d="M 548 24 Q 598 14 648 24 L 654 50 L 542 50 Z"
                  fill="#090d16"
                  stroke="#334155"
                  strokeWidth="2"
                />
                <rect
                  x={544 + 108 * (1 - rtVal)}
                  y="24"
                  width={108 * rtVal}
                  height="25"
                  rx="6"
                  fill="#34d399"
                  opacity={0.75}
                />
                <text
                  x="598"
                  y="41"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "R2" : "RT"} {Math.round(rtVal * 100)}%
                </text>
              </g>

              {/* Botões de Ombro (LB/L1 e RB/R1) */}
              <g>
                <path
                  d="M 134 66 Q 202 48 268 66 L 263 90 Q 202 78 139 90 Z"
                  fill={svgFill(4)}
                  stroke={svgStroke(4)}
                  strokeWidth="2"
                />
                <text
                  x="202"
                  y="78"
                  textAnchor="middle"
                  fill={svgText(4)}
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "L1" : "LB"}
                </text>

                <path
                  d="M 532 66 Q 598 48 666 66 L 661 90 Q 598 78 537 90 Z"
                  fill={svgFill(5)}
                  stroke={svgStroke(5)}
                  strokeWidth="2"
                />
                <text
                  x="598"
                  y="78"
                  textAnchor="middle"
                  fill={svgText(5)}
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "R1" : "RB"}
                </text>
              </g>

              {/* Silhueta Anatômica da Carcaça */}
              {activeModel === "ps5" ? (
                <g>
                  {/* Corpo DualSense em duas camadas com abas pontiagudas */}
                  <path
                    d="M 150 92 Q 250 84 400 84 Q 550 84 650 92 C 712 114 756 260 734 415 C 722 468 676 474 644 424 L 566 306 Q 400 294 234 306 L 156 424 C 124 474 78 468 66 415 C 44 260 88 114 150 92 Z"
                    fill="#090d16"
                    stroke="#38bdf8"
                    strokeOpacity="0.5"
                    strokeWidth="3"
                  />
                  {/* Linha de contorno interna característica do DualSense */}
                  <path
                    d="M 272 90 L 304 186 L 496 186 L 528 90 M 234 306 Q 400 268 566 306"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="2"
                  />
                </g>
              ) : activeModel === "ps4" ? (
                <g>
                  {/* Corpo DualShock 4 com punhos cilíndricos arredondados */}
                  <path
                    d="M 158 94 Q 250 88 400 88 Q 550 88 642 94 C 698 118 734 252 714 388 C 702 444 656 450 628 404 L 560 296 Q 400 286 240 296 L 172 404 C 144 450 98 444 86 388 C 66 252 102 118 158 94 Z"
                    fill="#090d16"
                    stroke="#818cf8"
                    strokeOpacity="0.5"
                    strokeWidth="3"
                  />
                  <path
                    d="M 284 90 L 302 182 L 498 182 L 516 90"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="2"
                  />
                </g>
              ) : (
                <g>
                  {/* Corpo Xbox Series / One com topo arqueado */}
                  <path
                    d="M 148 94 Q 260 72 400 72 Q 540 72 652 94 C 714 120 750 260 726 398 C 712 456 664 462 634 414 L 562 300 Q 400 290 238 300 L 166 414 C 136 462 88 456 74 398 C 50 260 86 120 148 94 Z"
                    fill="#090d16"
                    stroke="#34d399"
                    strokeOpacity="0.45"
                    strokeWidth="3"
                  />
                </g>
              )}

              {/* Touchpad Central (PS4 e PS5) */}
              {isPlayStation && (
                <g>
                  <path
                    d="M 294 92 L 506 92 L 492 178 L 308 178 Z"
                    fill={svgFill(17, "#0f172a")}
                    stroke={svgStroke(17, activeModel === "ps5" ? "#38bdf8" : "#6366f1")}
                    strokeWidth="2.5"
                  />
                  <text
                    x="400"
                    y="140"
                    textAnchor="middle"
                    fill={svgText(17, "#64748b")}
                    fontSize="11"
                    fontFamily="monospace"
                  >
                    TOUCHPAD
                  </text>
                </g>
              )}

              {/* D-Pad Cruz (Superior no PS4/PS5, Inferior no Xbox) */}
              <g transform={isPlayStation ? "translate(192, 178)" : "translate(262, 252)"}>
                {/* Base circular do D-Pad */}
                <circle cx="0" cy="0" r="46" fill="#0f172a" stroke="#1e293b" strokeWidth="1.5" />
                {/* Cima (12) */}
                <path
                  d="M -13 -14 L -13 -38 Q 0 -43 13 -38 L 13 -14 Z"
                  fill={svgFill(12)}
                  stroke={svgStroke(12)}
                  strokeWidth="2"
                />
                {/* Baixo (13) */}
                <path
                  d="M -13 14 L -13 38 Q 0 43 13 38 L 13 14 Z"
                  fill={svgFill(13)}
                  stroke={svgStroke(13)}
                  strokeWidth="2"
                />
                {/* Esquerda (14) */}
                <path
                  d="M -14 -13 L -38 -13 Q -43 0 -38 13 L -14 13 Z"
                  fill={svgFill(14)}
                  stroke={svgStroke(14)}
                  strokeWidth="2"
                />
                {/* Direita (15) */}
                <path
                  d="M 14 -13 L 38 -13 Q 43 0 38 13 L 14 13 Z"
                  fill={svgFill(15)}
                  stroke={svgStroke(15)}
                  strokeWidth="2"
                />
                <rect x="-12" y="-12" width="24" height="24" fill="#1e293b" />
              </g>

              {/* Botões de Ação (Y/△, B/○, A/✕, X/□) */}
              <g transform="translate(608, 178)">
                <circle cx="0" cy="0" r="52" fill="#0f172a" stroke="#1e293b" strokeWidth="1.5" />

                {/* Topo: Y (3) ou △ (3) */}
                <circle
                  cx="0"
                  cy="-33"
                  r="16"
                  fill={svgFill(3)}
                  stroke={svgStroke(3, isPlayStation ? "#34d399" : "#fbbf24")}
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y="-28"
                  textAnchor="middle"
                  fill={svgText(3, isPlayStation ? "#34d399" : "#fbbf24")}
                  fontSize="14"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "△" : "Y"}
                </text>

                {/* Direita: B (1) ou ○ (1) */}
                <circle
                  cx="33"
                  cy="0"
                  r="16"
                  fill={svgFill(1)}
                  stroke={svgStroke(1, "#f87171")}
                  strokeWidth="2.5"
                />
                <text
                  x="33"
                  y="5"
                  textAnchor="middle"
                  fill={svgText(1, "#f87171")}
                  fontSize="14"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "○" : "B"}
                </text>

                {/* Baixo: A (0) ou ✕ (0) */}
                <circle
                  cx="0"
                  cy="33"
                  r="16"
                  fill={svgFill(0)}
                  stroke={svgStroke(0, isPlayStation ? "#38bdf8" : "#34d399")}
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y="38"
                  textAnchor="middle"
                  fill={svgText(0, isPlayStation ? "#38bdf8" : "#34d399")}
                  fontSize="14"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "✕" : "A"}
                </text>

                {/* Esquerda: X (2) ou □ (2) */}
                <circle
                  cx="-33"
                  cy="0"
                  r="16"
                  fill={svgFill(2)}
                  stroke={svgStroke(2, isPlayStation ? "#f472b6" : "#38bdf8")}
                  strokeWidth="2.5"
                />
                <text
                  x="-33"
                  y="5"
                  textAnchor="middle"
                  fill={svgText(2, isPlayStation ? "#f472b6" : "#38bdf8")}
                  fontSize="14"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "□" : "X"}
                </text>
              </g>

              {/* Botões Centrais (Share/View, Home/PS/Xbox, Options/Menu + Mute PS5) */}
              <g>
                {/* Share / Create / View (8) */}
                <rect
                  x={isPlayStation ? 260 : 342}
                  y={isPlayStation ? 105 : 158}
                  width={isPlayStation ? 16 : 24}
                  height={isPlayStation ? 28 : 24}
                  rx="12"
                  fill={svgFill(8)}
                  stroke={svgStroke(8)}
                  strokeWidth="2"
                />

                {/* Home / PS / Xbox (16) */}
                <circle
                  cx="400"
                  cy={isPlayStation ? 206 : 118}
                  r="18"
                  fill={svgFill(16)}
                  stroke={svgStroke(16)}
                  strokeWidth="2.5"
                />
                <text
                  x="400"
                  y={isPlayStation ? 210 : 122}
                  textAnchor="middle"
                  fill={svgText(16)}
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPlayStation ? "PS" : "XBOX"}
                </text>

                {/* Options / Menu (9) */}
                <rect
                  x={isPlayStation ? 524 : 434}
                  y={isPlayStation ? 105 : 158}
                  width={isPlayStation ? 16 : 24}
                  height={isPlayStation ? 28 : 24}
                  rx="12"
                  fill={svgFill(9)}
                  stroke={svgStroke(9)}
                  strokeWidth="2"
                />

                {/* Botão Mute Exclusivo PS5 (18) */}
                {activeModel === "ps5" && (
                  <g>
                    <rect
                      x="382"
                      y="234"
                      width="36"
                      height="11"
                      rx="5.5"
                      fill={svgFill(18)}
                      stroke={svgStroke(18)}
                      strokeWidth="1.5"
                    />
                    <text
                      x="400"
                      y="256"
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="8"
                      fontFamily="monospace"
                    >
                      MUTE
                    </text>
                  </g>
                )}
              </g>

              {/* Analógico Esquerdo (Assimétrico no Xbox / Simétrico no PS4-PS5) */}
              <g transform={isPlayStation ? "translate(308, 256)" : "translate(192, 178)"}>
                <circle cx="0" cy="0" r="38" fill="#020617" stroke="#334155" strokeWidth="2.5" />
                <line x1="-32" y1="0" x2="32" y2="0" stroke="#1e293b" strokeWidth="1" />
                <line x1="0" y1="-32" x2="0" y2="32" stroke="#1e293b" strokeWidth="1" />
                <g transform={`translate(${leftX * 17}, ${leftY * 17})`}>
                  <circle
                    cx="0"
                    cy="0"
                    r="22"
                    fill={svgFill(10, "#1e293b")}
                    stroke={svgStroke(10, "#94a3b8")}
                    strokeWidth="2.5"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill={svgText(10, "#e2e8f0")}
                    fontSize="10"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {isPlayStation ? "L3" : "LS"}
                  </text>
                </g>
              </g>

              {/* Analógico Direito */}
              <g transform={isPlayStation ? "translate(492, 256)" : "translate(522, 252)"}>
                <circle cx="0" cy="0" r="38" fill="#020617" stroke="#334155" strokeWidth="2.5" />
                <line x1="-32" y1="0" x2="32" y2="0" stroke="#1e293b" strokeWidth="1" />
                <line x1="0" y1="-32" x2="0" y2="32" stroke="#1e293b" strokeWidth="1" />
                <g transform={`translate(${rightX * 17}, ${rightY * 17})`}>
                  <circle
                    cx="0"
                    cy="0"
                    r="22"
                    fill={svgFill(11, "#1e293b")}
                    stroke={svgStroke(11, "#94a3b8")}
                    strokeWidth="2.5"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill={svgText(11, "#e2e8f0")}
                    fontSize="10"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {isPlayStation ? "R3" : "RS"}
                  </text>
                </g>
              </g>
            </svg>
          </div>

          {/* Analógicos (Detector de Stick Drift + Circularidade 360°) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              {
                title: isPlayStation
                  ? "Analógico Esquerdo (L3)"
                  : "Analógico Esquerdo (LS)",
                x: leftX,
                y: leftY,
                mag: leftMag,
                cal: leftCalRef.current,
                circ: leftCirc,
              },
              {
                title: isPlayStation
                  ? "Analógico Direito (R3)"
                  : "Analógico Direito (RS)",
                x: rightX,
                y: rightY,
                mag: rightMag,
                cal: rightCalRef.current,
                circ: rightCirc,
              },
            ].map((stick) => {
              const isDrifting = stick.mag > deadzone;
              return (
                <div
                  key={stick.title}
                  className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center gap-6"
                >
                  <div className="relative w-44 h-44 rounded-full bg-slate-950 border-2 border-slate-700 flex items-center justify-center shrink-0">
                    <div className="absolute w-full h-[1px] bg-slate-800" />
                    <div className="absolute h-full w-[1px] bg-slate-800" />

                    <svg
                      viewBox="-1 -1 2 2"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      {stick.cal.trail.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="rgba(56, 189, 248, 0.55)"
                          strokeWidth="0.03"
                          points={stick.cal.trail.map((p) => `${p.x},${p.y}`).join(" ")}
                        />
                      )}
                    </svg>

                    <div
                      style={{
                        width: `${deadzone * 100 * 2}%`,
                        height: `${deadzone * 100 * 2}%`,
                      }}
                      className="absolute rounded-full border border-dashed border-amber-500/60 bg-amber-500/5"
                    />

                    <div
                      style={{
                        transform: `translate(${stick.x * 72}px, ${stick.y * 72}px)`,
                      }}
                      className={`w-4 h-4 rounded-full shadow-lg transition-transform duration-75 ${
                        isDrifting
                          ? "bg-emerald-400 shadow-emerald-400/60"
                          : "bg-sky-400 shadow-sky-400/60"
                      }`}
                    />
                  </div>

                  <div className="flex-1 w-full space-y-2 font-mono text-xs">
                    <h3 className="font-sans font-bold text-slate-100 text-base">
                      {stick.title}
                    </h3>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex justify-between p-2 bg-slate-950 rounded-lg border border-slate-800">
                        <span className="text-slate-400">Eixo X:</span>
                        <span className="text-slate-100">{stick.x.toFixed(4)}</span>
                      </div>
                      <div className="flex justify-between p-2 bg-slate-950 rounded-lg border border-slate-800">
                        <span className="text-slate-400">Eixo Y:</span>
                        <span className="text-slate-100">{stick.y.toFixed(4)}</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center p-2 bg-slate-950 rounded-lg border border-slate-800">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-sky-400" />
                        Erro Circular ({stick.circ.testedSectors}/8):
                      </span>
                      <span
                        className={`font-bold ${
                          stick.circ.avgErrorPct === null
                            ? "text-slate-500"
                            : stick.circ.avgErrorPct <= 8
                            ? "text-emerald-400"
                            : "text-amber-400"
                        }`}
                      >
                        {stick.circ.avgErrorPct !== null
                          ? `${stick.circ.avgErrorPct}%`
                          : "Gire 360°"}
                      </span>
                    </div>

                    <div className="pt-1 text-xs font-sans">
                      {isDrifting ? (
                        <span className="text-amber-400 font-medium">
                          ● Fora do centro (Desvio: {(stick.mag * 100).toFixed(1)}%)
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-medium">
                          ✓ Centralizado (Sem drift acima de {(deadzone * 100).toFixed(0)}%)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gatilhos Analógicos */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                label: isPlayStation
                  ? "Gatilho Esquerdo (L2)"
                  : "Gatilho Esquerdo (LT)",
                btn: currentGp.buttons[6],
              },
              {
                label: isPlayStation
                  ? "Gatilho Direito (R2)"
                  : "Gatilho Direito (RT)",
                btn: currentGp.buttons[7],
              },
            ].map((trigger) => {
              const rawVal = trigger.btn?.value ?? 0;
              const pct = Math.round(rawVal * 100);
              return (
                <div
                  key={trigger.label}
                  className="p-4 bg-slate-900 border border-slate-800 rounded-xl"
                >
                  <div className="flex justify-between text-xs font-semibold mb-2">
                    <span className="text-slate-300">{trigger.label}</span>
                    <span className="font-mono text-emerald-400">
                      {pct}% ({rawVal.toFixed(3)})
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-emerald-400 transition-all duration-75"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Grade de Todos os Botões */}
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h3 className="text-sm font-semibold text-slate-300">
                Botões Digitais &amp; Mapeamento ({currentGp.buttons.length} entradas)
              </h3>
              <span className="text-xs font-mono text-slate-400">
                Validados:{" "}
                <strong className="text-emerald-400">
                  {testedButtons.size} / {currentGp.buttons.length}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {currentGp.buttons.map((btn, idx) => {
                const isTested = testedButtons.has(idx);
                const count = buttonCounts[idx] || 0;

                let cardStyle = "bg-slate-950/70 text-slate-300 border-slate-800";
                if (btn.pressed) {
                  cardStyle =
                    "bg-emerald-400 text-on-fill border-emerald-300 font-bold scale-95 shadow-[0_0_12px_rgba(52,211,153,0.6)]";
                } else if (isTested) {
                  cardStyle = "bg-emerald-950/70 text-emerald-300 border-emerald-600/80";
                }

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border text-center transition-all duration-75 ${cardStyle}`}
                  >
                    <div className="flex justify-between items-center text-[10px] opacity-75 font-mono mb-0.5">
                      <span>B{idx}</span>
                      {count > 0 && <span>×{count}</span>}
                    </div>
                    <span className="text-xs font-semibold block truncate">
                      {buttonNames[idx] || `Botão ${idx}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <GuidedStep readings={[
        { id: "gamepad", label: "Gamepad", evidence: currentGp ? `${currentGp.id} · ${testedButtons.size} botões acionados · ${currentGp.axes.length} eixos detectados` : "Nenhum controle detectado ao concluir a etapa." },
      ]} />
    </div>
  );
}