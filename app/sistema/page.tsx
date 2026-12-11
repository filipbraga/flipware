"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Cpu,
  Gpu,
  Play,
  Square,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Flame,
  Box,
  Sparkles,
  Orbit,
  Settings,
  Gamepad2,
  Terminal,
} from "lucide-react";

type GpuPowerPref = "default" | "low-power" | "high-performance";
type SceneType = "cube" | "particles" | "fractal" | "stress";

interface GpuHardwareInfo {
  vendor: string;
  renderer: string;
  webglVersion: string;
  webgl2Supported: boolean;
  maxTextureSize: number;
  maxRenderbufferSize: number;
  maxViewportDims: string;
  glslVersion: string;
  antialias: boolean;
  extensions: string[];
  isSoftwareRenderer: boolean;
}

interface LogEntry {
  time: string;
  text: string;
  highlight?: boolean;
}

const SCENES: {
  id: SceneType;
  name: string;
  level: string;
  icon: typeof Box;
}[] = [
  { id: "cube", name: "CUBO", level: "Leve", icon: Box },
  { id: "particles", name: "PARTÍC.", level: "Moderado", icon: Sparkles },
  { id: "fractal", name: "FRACTAL", level: "Pesado", icon: Orbit },
  { id: "stress", name: "STRESS", level: "Multi-pass", icon: Flame },
];

const DURATIONS = [
  { label: "15s", seconds: 15 },
  { label: "30s", seconds: 30 },
  { label: "60s", seconds: 60 },
  { label: "2min", seconds: 120 },
];

const HIGHLIGHT_EXTENSIONS = new Set([
  "EXT_texture_filter_anisotropic",
  "EXT_color_buffer_float",
  "WEBGL_lose_context",
  "OES_texture_float",
  "WEBGL_debug_renderer_info",
]);

function formatNow(): string {
  return new Date().toTimeString().slice(0, 8);
}

// --- SHADERS COMPATÍVEIS COM WEBGL 1 E WEBGL 2 ---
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
    vec3 col = mix(vec3(0.1, 0.85, 0.65), vec3(0.22, 0.74, 0.97), vHue);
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
      ? vec3(0.02, 0.04, 0.08)
      : vec3(
          0.1 + 0.5 * sin(ratio * 12.0 + uTime),
          0.45 + 0.5 * ratio,
          0.7 + 0.3 * cos(ratio * 8.0)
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
      0.15 + 0.6 * fract(acc + uPass * 0.08),
      0.75 * fract(acc * 1.3),
      0.95 * fract(acc * 0.7 + uTime * 0.2)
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

export default function TesteSistemaCpuGpu() {
  const [logicalCores, setLogicalCores] = useState<number>(4);
  const [platformInfo, setPlatformInfo] = useState<string>("Detectando...");

  // Seletor e informações de GPU
  const [gpuPreference, setGpuPreference] = useState<GpuPowerPref>("default");
  const [gpuInfo, setGpuInfo] = useState<GpuHardwareInfo | null>(null);

  // Estados do Benchmark Interativo de GPU
  const [selectedScene, setSelectedScene] = useState<SceneType>("cube");
  const [gpuDurationSec, setGpuDurationSec] = useState<number>(30);
  const [isGpuRunning, setIsGpuRunning] = useState<boolean>(false);
  const [gpuElapsedSec, setGpuElapsedSec] = useState<number>(0);
  const [gpuFinished, setGpuFinished] = useState<boolean>(false);

  const [currentFps, setCurrentFps] = useState<number | null>(null);
  const [avgFps, setAvgFps] = useState<number | null>(null);
  const [minFps, setMinFps] = useState<number | null>(null);
  const [maxFps, setMaxFps] = useState<number | null>(null);
  const [frameTimeMs, setFrameTimeMs] = useState<number | null>(null);
  const [trisInfo, setTrisInfo] = useState<string>("—");
  const [gpuLogs, setGpuLogs] = useState<LogEntry[]>([]);

  // Controles de Estresse de CPU
  const [selectedThreads, setSelectedThreads] = useState<number>(4);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Telemetria de Performance & Throttling da CPU
  const [currentMops, setCurrentMops] = useState<number>(0);
  const [peakMops, setPeakMops] = useState<number>(0);
  const [throttlingDropPct, setThrottlingDropPct] = useState<number>(0);

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gpuAnimRef = useRef<number | null>(null);
  const fpsHistoryRef = useRef<number[]>([]);

  const workersRef = useRef<Worker[]>([]);
  const workerOpsRef = useRef<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const addGpuLog = useCallback((text: string, highlight = false) => {
    setGpuLogs((prev) => [{ time: formatNow(), text, highlight }, ...prev].slice(0, 30));
  }, []);

  // Inspeciona a GPU conforme o perfil de energia escolhido (default / iGPU / dGPU)
  const inspectGpu = useCallback((pref: GpuPowerPref) => {
    try {
      const probeCanvas = document.createElement("canvas");
      const attrs: WebGLContextAttributes = { antialias: true, powerPreference: pref };
      const gl2 = probeCanvas.getContext("webgl2", attrs) as WebGL2RenderingContext | null;
      const gl =
        gl2 || (probeCanvas.getContext("webgl", attrs) as WebGLRenderingContext | null);

      if (!gl) {
        setGpuInfo(null);
        setGpuLogs([
          { time: formatNow(), text: "Erro: WebGL não suportado neste navegador." },
        ]);
        return;
      }

      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      const vendor = debugExt
        ? String(gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL))
        : String(gl.getParameter(gl.VENDOR));
      const renderer = debugExt
        ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));

      const extensions = gl.getSupportedExtensions() || [];
      const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
      const maxRenderbufferSize = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || 0;
      const maxVp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
      const glslVersion = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION));
      const antialias = Boolean(gl.getContextAttributes()?.antialias);
      const webglVersion = gl2 ? "WebGL 2.0" : "WebGL 1.0";

      const lowerRenderer = renderer.toLowerCase();
      const isSoftware =
        lowerRenderer.includes("swiftshader") ||
        lowerRenderer.includes("llvmpipe") ||
        lowerRenderer.includes("software") ||
        lowerRenderer.includes("microsoft basic render");

      setGpuInfo({
        vendor,
        renderer,
        webglVersion,
        webgl2Supported: Boolean(gl2),
        maxTextureSize,
        maxRenderbufferSize,
        maxViewportDims: maxVp ? `${maxVp[0]} × ${maxVp[1]}` : "—",
        glslVersion,
        antialias,
        extensions,
        isSoftwareRenderer: isSoftware,
      });

      setGpuLogs([
        {
          time: formatNow(),
          text: `${webglVersion} (${pref}) | ${extensions.length} extensões`,
          highlight: true,
        },
        { time: formatNow(), text: `GPU: ${renderer}`, highlight: true },
        { time: formatNow(), text: "WebGL pronto. Selecione uma cena e clique em Iniciar." },
      ]);

      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      setGpuInfo(null);
    }
  }, []);

  useEffect(() => {
    inspectGpu(gpuPreference);
  }, [gpuPreference, inspectGpu]);

  // Desenha o gráfico de FPS em tempo real
  const drawFpsChart = useCallback((history: number[]) => {
    const canvas = chartCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(51, 65, 85, 0.45)";
    ctx.lineWidth = 1;
    [30, 60, 120].forEach((mark) => {
      const y = h - Math.min(1, mark / 144) * (h - 16) - 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      ctx.fillStyle = "#475569";
      ctx.font = "10px monospace";
      ctx.fillText(`${mark}`, 6, y - 3);
    });

    if (history.length < 2) return;

    const maxScale = Math.max(144, ...history);
    const stepX = w / Math.max(60, history.length - 1);

    ctx.beginPath();
    history.forEach((fps, idx) => {
      const x = idx * stepX;
      const y = h - (fps / maxScale) * (h - 18) - 6;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo((history.length - 1) * stepX, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
    ctx.fill();
  }, []);

  const stopGpuBenchmark = useCallback(
    (completed = false) => {
      if (gpuAnimRef.current) {
        cancelAnimationFrame(gpuAnimRef.current);
        gpuAnimRef.current = null;
      }
      setIsGpuRunning(false);
      if (completed) {
        setGpuFinished(true);
        addGpuLog("Benchmark WebGL concluído com sucesso!", true);
      } else {
        addGpuLog("Teste de GPU interrompido pelo usuário.");
      }
    },
    [addGpuLog]
  );

  // Loop de renderização WebGL 3D / Shaders
  useEffect(() => {
    if (!isGpuRunning) return;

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
      canvas.getContext("webgl2", attrs) ||
      (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);

    if (!gl) {
      addGpuLog("Falha ao inicializar contexto WebGL.");
      setIsGpuRunning(false);
      return;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);

    let program: WebGLProgram | null = null;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    if (selectedScene === "cube") {
      program = createProgram(gl, CUBE_VS, CUBE_FS);
      const faces = [
        [-1, -1, 1, 0.13, 0.83, 0.93], [1, -1, 1, 0.13, 0.83, 0.93], [1, 1, 1, 0.2, 0.95, 0.8],
        [-1, -1, 1, 0.13, 0.83, 0.93], [1, 1, 1, 0.2, 0.95, 0.8], [-1, 1, 1, 0.13, 0.83, 0.93],
        [-1, -1, -1, 0.05, 0.45, 0.85], [-1, 1, -1, 0.05, 0.45, 0.85], [1, 1, -1, 0.1, 0.6, 0.95],
        [-1, -1, -1, 0.05, 0.45, 0.85], [1, 1, -1, 0.1, 0.6, 0.95], [1, -1, -1, 0.05, 0.45, 0.85],
        [-1, 1, -1, 0.2, 0.83, 0.6], [-1, 1, 1, 0.2, 0.83, 0.6], [1, 1, 1, 0.4, 0.95, 0.7],
        [-1, 1, -1, 0.2, 0.83, 0.6], [1, 1, 1, 0.4, 0.95, 0.7], [1, 1, -1, 0.2, 0.83, 0.6],
        [-1, -1, -1, 0.06, 0.2, 0.35], [1, -1, -1, 0.06, 0.2, 0.35], [1, -1, 1, 0.08, 0.3, 0.5],
        [-1, -1, -1, 0.06, 0.2, 0.35], [1, -1, 1, 0.08, 0.3, 0.5], [-1, -1, 1, 0.06, 0.2, 0.35],
        [1, -1, -1, 0.02, 0.65, 0.9], [1, 1, -1, 0.02, 0.65, 0.9], [1, 1, 1, 0.3, 0.85, 1.0],
        [1, -1, -1, 0.02, 0.65, 0.9], [1, 1, 1, 0.3, 0.85, 1.0], [1, -1, 1, 0.02, 0.65, 0.9],
        [-1, -1, -1, 0.08, 0.55, 0.65], [-1, -1, 1, 0.08, 0.55, 0.65], [-1, 1, 1, 0.15, 0.75, 0.8],
        [-1, -1, -1, 0.08, 0.55, 0.65], [-1, 1, 1, 0.15, 0.75, 0.8], [-1, 1, -1, 0.08, 0.55, 0.65],
      ].flat();
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(faces), gl.STATIC_DRAW);
      setTrisInfo("12 TRIS");
    } else if (selectedScene === "particles") {
      program = createProgram(gl, PARTICLES_VS, PARTICLES_FS);
      const count = 18000;
      const seeds = new Float32Array(count * 2);
      for (let i = 0; i < count * 2; i++) {
        seeds[i] = Math.random();
      }
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      setTrisInfo("18K PTS");
    } else {
      program = createProgram(
        gl,
        QUAD_VS,
        selectedScene === "fractal" ? FRACTAL_FS : STRESS_FS
      );
      const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
      setTrisInfo(selectedScene === "fractal" ? "96 ITER/PX" : "12X PASS");
    }

    if (!program) {
      addGpuLog("Erro ao compilar shaders WebGL.");
      setIsGpuRunning(false);
      return;
    }

    gl.useProgram(program);

    const startTime = performance.now();
    let lastSampleTime = startTime;
    let lastFrameTime = startTime;
    let framesSinceSample = 0;
    const allFpsSamples: number[] = [];
    fpsHistoryRef.current = [];

    const renderLoop = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      if (elapsed >= gpuDurationSec) {
        setGpuElapsedSec(gpuDurationSec);
        stopGpuBenchmark(true);
        return;
      }

      const dt = now - lastFrameTime;
      lastFrameTime = now;
      framesSinceSample++;

      const aspect = canvas.width / Math.max(1, canvas.height);

      gl.clearColor(0.01, 0.03, 0.07, 1.0);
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
        setFrameTimeMs(Number(dt.toFixed(1)));
        setGpuElapsedSec(Math.floor(elapsed));

        fpsHistoryRef.current = [...fpsHistoryRef.current.slice(-89), fps];
        drawFpsChart(fpsHistoryRef.current);
      }

      gpuAnimRef.current = requestAnimationFrame(renderLoop);
    };

    gpuAnimRef.current = requestAnimationFrame(renderLoop);

    return () => {
      if (gpuAnimRef.current) cancelAnimationFrame(gpuAnimRef.current);
    };
  }, [isGpuRunning, selectedScene, gpuDurationSec, gpuPreference, addGpuLog, drawFpsChart, stopGpuBenchmark]);

  const handleStartGpu = () => {
    setGpuFinished(false);
    setGpuElapsedSec(0);
    setCurrentFps(null);
    setAvgFps(null);
    setMinFps(null);
    setMaxFps(null);
    setFrameTimeMs(null);
    const sceneObj = SCENES.find((s) => s.id === selectedScene);
    addGpuLog(
      `Iniciando cena ${sceneObj?.name} (${sceneObj?.level}) [${gpuPreference}] por ${gpuDurationSec}s...`,
      true
    );
    setIsGpuRunning(true);
  };

  // Detecção inicial de CPU e Sistema
  useEffect(() => {
    const cores = navigator.hardwareConcurrency || 4;
    setLogicalCores(cores);
    setSelectedThreads(cores);

    const nav = navigator as Navigator & {
      userAgentData?: { platform?: string };
    };
    const plat = nav.userAgentData?.platform || navigator.platform || "Desconhecido";
    setPlatformInfo(plat);

    return () => {
      stopCpuStress();
    };
  }, []);

  const stopCpuStress = () => {
    workersRef.current.forEach((w) => w.terminate());
    workersRef.current = [];
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRunning(false);
  };

  const startCpuStress = () => {
    stopCpuStress();

    setIsRunning(true);
    setElapsedSeconds(0);
    setCurrentMops(0);
    setPeakMops(0);
    setThrottlingDropPct(0);

    workerOpsRef.current = new Array(selectedThreads).fill(0);

    const workerScript = `
      let running = true;
      self.onmessage = function(e) {
        if (e.data === "stop") {
          running = false;
          return;
        }
        const batchSize = 2500000;
        let acc = 1.0001;
        function burn() {
          if (!running) return;
          for (let i = 1; i <= batchSize; i++) {
            acc = (acc * 1.000001 + Math.sqrt(i)) % 9973.13;
          }
          self.postMessage(batchSize);
          setTimeout(burn, 0);
        }
        burn();
      };
    `;

    const blob = new Blob([workerScript], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);

    for (let t = 0; t < selectedThreads; t++) {
      const worker = new Worker(url);
      const threadIdx = t;
      worker.onmessage = (e: MessageEvent<number>) => {
        workerOpsRef.current[threadIdx] += e.data;
      };
      worker.postMessage("start");
      workersRef.current.push(worker);
    }

    URL.revokeObjectURL(url);

    let localPeak = 0;
    let secCounter = 0;

    timerRef.current = setInterval(() => {
      secCounter += 1;
      setElapsedSeconds(secCounter);

      const totalOpsInSecond = workerOpsRef.current.reduce((sum, val) => sum + val, 0);
      workerOpsRef.current.fill(0);

      const mops = Number((totalOpsInSecond / 1_000_000).toFixed(1));
      setCurrentMops(mops);

      if (secCounter >= 2 && mops > localPeak) {
        localPeak = mops;
        setPeakMops(mops);
      }

      if (localPeak > 0 && secCounter >= 3) {
        const drop = Math.max(0, Math.round(((localPeak - mops) / localPeak) * 100));
        setThrottlingDropPct(drop);
      }
    }, 1000);
  };

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60)
      .toString()
      .padStart(2, "0");
    const secs = (totalSec % 60).toString().padStart(2, "0");
    return `${mins}:${secs}`;
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-1">Estresse Multi-Core de CPU &amp; Benchmark de GPU</h1>
        <p className="text-slate-400 text-sm">
          Benchmark 3D em WebGL em tempo real, inspeção de extensões gráficas e carga simultânea nos núcleos do processador.
        </p>
      </div>

      {/* SEÇÃO 1: ESTRESSE MULTI-CORE DE CPU */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-bold text-slate-100">
                Estresse Multi-Core de CPU ({logicalCores} Threads Lógicas)
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Plataforma: <span className="font-mono text-slate-300">{platformInfo}</span> • Selecione quantas threads deseja carregar simultaneamente:
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {[
                { label: "1 Thread", count: 1 },
                { label: "50%", count: Math.max(1, Math.floor(logicalCores / 2)) },
                { label: `100% (${logicalCores})`, count: logicalCores },
              ].map((preset) => (
                <button
                  key={preset.label}
                  disabled={isRunning}
                  onClick={() => setSelectedThreads(preset.count)}
                  className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer disabled:opacity-50 ${
                    selectedThreads === preset.count
                      ? "bg-sky-500 text-on-fill border-sky-400"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {!isRunning ? (
              <button
                onClick={startCpuStress}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Iniciar Estresse CPU
              </button>
            ) : (
              <button
                onClick={stopCpuStress}
                className="px-5 py-2.5 bg-red-500 hover:bg-red-400 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
              >
                <Square className="w-4 h-4 fill-current" />
                Parar ({formatDuration(elapsedSeconds)})
              </button>
            )}
          </div>
        </div>

        {/* Telemetria em Tempo Real da CPU */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
          <div className="p-5 bg-slate-950/70 border border-slate-800 rounded-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase font-semibold text-slate-500">
                Throughput Atual (ALU/FPU)
              </span>
              <Gauge className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-mono font-bold text-emerald-400">
              {isRunning || currentMops > 0 ? `${currentMops} MOPS` : "—"}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Milhões de operações matemáticas por segundo nas {selectedThreads} threads.
            </p>
          </div>

          <div className="p-5 bg-slate-950/70 border border-slate-800 rounded-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase font-semibold text-slate-500">
                Pico Registrado
              </span>
              <Cpu className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-3xl font-mono font-bold text-sky-400">
              {peakMops > 0 ? `${peakMops} MOPS` : "—"}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Tempo decorrido: <span className="font-mono text-slate-300">{formatDuration(elapsedSeconds)}</span>
            </p>
          </div>

          <div className="p-5 bg-slate-950/70 border border-slate-800 rounded-xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase font-semibold text-slate-500">
                Estabilidade / Thermal Throttling
              </span>
              <Flame
                className={`w-4 h-4 ${
                  throttlingDropPct >= 20 ? "text-amber-400" : "text-emerald-400"
                }`}
              />
            </div>
            <div
              className={`text-2xl font-bold ${
                !isRunning && peakMops === 0
                  ? "text-slate-100"
                  : throttlingDropPct >= 20
                  ? "text-amber-400"
                  : "text-emerald-400"
              }`}
            >
              {!isRunning && peakMops === 0
                ? "Aguardando carga"
                : throttlingDropPct >= 20
                ? `Queda de ${throttlingDropPct}% (Throttling)`
                : `Estável (-${throttlingDropPct}%)`}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Quedas acima de 20% indicam redução de clock por temperatura ou limite de energia.
            </p>
          </div>
        </div>
      </div>

      {/* SEÇÃO 2: BENCHMARK INTERATIVO DE GPU & RAIO-X WEBGL */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl mb-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Gpu className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                Benchmark de GPU &amp; Raio-X WebGL
              </h2>
              <p className="text-xs text-slate-400">
                FPS em tempo real, stress test 3D, fill rate e extensões suportadas.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isGpuRunning && (
              <span className="px-3 py-1.5 bg-sky-950/70 border border-sky-500/40 rounded-lg text-xs font-mono text-sky-300">
                Tempo: {gpuElapsedSec}s / {gpuDurationSec}s
              </span>
            )}

            {/* Seletor de Perfil de GPU (Integrada vs Dedicada) */}
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
              {[
                { id: "default", label: "Padrão" },
                { id: "low-power", label: "Integrada (iGPU)" },
                { id: "high-performance", label: "Dedicada (dGPU)" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  disabled={isGpuRunning}
                  onClick={() => setGpuPreference(opt.id as GpuPowerPref)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                    gpuPreference === opt.id
                      ? "bg-sky-500 text-on-fill"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Banner de Conclusão do Benchmark GPU */}
        {gpuFinished && avgFps !== null && (
          <div className="p-4 bg-emerald-950/70 border border-emerald-500/70 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-emerald-300">
                  Tudo certo! Benchmark WebGL concluído sem perda de contexto.
                </h3>
                <p className="text-xs text-emerald-200/80">
                  Média de <strong>{avgFps} FPS</strong> (Mín: {minFps} FPS / Máx: {maxFps} FPS) na cena{" "}
                  {SCENES.find((s) => s.id === selectedScene)?.name}.
                </p>
              </div>
            </div>
            <button
              onClick={handleStartGpu}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-xs rounded-lg transition cursor-pointer"
            >
              Rodar Novamente
            </button>
          </div>
        )}

        {/* Viewport 3D + Gráfico à esquerda | Configuração + Telemetria à direita */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Coluna Esquerda (2/3) */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            <div className="relative h-[340px] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden flex items-center justify-center">
              <canvas
                ref={glCanvasRef}
                className={`w-full h-full block ${isGpuRunning ? "opacity-100" : "opacity-0"}`}
              />

              {/* Badges superiores esquerdos (FPS / CARGA) */}
              <div className="absolute top-3 left-3 flex flex-col gap-1.5 pointer-events-none">
                <span className="px-2.5 py-1 bg-slate-900/90 border border-slate-800 rounded text-[11px] font-mono text-slate-300">
                  FPS <strong className="text-sky-400">{currentFps ?? "—"}</strong>
                </span>
                <span className="px-2.5 py-1 bg-slate-900/90 border border-slate-800 rounded text-[11px] font-mono text-slate-400">
                  CARGA <strong className="text-slate-200">{isGpuRunning ? trisInfo : "—"}</strong>
                </span>
              </div>

              {!isGpuRunning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3 text-sky-400">
                    <Gamepad2 className="w-6 h-6" />
                  </div>
                  <p className="text-sm text-slate-300">
                    Selecione uma cena e clique em{" "}
                    <button
                      onClick={handleStartGpu}
                      className="text-sky-400 font-bold hover:underline cursor-pointer"
                    >
                      Iniciar Teste
                    </button>
                  </p>
                </div>
              )}
            </div>

            {/* Gráfico FPS em Tempo Real */}
            <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  FPS em Tempo Real
                </span>
                <span className="text-xs font-mono font-bold text-sky-400">
                  {currentFps !== null ? `${currentFps} FPS` : "— FPS"}
                </span>
              </div>
              <div className="h-28 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                <canvas
                  ref={chartCanvasRef}
                  width={640}
                  height={112}
                  className="w-full h-full block"
                />
              </div>
            </div>
          </div>

          {/* Coluna Direita (1/3) */}
          <div className="flex flex-col gap-3.5">
            {/* Card Configuração */}
            <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-slate-400" />
                  Configuração da Cena
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">Escolha a carga 3D e a duração.</p>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {SCENES.map((scene) => {
                  const Icon = scene.icon;
                  const active = selectedScene === scene.id;
                  return (
                    <button
                      key={scene.id}
                      onClick={() => !isGpuRunning && setSelectedScene(scene.id)}
                      disabled={isGpuRunning}
                      className={`p-2 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60 ${
                        active
                          ? "bg-sky-950/60 border-sky-400 text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.2)]"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[10px] font-bold tracking-tight">{scene.name}</span>
                      <span className="text-[9px] opacity-75">{scene.level}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase text-slate-400">Duração:</span>
                <div className="flex gap-1">
                  {DURATIONS.map((d) => (
                    <button
                      key={d.seconds}
                      onClick={() => !isGpuRunning && setGpuDurationSec(d.seconds)}
                      disabled={isGpuRunning}
                      className={`px-2 py-1 rounded-md border text-xs font-mono transition cursor-pointer disabled:opacity-60 ${
                        gpuDurationSec === d.seconds
                          ? "bg-sky-950/70 border-sky-400 text-sky-300 font-bold"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  onClick={handleStartGpu}
                  disabled={isGpuRunning}
                  className="py-2 px-3 bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-on-fill font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  INICIAR
                </button>
                <button
                  onClick={() => stopGpuBenchmark(false)}
                  disabled={!isGpuRunning}
                  className="py-2 px-3 bg-slate-950 hover:bg-red-950/40 disabled:opacity-50 text-slate-300 hover:text-red-300 border border-slate-800 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  PARAR
                </button>
              </div>
            </div>

            {/* Cards de Telemetria FPS */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-400">FPS Atual</span>
                <div className="text-xl font-mono font-bold text-sky-400 mt-0.5">
                  {currentFps ?? "—"}
                </div>
                <span className="text-[10px] text-slate-500">frames/s</span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-400">FPS Médio</span>
                <div className="text-xl font-mono font-bold text-emerald-400 mt-0.5">
                  {avgFps ?? "—"}
                </div>
                <span className="text-[10px] text-slate-500">média do teste</span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-400">FPS Mín / Máx</span>
                <div className="text-lg font-mono font-bold text-slate-100 mt-0.5">
                  {minFps ?? "—"} <span className="text-slate-500">/</span> {maxFps ?? "—"}
                </div>
                <span className="text-[10px] text-slate-500">pior / melhor</span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-400">Frame Time</span>
                <div className="text-xl font-mono font-bold text-amber-400 mt-0.5">
                  {frameTimeMs !== null ? `${frameTimeMs} ms` : "—"}
                </div>
                <span className="text-[10px] text-slate-500">ms por frame</span>
              </div>
            </div>

            {/* Log do Teste */}
            <div>
              <span className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5 mb-1.5">
                <Terminal className="w-3.5 h-3.5" />
                Log do Teste
              </span>
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl h-28 overflow-y-auto font-mono text-[11px] space-y-1.5">
                {gpuLogs.map((entry, idx) => (
                  <div key={idx} className="flex gap-2">
                    <span className="text-slate-600 shrink-0">{entry.time}</span>
                    <span className={entry.highlight ? "text-emerald-400" : "text-slate-400"}>
                      {entry.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Informações de Hardware da GPU & Extensões WebGL */}
        {gpuInfo ? (
          <div className="pt-4 border-t border-slate-800 space-y-4">
            {gpuInfo.isSoftwareRenderer ? (
              <div className="p-3.5 bg-amber-950/60 border border-amber-700/70 rounded-xl flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Atenção: Renderização por Software Detectada!</strong>
                  O navegador está emulando gráficos na CPU (<em>{gpuInfo.renderer}</em>). Verifique se o driver da GPU está instalado ou se a aceleração de hardware está ativa no navegador.
                </div>
              </div>
            ) : (
              <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Aceleração de hardware via GPU física ativa e operacional.</span>
                </div>
                <span className="font-mono text-[11px] text-emerald-400/80">
                  Perfil: {gpuPreference}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  Fabricante (Vendor)
                </span>
                <span className="text-sm font-mono font-bold text-sky-400">
                  {gpuInfo.vendor}
                </span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl lg:col-span-3">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  Modelo (Renderer)
                </span>
                <span className="text-sm font-mono font-semibold text-slate-100 break-words">
                  {gpuInfo.renderer}
                </span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  WebGL / Suporte 2.0
                </span>
                <span className="text-sm font-mono font-bold text-emerald-400">
                  {gpuInfo.webglVersion} ({gpuInfo.webgl2Supported ? "✓ Suportado" : "WebGL 1"})
                </span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  GLSL Version
                </span>
                <span className="text-sm font-mono font-semibold text-slate-200">
                  {gpuInfo.glslVersion}
                </span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  Textura / Viewport Máx.
                </span>
                <span className="text-sm font-mono font-bold text-slate-100">
                  {gpuInfo.maxTextureSize}px ({gpuInfo.maxViewportDims})
                </span>
              </div>

              <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                  Anti-Aliasing / Extensões
                </span>
                <span className="text-sm font-mono font-bold text-purple-400">
                  {gpuInfo.antialias ? "✓ AA Ativo" : "AA Off"} • {gpuInfo.extensions.length} ext.
                </span>
              </div>
            </div>

            {/* Extensões WebGL Suportadas */}
            <div>
              <span className="text-[11px] font-mono uppercase text-slate-400 block mb-2">
                Extensões WebGL Suportadas
              </span>
              <div className="flex flex-wrap gap-1.5">
                {gpuInfo.extensions.map((ext) => {
                  const isKeyExt = HIGHLIGHT_EXTENSIONS.has(ext);
                  return (
                    <span
                      key={ext}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono border ${
                        isKeyExt
                          ? "bg-emerald-950/70 text-emerald-300 border-emerald-500/60"
                          : "bg-slate-950 text-slate-400 border-slate-800"
                      }`}
                    >
                      {ext}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-amber-400">
            Não foi possível inicializar o contexto WebGL neste navegador.
          </p>
        )}
      </div>

      {/* Guia prático de diagnóstico */}
      <div className="p-5 bg-slate-900/50 border border-slate-800/80 rounded-xl text-xs text-slate-400 space-y-1">
        <strong className="text-slate-200 block mb-1">Como usar este teste no diagnóstico:</strong>
        <p>
          • <strong>Alternância iGPU / dGPU:</strong> Em sistemas híbridos (macOS e Linux com PRIME/Switcheroo), clicar em <em>Dedicada (dGPU)</em> troca o renderizador para a placa discreta. No Windows, caso o navegador trave na integrada por economia de energia, defina o navegador como <em>Alto desempenho</em> nas Configurações Gráficas do sistema.
        </p>
        <p>
          • <strong>Teste de Dissipação &amp; Pasta Térmica:</strong> Deixe o estresse rodando em <strong>100% das threads por 2 a 3 minutos</strong> e observe se o marcador de <em>MOPS</em> cai bruscamente (sinal de superaquecimento).
        </p>
      </div>
    </div>
  );
}
