"use client";

import { GuidedStep } from "../components/GuidedStep";

import { useState, useEffect, useRef, useCallback } from "react";
import { Play, Square, AlertTriangle } from "lucide-react";

type GpuPowerPref = "default" | "low-power" | "high-performance";
type SceneType = "cube" | "particles" | "fractal" | "stress";
type DurationOption = 15 | 30 | 60 | 0; // 0 = Ilimitado
type TestStatus = "pronto" | "executando" | "concluido";

interface SceneConfig {
  id: SceneType;
  name: string;
  level: string;
  loadLabel: string;
  weight: number;
}

const SCENES: SceneConfig[] = [
  { id: "cube", name: "Cubo", level: "Leve", loadLabel: "12 Tris", weight: 2.5 },
  { id: "particles", name: "Partículas", level: "Moderado", loadLabel: "18K Pts", weight: 3.5 },
  { id: "fractal", name: "Fractal", level: "Pesado", loadLabel: "96 Iter/px", weight: 5.5 },
  { id: "stress", name: "Stress", level: "Multi-pass", loadLabel: "12x Pass", weight: 7.5 },
];

const DURATIONS: { value: DurationOption; label: string }[] = [
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 0, label: "Ilimitado" },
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

function cleanGpuName(raw: string): string {
  const angleMatch = raw.match(/^ANGLE\s*\((.+)\)$/i);
  if (angleMatch) {
    const parts = angleMatch[1].split(",").map((p) => p.trim());
    if (parts[1]) {
      return parts[1].replace(/\s+Direct3D.*$/i, "").replace(/\s+OpenGL.*$/i, "");
    }
  }
  return raw;
}

// --- SHADERS WEBGL ---
const CUBE_VS = `
  attribute vec3 aPos;
  attribute vec3 aColor;
  uniform float uAngle;
  uniform float uAspect;
  varying vec3 vColor;
  void main() {
    float c = cos(uAngle);
    float s = sin(uAngle);
    float c2 = cos(uAngle * 0.7);
    float s2 = sin(uAngle * 0.7);

    vec3 p = aPos;
    p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
    p = vec3(p.x, p.y * c2 - p.z * s2, p.y * s2 + p.z * c2);

    float z = p.z + 3.2;
    gl_Position = vec4(p.x / (z * uAspect) * 1.8, p.y / z * 1.8, p.z * 0.1, 1.0);
    vColor = aColor;
  }
`;

const CUBE_FS = `
  precision mediump float;
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

const PARTICLES_VS = `
  attribute vec2 aSeed;
  uniform float uTime;
  uniform float uAspect;
  varying float vHue;
  void main() {
    float t = uTime * (0.4 + aSeed.y * 0.8) + aSeed.x * 6.2831;
    float radius = 0.15 + aSeed.y * 0.75 * (0.7 + 0.3 * sin(uTime * 1.3 + aSeed.x * 10.0));
    vec2 pos = vec2(cos(t) * radius / uAspect, sin(t * 1.2) * radius);
    gl_Position = vec4(pos, 0.0, 1.0);
    gl_PointSize = 2.5 + aSeed.y * 2.5;
    vHue = fract(aSeed.x + uTime * 0.1);
  }
`;

const PARTICLES_FS = `
  precision mediump float;
  varying float vHue;
  void main() {
    vec3 col = mix(vec3(0.06, 0.73, 0.51), vec3(0.20, 0.83, 0.60), vHue);
    gl_FragColor = vec4(col, 0.85);
  }
`;

const QUAD_VS = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRACTAL_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  void main() {
    vec2 c = vec2(-0.745 + cos(uTime * 0.35) * 0.12, 0.186 + sin(uTime * 0.28) * 0.12);
    vec2 z = vec2(vUv.x * uAspect, vUv.y) * (1.25 - 0.25 * sin(uTime * 0.4));
    float iter = 0.0;
    const float MAX_ITER = 96.0;
    for (int i = 0; i < 96; i++) {
      z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
      if (dot(z, z) > 4.0) break;
      iter += 1.0;
    }
    float ratio = iter / MAX_ITER;
    vec3 col = iter >= MAX_ITER
      ? vec3(0.03, 0.04, 0.04)
      : vec3(
          0.04 + 0.14 * sin(ratio * 10.0 + uTime),
          0.35 + 0.55 * ratio,
          0.25 + 0.35 * cos(ratio * 8.0)
        );
    gl_FragColor = vec4(col, 1.0);
  }
`;

const STRESS_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uPass;
  void main() {
    vec2 p = vUv * (3.0 + uPass * 0.4);
    float acc = 0.0;
    for (int i = 1; i <= 24; i++) {
      float fi = float(i);
      p = abs(p) / dot(p, p) - vec2(0.85 + 0.1 * sin(uTime + fi * 0.2));
      acc += length(p) * 0.04;
    }
    vec3 col = vec3(
      0.05 + 0.2 * fract(acc + uPass * 0.08),
      0.78 * fract(acc * 1.3),
      0.52 * fract(acc * 0.7 + uTime * 0.2)
    );
    gl_FragColor = vec4(col, 0.35);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export default function TesteGpu() {
  const [gpuPreference, setGpuPreference] = useState<GpuPowerPref>("default");
  const [gpuName, setGpuName] = useState<string>("Detectando GPU...");
  const [isSoftwareRenderer, setIsSoftwareRenderer] = useState<boolean>(false);

  const [selectedScene, setSelectedScene] = useState<SceneType>("particles");
  const [duration, setDuration] = useState<DurationOption>(30);
  const [status, setStatus] = useState<TestStatus>("pronto");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [currentFps, setCurrentFps] = useState<number>(0);
  const [avgFps, setAvgFps] = useState<number>(0);
  const [minFps, setMinFps] = useState<number>(0);
  const [maxFps, setMaxFps] = useState<number>(0);
  const [frameTimeMs, setFrameTimeMs] = useState<number>(0);
  const [totalFrames, setTotalFrames] = useState<number>(0);

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  const currentScene = SCENES.find((s) => s.id === selectedScene) ?? SCENES[1];

  // Detecta apenas o nome da GPU conforme o perfil (Padrão / iGPU / dGPU)
  useEffect(() => {
    try {
      const probeCanvas = document.createElement("canvas");
      const attrs: WebGLContextAttributes = { antialias: true, powerPreference: gpuPreference };
      const gl =
        (probeCanvas.getContext("webgl2", attrs) as WebGLRenderingContext | null) ||
        (probeCanvas.getContext("webgl", attrs) as WebGLRenderingContext | null);

      if (!gl) {
        setGpuName("GPU indisponível");
        return;
      }

      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      const rawRenderer = debugExt
        ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));

      const lower = rawRenderer.toLowerCase();
      setIsSoftwareRenderer(
        lower.includes("swiftshader") ||
          lower.includes("llvmpipe") ||
          lower.includes("software") ||
          lower.includes("microsoft basic render")
      );
      setGpuName(cleanGpuName(rawRenderer));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      setGpuName("GPU Padrão");
    }
  }, [gpuPreference]);

  const stopAnimation = useCallback(() => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
  }, []);

  useEffect(() => stopAnimation, [stopAnimation]);

  const finishBenchmark = useCallback(() => {
    stopAnimation();
    setStatus("concluido");
  }, [stopAnimation]);

  // Loop de renderização 3D / Shaders
  useEffect(() => {
    if (status !== "executando") return;

    const canvas = glCanvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);

    const attrs: WebGLContextAttributes = {
      antialias: true,
      powerPreference: gpuPreference,
    };

    const gl =
      (canvas.getContext("webgl2", attrs) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);

    if (!gl) {
      setStatus("pronto");
      return;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);

    let program: WebGLProgram | null = null;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    if (selectedScene === "cube") {
      program = createProgram(gl, CUBE_VS, CUBE_FS);
      const faces = [
        [-1, -1, 1, 0.06, 0.73, 0.51], [1, -1, 1, 0.06, 0.73, 0.51], [1, 1, 1, 0.2, 0.85, 0.6],
        [-1, -1, 1, 0.06, 0.73, 0.51], [1, 1, 1, 0.2, 0.85, 0.6], [-1, 1, 1, 0.06, 0.73, 0.51],
        [-1, -1, -1, 0.03, 0.45, 0.32], [-1, 1, -1, 0.03, 0.45, 0.32], [1, 1, -1, 0.05, 0.58, 0.42],
        [-1, -1, -1, 0.03, 0.45, 0.32], [1, 1, -1, 0.05, 0.58, 0.42], [1, -1, -1, 0.03, 0.45, 0.32],
        [-1, 1, -1, 0.14, 0.82, 0.58], [-1, 1, 1, 0.14, 0.82, 0.58], [1, 1, 1, 0.32, 0.92, 0.7],
        [-1, 1, -1, 0.14, 0.82, 0.58], [1, 1, 1, 0.32, 0.92, 0.7], [1, 1, -1, 0.14, 0.82, 0.58],
        [-1, -1, -1, 0.04, 0.22, 0.18], [1, -1, -1, 0.04, 0.22, 0.18], [1, -1, 1, 0.06, 0.3, 0.24],
        [-1, -1, -1, 0.04, 0.22, 0.18], [1, -1, 1, 0.06, 0.3, 0.24], [-1, -1, 1, 0.04, 0.22, 0.18],
        [1, -1, -1, 0.04, 0.62, 0.44], [1, 1, -1, 0.04, 0.62, 0.44], [1, 1, 1, 0.18, 0.84, 0.62],
        [1, -1, -1, 0.04, 0.62, 0.44], [1, 1, 1, 0.18, 0.84, 0.62], [1, -1, 1, 0.04, 0.62, 0.44],
        [-1, -1, -1, 0.05, 0.5, 0.36], [-1, -1, 1, 0.05, 0.5, 0.36], [-1, 1, 1, 0.12, 0.72, 0.52],
        [-1, -1, -1, 0.05, 0.5, 0.36], [-1, 1, 1, 0.12, 0.72, 0.52], [-1, 1, -1, 0.05, 0.5, 0.36],
      ].flat();
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(faces), gl.STATIC_DRAW);
    } else if (selectedScene === "particles") {
      program = createProgram(gl, PARTICLES_VS, PARTICLES_FS);
      const count = 18000;
      const seeds = new Float32Array(count * 2);
      for (let i = 0; i < count * 2; i++) {
        seeds[i] = Math.random();
      }
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    } else {
      program = createProgram(
        gl,
        QUAD_VS,
        selectedScene === "fractal" ? FRACTAL_FS : STRESS_FS
      );
      const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    }

    if (!program) {
      setStatus("pronto");
      return;
    }

    gl.useProgram(program);

    const startTime = performance.now();
    let lastSampleTime = startTime;
    let lastFrameTime = startTime;
    let framesSinceSample = 0;
    let frameCounter = 0;
    const allFpsSamples: number[] = [];

    const renderLoop = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      if (duration > 0 && elapsed >= duration) {
        setElapsedSeconds(duration);
        finishBenchmark();
        return;
      }

      const dt = now - lastFrameTime;
      lastFrameTime = now;
      framesSinceSample += 1;
      frameCounter += 1;

      const aspect = canvas.width / Math.max(1, canvas.height);

      gl.clearColor(0.03, 0.04, 0.04, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (selectedScene === "cube") {
        gl.enable(gl.DEPTH_TEST);
        const aPos = gl.getAttribLocation(program!, "aPos");
        const aColor = gl.getAttribLocation(program!, "aColor");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(aColor);
        gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 24, 12);

        gl.uniform1f(gl.getUniformLocation(program!, "uAngle"), elapsed * 1.4);
        gl.uniform1f(gl.getUniformLocation(program!, "uAspect"), aspect);
        gl.drawArrays(gl.TRIANGLES, 0, 36);
      } else if (selectedScene === "particles") {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        const aSeed = gl.getAttribLocation(program!, "aSeed");
        gl.enableVertexAttribArray(aSeed);
        gl.vertexAttribPointer(aSeed, 2, gl.FLOAT, false, 0, 0);

        gl.uniform1f(gl.getUniformLocation(program!, "uTime"), elapsed);
        gl.uniform1f(gl.getUniformLocation(program!, "uAspect"), aspect);
        gl.drawArrays(gl.POINTS, 0, 18000);
        gl.disable(gl.BLEND);
      } else if (selectedScene === "fractal") {
        gl.disable(gl.DEPTH_TEST);
        const aPos = gl.getAttribLocation(program!, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.uniform1f(gl.getUniformLocation(program!, "uTime"), elapsed);
        gl.uniform1f(gl.getUniformLocation(program!, "uAspect"), aspect);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        const aPos = gl.getAttribLocation(program!, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        const uTimeLoc = gl.getUniformLocation(program!, "uTime");
        const uPassLoc = gl.getUniformLocation(program!, "uPass");
        gl.uniform1f(uTimeLoc, elapsed);

        for (let pass = 0; pass < 12; pass++) {
          gl.uniform1f(uPassLoc, pass);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.disable(gl.BLEND);
      }

      if (now - lastSampleTime >= 250) {
        const fps = Math.round((framesSinceSample * 1000) / (now - lastSampleTime));
        framesSinceSample = 0;
        lastSampleTime = now;

        allFpsSamples.push(fps);
        const sum = allFpsSamples.reduce((a, b) => a + b, 0);
        const avg = Math.round(sum / allFpsSamples.length);
        const min = Math.min(...allFpsSamples);
        const max = Math.max(...allFpsSamples);

        setCurrentFps(fps);
        setAvgFps(avg);
        setMinFps(min);
        setMaxFps(max);
        setTotalFrames(frameCounter);
        setFrameTimeMs(Number(dt.toFixed(1)));
        setElapsedSeconds(Math.floor(elapsed));
      }

      animRef.current = requestAnimationFrame(renderLoop);
    };

    animRef.current = requestAnimationFrame(renderLoop);

    return stopAnimation;
  }, [status, selectedScene, duration, gpuPreference, finishBenchmark, stopAnimation]);

  const handleStartGpu = () => {
    stopAnimation();
    setElapsedSeconds(0);
    setCurrentFps(0);
    setAvgFps(0);
    setMinFps(0);
    setMaxFps(0);
    setFrameTimeMs(0);
    setTotalFrames(0);
    setStatus("executando");
  };

  const handleReset = () => {
    stopAnimation();
    setStatus("pronto");
    setElapsedSeconds(0);
    setCurrentFps(0);
    setAvgFps(0);
    setMinFps(0);
    setMaxFps(0);
    setFrameTimeMs(0);
    setTotalFrames(0);
  };

  const hasResults = status === "concluido" || (status === "executando" && totalFrames > 0);
  const benchmarkScore =
    hasResults && avgFps > 0 ? Math.round(avgFps * currentScene.weight) : null;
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

  const heroFps =
    status === "pronto"
      ? "--"
      : (status === "executando" ? currentFps : avgFps).toLocaleString("pt-BR");

  const exportReport = (format: "json" | "txt") => {
    const payload = {
      data: new Date().toISOString(),
      gpu: gpuName,
      perfilEnergia: gpuPreference,
      cena: `${currentScene.name} (${currentScene.level})`,
      duracaoSegundos: duration === 0 ? "Ilimitado" : duration,
      tempoExecutadoSegundos: elapsedSeconds,
      pontuacao: benchmarkScore ?? 0,
      notaDesempenho: scoreRating?.label ?? "N/A",
      fpsMedio: avgFps,
      fpsMinimo: minFps,
      fpsMaximo: maxFps,
      frameTimeMs,
      quadrosTotais: totalFrames,
    };

    const content =
      format === "json"
        ? JSON.stringify(payload, null, 2)
        : [
            "=== RELATÓRIO DE BENCHMARK DE GPU ===",
            `Data: ${new Date().toLocaleString("pt-BR")}`,
            `GPU: ${payload.gpu} (${payload.perfilEnergia})`,
            `Cena: ${payload.cena} | Duração: ${payload.duracaoSegundos}`,
            `Pontuação do Benchmark: ${payload.pontuacao} (${payload.notaDesempenho})`,
            `FPS Médio: ${payload.fpsMedio} | Mín/Máx: ${payload.fpsMinimo} / ${payload.fpsMaximo}`,
            `Frame Time: ${payload.frameTimeMs} ms | Quadros Totais: ${payload.quadrosTotais.toLocaleString("pt-BR")}`,
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `benchmark-gpu-${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: GPU detectada + Seletor iGPU/dGPU + Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-on-surface-variant">
          <span>GPU:</span>
          <strong className="font-semibold text-on-surface">{gpuName}</strong>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded border border-outline bg-surface p-0.5">
            {[
              { id: "default", label: "Padrão" },
              { id: "low-power", label: "iGPU" },
              { id: "high-performance", label: "dGPU" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={status === "executando"}
                onClick={() => setGpuPreference(opt.id as GpuPowerPref)}
                className={`rounded px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  gpuPreference === opt.id
                    ? "bg-primary text-surface"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {opt.label}
              </button>
            ))}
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
      </div>

      {/* Aviso apenas se o navegador estiver emulando gráficos por software */}
      {isSoftwareRenderer && (
        <div className="flex items-center gap-2.5 rounded-md border border-amber-500/50 bg-surface-container px-4 py-2.5 text-xs text-amber-400">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            Renderização por software detectada na CPU. Ative a aceleração de hardware no
            navegador para testar a GPU física.
          </span>
        </div>
      )}

      {/* Grid Principal: Painel Esquerdo + Barra Lateral Direita */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_285px]">
        {/* Coluna Esquerda */}
        <div className="space-y-3">
          <div className="rounded-md border border-outline-variant bg-surface-container p-4 sm:p-5">
            {/* Controles de Duração e Nível de Estresse (Cena) */}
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
                  {SCENES.map((scene) => {
                    const active = selectedScene === scene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        disabled={status === "executando"}
                        onClick={() => setSelectedScene(scene.id)}
                        className={`rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          active
                            ? "bg-primary text-surface"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {scene.name}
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
                  {heroFps}
                </span>
                <span className="font-mono text-xs uppercase tracking-wider text-on-surface-variant">
                  {status === "executando" ? "FPS Atual" : "FPS Médio"}
                </span>
              </div>

              <div className="flex items-center gap-6 font-mono">
                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Quadros Total
                  </span>
                  <span className="text-sm font-semibold text-on-surface">
                    {hasResults ? totalFrames.toLocaleString("pt-BR") : "--"}
                  </span>
                </div>

                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Frame Time
                  </span>
                  <span className="text-sm font-semibold text-on-surface">
                    {hasResults ? `${frameTimeMs}ms` : "—"}
                  </span>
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

            {/* Área Central: Viewport de Renderização + Overlay */}
            <div className="relative mt-4 h-[285px] overflow-hidden rounded-md border border-outline-variant bg-surface">
              <canvas
                ref={glCanvasRef}
                className={`block h-full w-full transition-all duration-300 ${
                  status !== "executando" ? "opacity-25 blur-[2px]" : "opacity-100"
                }`}
              />

              {/* Badges discretos durante a execução */}
              {status === "executando" && (
                <>
                  <div className="pointer-events-none absolute top-3 left-3 flex gap-2">
                    <span className="rounded border border-outline bg-surface-container/90 px-2.5 py-1 font-mono text-[11px] text-on-surface">
                      FPS <strong className="text-primary">{currentFps}</strong>
                    </span>
                    <span className="rounded border border-outline bg-surface-container/90 px-2.5 py-1 font-mono text-[11px] text-on-surface-variant">
                      {currentScene.name} • {currentScene.loadLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={finishBenchmark}
                    className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded border border-outline bg-surface-container/95 px-3.5 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary cursor-pointer"
                  >
                    <Square className="size-3 fill-current text-primary" /> Parar Teste
                  </button>
                </>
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
                      : "Escolha uma duração e um nível de estresse acima, depois inicie o teste para avaliar o desempenho gráfico."}
                  </p>

                  <button
                    type="button"
                    onClick={handleStartGpu}
                    className="mt-4 inline-flex items-center gap-2 rounded border border-primary bg-primary px-4 py-2 text-sm font-semibold text-surface transition-colors hover:bg-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                  >
                    {status === "concluido" ? "Executar Novamente" : "Iniciar Teste"}
                  </button>
                </div>
              )}
            </div>

            {/* Rodapé do Card: Redefinir + Carga selecionada */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="rounded border border-outline bg-surface px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
              >
                Redefinir
              </button>

              <span className="font-mono text-[11px] text-on-surface-variant">
                Cena: {currentScene.name} ({currentScene.level})
              </span>
            </div>
          </div>

          {/* Nota de aviso abaixo do painel */}
          <p className="px-1 text-[11px] leading-relaxed text-on-surface-variant">
            Esta é uma verificação baseada em navegador, não um substituto para ferramentas nativas
            como o FurMark — o sistema operacional e o navegador limitam a taxa de quadros ao VSync
            do monitor e reduzem o desempenho em abas inativas. Pare imediatamente se o seu
            dispositivo ficar desconfortavelmente quente.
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

            {/* FPS MÉDIO e MÍN / MÁX */}
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-md border border-outline-variant bg-surface p-3">
                <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                  FPS Médio
                </span>
                <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                  {hasResults && avgFps > 0 ? `${avgFps} FPS` : "--"}
                </span>
              </div>

              <div className="rounded-md border border-outline-variant bg-surface p-3">
                <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                  Mín / Máx
                </span>
                <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                  {hasResults && minFps > 0 ? `${minFps} / ${maxFps}` : "--"}
                </span>
              </div>
            </div>

            {/* QUADROS TOTAIS */}
            <div className="mt-2.5 rounded-md border border-outline-variant bg-surface p-3">
              <span className="block font-mono text-[9px] uppercase tracking-widest text-on-surface-variant">
                Quadros Totais
              </span>
              <span className="mt-1 block font-mono text-xs font-semibold text-on-surface">
                {hasResults && totalFrames > 0 ? totalFrames.toLocaleString("pt-BR") : "--"}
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
        { id: "gpu", label: "GPU", evidence: status === "concluido" ? `${gpuName} · ${totalFrames} quadros · FPS médio: ${avgFps} (mín. ${minFps}, máx. ${maxFps})` : gpuName },
      ]} />
    </div>
  );
}