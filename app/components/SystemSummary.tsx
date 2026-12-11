"use client";

import { useEffect, useState } from "react";
import { Cpu } from "lucide-react";

interface HardwareSnapshot {
  summary: string;
  details: string;
}

function detectOS(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Windows NT 10.0")) return "Windows 10/11";
  if (ua.includes("Windows")) return "Windows";
  if (ua.includes("Mac OS X")) return "macOS";
  if (ua.includes("Android")) return "Android";
  if (ua.includes("Linux")) return "Linux";
  return "SO desconhecido";
}

function cleanGpuName(raw: string): string {
  // Remove wrappers do ANGLE no Windows/Linux, ex.: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11...)"
  const angleMatch = raw.match(/ANGLE\s*\([^,]+,\s*([^,(]+)/i);
  const base = angleMatch ? angleMatch[1] : raw;
  return base
    .replace(/Direct3D\d+.*$/i, "")
    .replace(/OpenGL.*$/i, "")
    .replace(/\(TM\)|\(R\)/gi, "")
    .trim();
}

function detectGPU(): string | null {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return null;

    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return null;

    const rawRenderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    if (typeof rawRenderer !== "string" || !rawRenderer) return null;

    const cleaned = cleanGpuName(rawRenderer);
    return cleaned.length > 34 ? `${cleaned.slice(0, 32)}…` : cleaned;
  } catch {
    return null;
  }
}

function collectHardwareInfo(): HardwareSnapshot {
  const os = detectOS();
  const threads = navigator.hardwareConcurrency;
  const deviceMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const resolution = `${window.screen.width}×${window.screen.height}`;
  const gpu = detectGPU();

  // Nota: navegadores limitam deviceMemory a no máximo 8 GB por privacidade
  const ramLabel = deviceMem
    ? deviceMem >= 8
      ? "≥8 GB RAM"
      : `${deviceMem} GB RAM`
    : null;

  const parts = [
    os,
    threads ? `${threads} threads` : null,
    ramLabel,
    resolution,
    gpu,
  ].filter(Boolean);

  return {
    summary: parts.join(" • "),
    details: [
      `Sistema: ${os}`,
      threads ? `CPU: ${threads} threads lógicas` : null,
      ramLabel ? `Memória reportada: ${ramLabel}` : null,
      `Tela: ${resolution} (DPR ${window.devicePixelRatio || 1}x)`,
      gpu ? `GPU: ${gpu}` : null,
    ]
      .filter(Boolean)
      .join(" | "),
  };
}

export function SystemSummary() {
  const [info, setInfo] = useState<HardwareSnapshot | null>(null);

  useEffect(() => {
    setInfo(collectHardwareInfo());
  }, []);

  return (
    <div
      title={info?.details ?? "Detectando especificações do hardware"}
      className="flex items-center gap-2 bg-surface-container border border-outline-variant rounded px-3 py-1 max-w-full overflow-x-auto"
    >
      <Cpu className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden />
      <span className="font-mono text-[11px] tracking-wider text-on-surface-variant tabular-nums whitespace-nowrap">
        {info ? info.summary : "detectando hardware…"}
      </span>
    </div>
  );
}