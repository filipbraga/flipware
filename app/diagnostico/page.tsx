"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { GuideContext } from "../components/GuidedStep";
import { progressKey, reportKey, steps, type Result } from "../data/triagem";

const modules: Record<string, ComponentType> = {
  teclado: dynamic(() => import("../teclado/page")),
  mouse: dynamic(() => import("../mouse/page")),
  gamepad: dynamic(() => import("../gamepad/page")),
  monitor: dynamic(() => import("../monitor/page")),
  webcam: dynamic(() => import("../webcam/page")),
  audio: dynamic(() => import("../audio/page")),
  bateria: dynamic(() => import("../bateria/page")),
  disco: dynamic(() => import("../disco/page")),
  rede: dynamic(() => import("../rede/page")),
  memoria: dynamic(() => import("../memoria/page")),
  cpu: dynamic(() => import("../cpu/page")),
  gpu: dynamic(() => import("../gpu/page")),
};

interface Session {
  index: number;
  results: Result[];
}

export default function Diagnostico() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(progressKey) ?? "null");
      if (saved && Number.isInteger(saved.index) && steps[saved.index] && Array.isArray(saved.results)) {
        setSession(saved);
        return;
      }
    } catch {}
    setSession({ index: 0, results: [] });
  }, []);

  if (!session) return <p>Carregando diagnóstico…</p>;
  const { index, results } = session;
  const step = steps[index];
  const Module = modules[step.id];
  const final = index === steps.length - 1;

  function advance(entries: Result[]) {
    const next = { index: index + 1, results: [...results, ...entries] };
    try {
      if (final) {
        sessionStorage.setItem(reportKey, JSON.stringify({ items: next.results }));
        sessionStorage.removeItem(progressKey);
        router.push("/laudo?origem=triagem");
      } else {
        sessionStorage.setItem(progressKey, JSON.stringify(next));
        setSession(next);
        window.scrollTo(0, 0);
      }
      setError("");
    } catch {
      setError("O navegador não conseguiu salvar esta etapa. Libere o armazenamento desta aba e tente novamente.");
    }
  }

  return (
    <GuideContext.Provider value={{ final, category: step.category, advance }}>
      <div data-guide className="mb-6 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold">Etapa {index + 1} de {steps.length} · {step.shortTitle}</p>
          <a href="#resultado-etapa" className="text-sm text-primary underline">Ir para o resultado da etapa</a>
        </div>
        <progress className="block h-1 w-full accent-emerald-500" value={index + 1} max={steps.length} />
      </div>
      <Module key={step.id}/>
      {error && <p role="alert">{error}</p>}
    </GuideContext.Provider>
  );
}
