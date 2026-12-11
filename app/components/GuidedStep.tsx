"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { type Result, type Verdict } from "../data/triagem";

interface Guide {
  final: boolean;
  category: string;
  advance: (results: Result[]) => void;
}
export const GuideContext = createContext<Guide | null>(null);

interface Reading {
  id: string;
  label: string;
  evidence: string;
  retainLast?: boolean;
  verdict?: Verdict;
}

export function GuidedStep({ readings, busy = false }: { readings: Reading[]; busy?: boolean }) {
  const guide = useContext(GuideContext);
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const retained = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!guide) return;
    for (const reading of readings) {
      if (reading.retainLast && reading.evidence) retained.current[reading.id] = reading.evidence;
    }
  }, [guide, readings]);
  if (!guide) return null;

  function finish() {
    if (!guide || busy) return;
    guide.advance(readings.map(({ id, label, evidence, retainLast, verdict }) => ({
      id, label, category: guide.category, status: verdicts[id] ?? verdict ?? "pending",
      notes: notes[id] ?? "", evidence: evidence || (retainLast && retained.current[id]) || "",
    })));
  }

  return (
    <section id="resultado-etapa" data-guide className="mt-8 rounded-xl border border-outline-variant bg-surface-container p-5 scroll-mt-32">
      <h2 className="font-semibold">Resultado da etapa</h2>
      {readings.map(({ id, label, verdict }) => (
        <div key={id} className="mt-4 flex flex-wrap gap-3">
          <label className="grid gap-1 text-sm">{label}
            <select value={verdicts[id] ?? verdict ?? "pending"} onChange={e => setVerdicts({ ...verdicts, [id]: e.target.value as Verdict })}
              className="rounded border border-outline-variant bg-surface p-2">
              <option value="pending">Sem parecer</option>
              <option value="ok">Aprovado</option><option value="fail">Defeito</option><option value="na">Não se aplica</option>
            </select>
          </label>
          <label className="grid flex-1 gap-1 text-sm">Observação (opcional)
            <input className="rounded border border-outline-variant bg-surface p-2" value={notes[id] ?? ""} onChange={e => setNotes({ ...notes, [id]: e.target.value })}/>
          </label>
        </div>
      ))}
      <button disabled={busy} onClick={finish} className="mt-4 rounded bg-primary px-4 py-2 font-semibold text-surface disabled:opacity-50">
        {busy ? "Aguarde o teste terminar" : guide.final ? "Gerar laudo" : "Salvar e avançar"}
      </button>
    </section>
  );
}
