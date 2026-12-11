"use client";

import { GuidedStep, GuideContext } from "../components/GuidedStep";

import { useContext, useState, useEffect, useMemo } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Keyboard,
  CheckCircle2,
  RotateCcw,
  Volume2,
  Volume1,
  VolumeX,
  Play,
  Pause,
  Square,
  SkipForward,
  SkipBack,
  Home,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Moon,
  Sun,
  Printer,
  ChevronsUpDown,
} from "lucide-react";
import styles from "./Teclado.module.css";

interface KeyInfo {
  key: string;
  code: string;
  keyCode: number;
  isNumpad: boolean;
}

interface KeyDef {
  code: string;
  label: string;
  width?: string;
  height?: string;
  altCodes?: string[];
  icon?: LucideIcon;
  secondaryIcon?: LucideIcon;
}

// Zona visual da tecla: modificadoras e atalhos auxiliares ganham um tom mais discreto
function zoneClass(code: string, isMedia = false): string {
  if (
    isMedia ||
    /^(Escape|Tab|CapsLock|Backspace|Enter|NumpadEnter|Space|ContextMenu|NumLock)$/.test(code) ||
    /^(Shift|Control|Alt|Meta|OS)(Left|Right)$/.test(code)
  ) {
    return styles.mod;
  }
  return "";
}

// Bloco Alfanumérico Principal (Layout ABNT2)
const MAIN_ROWS: KeyDef[][] = [
  [
    { code: "Escape", label: "Esc", width: "w-14" },
    { code: "F1", label: "F1" },
    { code: "F2", label: "F2" },
    { code: "F3", label: "F3" },
    { code: "F4", label: "F4" },
    { code: "F5", label: "F5" },
    { code: "F6", label: "F6" },
    { code: "F7", label: "F7" },
    { code: "F8", label: "F8" },
    { code: "F9", label: "F9" },
    { code: "F10", label: "F10" },
    { code: "F11", label: "F11" },
    { code: "F12", label: "F12" },
  ],
  [
    { code: "Backquote", label: "' \"" },
    { code: "Digit1", label: "1 !" },
    { code: "Digit2", label: "2 @" },
    { code: "Digit3", label: "3 #" },
    { code: "Digit4", label: "4 $" },
    { code: "Digit5", label: "5 %" },
    { code: "Digit6", label: "6 ¨" },
    { code: "Digit7", label: "7 &" },
    { code: "Digit8", label: "8 *" },
    { code: "Digit9", label: "9 (" },
    { code: "Digit0", label: "0 )" },
    { code: "Minus", label: "- _" },
    { code: "Equal", label: "= +" },
    { code: "Backspace", label: "Backspace", width: "w-24" },
  ],
  [
    { code: "Tab", label: "Tab", width: "w-16" },
    { code: "KeyQ", label: "Q" },
    { code: "KeyW", label: "W" },
    { code: "KeyE", label: "E" },
    { code: "KeyR", label: "R" },
    { code: "KeyT", label: "T" },
    { code: "KeyY", label: "Y" },
    { code: "KeyU", label: "U" },
    { code: "KeyI", label: "I" },
    { code: "KeyO", label: "O" },
    { code: "KeyP", label: "P" },
    { code: "BracketLeft", label: "´ `" },
    { code: "BracketRight", label: "[ {" },
    { code: "Enter", label: "Enter", width: "w-20" },
  ],
  [
    { code: "CapsLock", label: "Caps Lock", width: "w-20" },
    { code: "KeyA", label: "A" },
    { code: "KeyS", label: "S" },
    { code: "KeyD", label: "D" },
    { code: "KeyF", label: "F" },
    { code: "KeyG", label: "G" },
    { code: "KeyH", label: "H" },
    { code: "KeyJ", label: "J" },
    { code: "KeyK", label: "K" },
    { code: "KeyL", label: "L" },
    { code: "Semicolon", label: "Ç" },
    { code: "Quote", label: "~ ^" },
    { code: "Backslash", label: "] }" },
  ],
  [
    { code: "ShiftLeft", label: "Shift", width: "w-16" },
    { code: "IntlBackslash", label: "\\ |" },
    { code: "KeyZ", label: "Z" },
    { code: "KeyX", label: "X" },
    { code: "KeyC", label: "C" },
    { code: "KeyV", label: "V" },
    { code: "KeyB", label: "B" },
    { code: "KeyN", label: "N" },
    { code: "KeyM", label: "M" },
    { code: "Comma", label: ", <" },
    { code: "Period", label: ". >" },
    { code: "Slash", label: "; :" },
    { code: "IntlRo", label: "/ ? °" },
    { code: "ShiftRight", label: "Shift", width: "w-20" },
  ],
  [
    { code: "ControlLeft", label: "Ctrl", width: "w-16" },
    { code: "MetaLeft", label: "Win", width: "w-14", altCodes: ["MetaRight", "OSLeft"] },
    { code: "AltLeft", label: "Alt", width: "w-14" },
    { code: "Space", label: "Espaço", width: "flex-1" },
    { code: "AltRight", label: "AltGr", width: "w-14" },
    { code: "ContextMenu", label: "Menu", width: "w-14" },
    { code: "ControlRight", label: "Ctrl", width: "w-16" },
  ],
];

// Bloco de Navegação
const NAV_ROWS: KeyDef[][] = [
  [
    { code: "Insert", label: "Ins" },
    { code: "Home", label: "Home" },
    { code: "PageUp", label: "PgUp" },
  ],
  [
    { code: "Delete", label: "Del" },
    { code: "End", label: "End" },
    { code: "PageDown", label: "PgDn" },
  ],
];

// Setas Direcionais
const ARROW_ROWS: KeyDef[][] = [
  [{ code: "ArrowUp", label: "↑" }],
  [
    { code: "ArrowLeft", label: "←" },
    { code: "ArrowDown", label: "↓" },
    { code: "ArrowRight", label: "→" },
  ],
];

// Bloco Numérico Lateral (Numpad ABNT2)
const NUMPAD_ALL_KEYS: KeyDef[] = [
  { code: "NumLock", label: "Num" },
  { code: "NumpadDivide", label: "/" },
  { code: "NumpadMultiply", label: "*" },
  { code: "NumpadSubtract", label: "-" },
  { code: "Numpad7", label: "7" },
  { code: "Numpad8", label: "8" },
  { code: "Numpad9", label: "9" },
  { code: "NumpadAdd", label: "+" },
  { code: "Numpad4", label: "4" },
  { code: "Numpad5", label: "5" },
  { code: "Numpad6", label: "6" },
  { code: "Numpad1", label: "1" },
  { code: "Numpad2", label: "2" },
  { code: "Numpad3", label: "3" },
  { code: "NumpadEnter", label: "Enter" },
  { code: "Numpad0", label: "0" },
  { code: "NumpadDecimal", label: ", / .", altCodes: ["NumpadComma"] },
];

const NUMPAD_CODES = new Set([
  "NumLock",
  "Numpad0",
  "Numpad1",
  "Numpad2",
  "Numpad3",
  "Numpad4",
  "Numpad5",
  "Numpad6",
  "Numpad7",
  "Numpad8",
  "Numpad9",
  "NumpadAdd",
  "NumpadSubtract",
  "NumpadMultiply",
  "NumpadDivide",
  "NumpadDecimal",
  "NumpadComma",
  "NumpadEnter",
  "NumpadEqual",
]);

function isNumpadCode(code: string): boolean {
  return NUMPAD_CODES.has(code) || code.startsWith("Numpad");
}

// Grupos compactos de mídia e sistema (menores que as teclas principais)
const MEDIA_GROUPS: KeyDef[][] = [
  [
    { code: "AudioVolumeDown", label: "Volume -", altCodes: ["VolumeDown"], icon: Volume1 },
    { code: "AudioVolumeUp", label: "Volume +", altCodes: ["VolumeUp"], icon: Volume2 },
    { code: "AudioVolumeMute", label: "Mudo", altCodes: ["VolumeMute"], icon: VolumeX },
  ],
  [
    { code: "MediaTrackPrevious", label: "Faixa anterior", icon: SkipBack },
    { code: "MediaPlayPause", label: "Play / Pause", icon: Play, secondaryIcon: Pause },
    { code: "MediaStop", label: "Stop", icon: Square },
    { code: "MediaTrackNext", label: "Próxima faixa", icon: SkipForward },
  ],
  [
    { code: "BrowserBack", label: "Voltar", icon: ArrowLeft },
    { code: "BrowserForward", label: "Avançar", icon: ArrowRight },
    { code: "BrowserHome", label: "Início (Home)", icon: Home },
  ],
  [
    { code: "LaunchApp2", label: "Calculadora", icon: Calculator },
    { code: "PrintScreen", label: "Print Screen", icon: Printer },
    { code: "ScrollLock", label: "Scroll Lock", icon: ChevronsUpDown },
    { code: "Pause", label: "Pause / Break", icon: Pause },
    { code: "Sleep", label: "Suspender (Sleep)", icon: Moon },
    { code: "WakeUp", label: "Despertar (Wake)", icon: Sun },
  ],
].map((group) => group.map((k) => ({ ...k, width: "w-9", height: "h-8" })));

type Platform = "win" | "mac";

// Rótulos que mudam entre Windows e Mac
const MAC_LABELS: Record<string, string> = {
  MetaLeft: "⌘ Cmd",
  MetaRight: "⌘ Cmd",
  AltLeft: "⌥ Opt",
  AltRight: "⌥ Opt",
  ControlLeft: "⌃ Ctrl",
  ControlRight: "⌃ Ctrl",
  Backspace: "⌫ Delete",
  Enter: "Return",
};

function labelFor(k: KeyDef, platform: Platform): string {
  return platform === "mac" && MAC_LABELS[k.code] ? MAC_LABELS[k.code] : k.label;
}

const MODIFIER_GROUPS: { id: string; win: string; mac: string; codes: string[] }[] = [
  { id: "ctrl", win: "Ctrl", mac: "Control", codes: ["ControlLeft", "ControlRight"] },
  { id: "shift", win: "Shift", mac: "Shift", codes: ["ShiftLeft", "ShiftRight"] },
  { id: "alt", win: "Alt", mac: "Option", codes: ["AltLeft", "AltRight"] },
  { id: "meta", win: "Meta", mac: "Command", codes: ["MetaLeft", "MetaRight", "OSLeft", "OSRight"] },
];

export default function TesteTeclado() {
  const guided = useContext(GuideContext) !== null;
  const [activeKeys, setActiveKeys] = useState<Set<string>>(new Set());
  const [testedKeys, setTestedKeys] = useState<Set<string>>(new Set());
  const [lastKey, setLastKey] = useState<KeyInfo | null>(null);
  // O bloco numérico só aparece depois que uma tecla dele é pressionada
  const [hasNumpad, setHasNumpad] = useState<boolean>(false);
  const [platform, setPlatform] = useState<Platform>("win");

  // Restaura progresso da sessão
  useEffect(() => {
    try {
      if (guided) return;
      const saved = sessionStorage.getItem("flipware_teclado_tested");
      if (saved) {
        const parsed: string[] = JSON.parse(saved);
        setTestedKeys(new Set(parsed));
        if (parsed.some(isNumpadCode)) {
          setHasNumpad(true);
        }
      }
    } catch {}
  }, [guided]);

  // Salva progresso da sessão
  useEffect(() => {
    try {
      if (guided) return;
      sessionStorage.setItem(
        "flipware_teclado_tested",
        JSON.stringify(Array.from(testedKeys))
      );
    } catch {}
  }, [testedKeys, guided]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-guide], input, select, textarea, a, button")) return;
      e.preventDefault();
      e.stopPropagation();

      const numpadPressed = isNumpadCode(e.code);
      if (numpadPressed) {
        setHasNumpad(true);
      }

      setLastKey({
        key: e.key === " " ? "Space" : e.key,
        code: e.code,
        keyCode: e.keyCode,
        isNumpad: numpadPressed,
      });

      setActiveKeys((prev) => new Set(prev).add(e.code));
      setTestedKeys((prev) => new Set(prev).add(e.code));
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-guide], input, select, textarea, a, button")) return;
      e.preventDefault();
      e.stopPropagation();
      setActiveKeys((prev) => {
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };

    // Protege contra recarregamento acidental ao testar F5 / Ctrl+R
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (testedKeys.size > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    const handleBlur = () => setActiveKeys(new Set());

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    window.addEventListener("keyup", handleKeyUp, { capture: true });
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      window.removeEventListener("keyup", handleKeyUp, { capture: true });
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("blur", handleBlur);
    };
  }, [testedKeys.size]);

  const resetTest = () => {
    setActiveKeys(new Set());
    setTestedKeys(new Set());
    setLastKey(null);
    setHasNumpad(false);
    try {
      if (!guided) sessionStorage.removeItem("flipware_teclado_tested");
    } catch {}
  };

  // Teclas do teclado propriamente dito (definem o "Tudo certo!")
  const coreKeyDefs = useMemo(() => {
    const base = [
      ...MAIN_ROWS.flat(),
      ...NAV_ROWS.flat(),
      ...ARROW_ROWS.flat(),
    ];
    return hasNumpad ? [...base, ...NUMPAD_ALL_KEYS] : base;
  }, [hasNumpad]);

  const mediaKeyDefs = useMemo(() => MEDIA_GROUPS.flat(), []);

  const isKeyDefTested = (k: KeyDef) => {
    if (testedKeys.has(k.code)) return true;
    if (k.altCodes) {
      return k.altCodes.some((alt) => testedKeys.has(alt));
    }
    return false;
  };

  const isKeyDefActive = (k: KeyDef) => {
    if (activeKeys.has(k.code)) return true;
    if (k.altCodes) {
      return k.altCodes.some((alt) => activeKeys.has(alt));
    }
    return false;
  };

  const coreTested = coreKeyDefs.filter(isKeyDefTested).length;
  const mediaTested = mediaKeyDefs.filter(isKeyDefTested).length;
  const verifiedExpectedCount = coreTested + mediaTested;
  const totalExpectedCount = coreKeyDefs.length + mediaKeyDefs.length;
  const progressPct = Math.min(
    100,
    Math.round((verifiedExpectedCount / totalExpectedCount) * 100)
  );
  const isAllComplete = coreTested >= coreKeyDefs.length;

  const renderKey = (k: KeyDef) => {
    const isPressed = isKeyDefActive(k);
    const isTested = isKeyDefTested(k);
    const label = labelFor(k, platform);
    const Icon = k.icon;
    const SecondaryIcon = k.secondaryIcon;

    // "1 !" -> principal "1" e secundária "!" (segunda camada, como num teclado real)
    const parts = label.split(" ");
    const hasLegend = !Icon && parts.length >= 2 && parts.every((p) => p.length === 1);

    const stateClass = isPressed ? styles.pressed : isTested ? styles.tested : "";

    return (
      <div
        key={k.code}
        title={Icon ? `${label} (${k.code})` : `Código físico: ${k.code}`}
        aria-label={label}
        className={`${k.width || "w-11"} ${k.height || "h-11"} ${styles.key} ${zoneClass(
          k.code,
          Boolean(Icon)
        )} ${stateClass}`}
      >
        {Icon ? (
          <span className="inline-flex items-center justify-center gap-0.5 opacity-85">
            <Icon className="w-3.5 h-3.5" />
            {SecondaryIcon && <SecondaryIcon className="w-2.5 h-2.5" />}
          </span>
        ) : hasLegend ? (
          <>
            <span className={styles.legendTop}>{parts.slice(1).join(" ")}</span>
            <span className={styles.legendMain}>{parts[0]}</span>
          </>
        ) : (
          label
        )}
      </div>
    );
  };

  const renderRows = (rows: KeyDef[][], rowClass = "flex gap-1.5") =>
    rows.map((row, idx) => (
      <div key={idx} className={rowClass}>
        {row.map(renderKey)}
      </div>
    ));

  return (
    <div>
      {/* Cabeçalho */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
          <Keyboard className="w-7 h-7 text-emerald-400" />
          Diagnóstico de Teclado (ABNT2)
        </h1>
        <p className="text-slate-400 text-sm">
          Pressione cada tecla para validar os contatos. As teclas seguradas acendem em verde claro; as soltas ficam em verde escuro.
        </p>
      </div>

      {/* Barra de progresso, plataforma e reset */}
      <div className="p-4 mb-3 bg-slate-900 border border-slate-800 rounded-xl flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[220px]">
          <div className="text-sm text-slate-400 mb-2">
            <strong className="text-slate-100 font-mono">{verifiedExpectedCount}</strong> de{" "}
            <strong className="text-slate-100 font-mono">{totalExpectedCount}</strong> teclas testadas no total
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            aria-label="Progresso do teste de teclado"
            className="h-1.5 rounded-full bg-slate-800 overflow-hidden"
          >
            <div
              className="h-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div role="group" aria-label="Layout do sistema" className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
          {(["win", "mac"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              aria-pressed={platform === p}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                platform === p
                  ? "bg-emerald-500 text-on-fill"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {p === "win" ? "Win" : "Mac"}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetTest}
          className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-on-fill text-sm font-semibold rounded-lg flex items-center gap-1.5 transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Redefinir teste
        </button>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mb-3 px-1 text-xs text-slate-400">
        <span className="flex items-center gap-2"><span className={`${styles.swatch}`} />Não testada</span>
        <span className="flex items-center gap-2"><span className={`${styles.swatch} ${styles.swatchPressed}`} />Pressionada</span>
        <span className="flex items-center gap-2"><span className={`${styles.swatch} ${styles.swatchTested}`} />Testada</span>
      </div>

      {/* Banner ao concluir todas as teclas do teclado */}
      {isAllComplete && (
        <div className="p-4 mb-3 bg-emerald-950/70 border border-emerald-500/70 rounded-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-emerald-300">
                Tudo certo! As {coreKeyDefs.length} teclas do teclado foram testadas com sucesso.
              </h2>
              <p className="text-xs text-emerald-200/80">
                Nenhuma falha de contato ou tecla travada detectada. As teclas de mídia e sistema abaixo são opcionais.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetTest}
            className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-xs rounded-lg transition cursor-pointer"
          >
            Testar Outro Teclado
          </button>
        </div>
      )}

      {/* Tecla pressionada, modificadores e anti-ghosting */}
      <div className="p-4 mb-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Pressionado:</span>
        <span className="text-lg font-bold text-slate-100 font-mono min-w-[9ch] truncate">
          {lastKey ? lastKey.key : "Aguardando entrada..."}
        </span>
        <span className="px-3 py-1 rounded-full border border-slate-700 bg-slate-950 text-xs font-mono text-slate-400">
          Code: <span className="text-slate-200">{lastKey ? lastKey.code : "—"}</span>
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span
            title="Teclas pressionadas ao mesmo tempo (teste de anti-ghosting)"
            className="px-3 py-1 rounded-full border border-slate-700 bg-slate-950 text-[11px] font-mono text-slate-400"
          >
            Simultâneas: <span className="text-slate-200">{activeKeys.size}</span>
          </span>
          {MODIFIER_GROUPS.map((m) => {
            const on = m.codes.some((c) => activeKeys.has(c));
            return (
              <span
                key={m.id}
                className={`px-3 py-1 rounded-full border text-[11px] font-mono font-semibold transition-colors ${
                  on
                    ? "bg-emerald-400 text-on-fill border-emerald-300"
                    : "bg-slate-950 text-slate-500 border-slate-700"
                }`}
              >
                {platform === "win" ? m.win : m.mac}
              </span>
            );
          })}
        </div>
      </div>

      {/* Chassi do teclado */}
      <div className={`p-5 pb-6 overflow-x-auto ${styles.chassis}`}>
        <div
          className={`${
            hasNumpad ? "min-w-[1080px]" : "min-w-[880px]"
          } flex gap-5 justify-center`}
        >
          {/* Bloco Alfanumérico Principal */}
          <div className="flex flex-col gap-1.5">{renderRows(MAIN_ROWS)}</div>

          {/* Navegação e setas */}
          <div className="flex flex-col justify-between">
            <div className="flex flex-col gap-1.5">
              <div className={styles.blockTitle}>Navegação</div>
              {renderRows(NAV_ROWS)}
            </div>
            <div className="flex flex-col items-center gap-1.5 mt-4">
              {renderRows(ARROW_ROWS)}
            </div>
          </div>

          {/* Bloco numérico: aparece ao pressionar uma tecla dele */}
          {hasNumpad && (
            <div className="flex flex-col gap-1.5 pl-2 border-l border-slate-800">
              <div className={styles.blockTitle}>Teclado numérico</div>

              <div className="flex gap-1.5">
                {renderKey({ code: "NumLock", label: "Num" })}
                {renderKey({ code: "NumpadDivide", label: "/" })}
                {renderKey({ code: "NumpadMultiply", label: "*" })}
                {renderKey({ code: "NumpadSubtract", label: "-" })}
              </div>

              <div className="flex gap-1.5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex gap-1.5">
                    {renderKey({ code: "Numpad7", label: "7" })}
                    {renderKey({ code: "Numpad8", label: "8" })}
                    {renderKey({ code: "Numpad9", label: "9" })}
                  </div>
                  <div className="flex gap-1.5">
                    {renderKey({ code: "Numpad4", label: "4" })}
                    {renderKey({ code: "Numpad5", label: "5" })}
                    {renderKey({ code: "Numpad6", label: "6" })}
                  </div>
                </div>
                {renderKey({ code: "NumpadAdd", label: "+", height: "h-[94px]" })}
              </div>

              <div className="flex gap-1.5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex gap-1.5">
                    {renderKey({ code: "Numpad1", label: "1" })}
                    {renderKey({ code: "Numpad2", label: "2" })}
                    {renderKey({ code: "Numpad3", label: "3" })}
                  </div>
                  <div className="flex gap-1.5">
                    {renderKey({ code: "Numpad0", label: "0", width: "w-[94px]" })}
                    {renderKey({
                      code: "NumpadDecimal",
                      label: ", / .",
                      altCodes: ["NumpadComma"],
                    })}
                  </div>
                </div>
                {renderKey({ code: "NumpadEnter", label: "Enter", height: "h-[94px]" })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Faixa compacta de teclas de mídia e sistema */}
      <div className="mt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5 px-1">
          <h2 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Teclas de mídia e sistema
          </h2>
          <span className="text-[11px] text-slate-500">
            Alguns atalhos do sistema não chegam ao navegador
          </span>
        </div>

        <div className={`px-4 py-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 ${styles.chassis}`}>
          {MEDIA_GROUPS.map((group, groupIdx) => (
            <div key={groupIdx} className="flex items-center gap-1">
              {group.map(renderKey)}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-3 text-center text-[11px] text-slate-500">
        Pressione qualquer tecla para começar. O bloco numérico aparece quando você pressiona uma tecla dele.
      </p>
      <GuidedStep readings={[
        { id: "teclado", label: "Teclado", evidence: testedKeys.size ? `Teclas distintas (${testedKeys.size}): ${[...testedKeys].join(", ")}` : "" },
      ]} />
    </div>
  );
}