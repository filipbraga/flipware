"use client";

import { reportKey } from "../data/triagem";
import { useState, useEffect } from "react";
import {
  ClipboardCheck,
  Printer,
  RotateCcw,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Cpu,
} from "lucide-react";

type CheckStatus = "pending" | "ok" | "fail" | "na";

interface ChecklistItem {
  id: string;
  category: string;
  label: string;
  status: CheckStatus;
  notes: string;
  evidence?: string;
}

const INITIAL_ITEMS: ChecklistItem[] = [
  { id: "teclado", category: "Entrada", label: "Teclado (Teclas, Fn, Anti-Ghosting)", status: "pending", notes: "" },
  { id: "mouse", category: "Entrada", label: "Mouse / Touchpad & Botões", status: "pending", notes: "" },
  { id: "gamepad", category: "Entrada", label: "Portas USB / Gamepad / Periféricos", status: "pending", notes: "" },
  { id: "monitor", category: "Vídeo", label: "Tela / Monitor (Pixels, Luz, Hz, Ghosting)", status: "pending", notes: "" },
  { id: "webcam", category: "Vídeo", label: "Webcam Integrada / Externa", status: "pending", notes: "" },
  { id: "audio", category: "Áudio", label: "Alto-falantes Estéreo (L/R) & Saída P2", status: "pending", notes: "" },
  { id: "mic", category: "Áudio", label: "Microfone Interno / Headset", status: "pending", notes: "" },
  { id: "rede", category: "Sistema", label: "Rede Cabo (RJ45) / Wi-Fi & Latência", status: "pending", notes: "" },
  { id: "bateria", category: "Sistema", label: "Bateria & Carregador (Jack DC / Fonte)", status: "pending", notes: "" },
  { id: "disco", category: "Sistema", label: "Armazenamento (HD / SSD / NVMe)", status: "pending", notes: "" },
  { id: "memoria", category: "Sistema", label: "Memória RAM (Integridade & Slots)", status: "pending", notes: "" },
  { id: "sistema", category: "Sistema", label: "CPU (Temperatura/Throttling) & GPU", status: "pending", notes: "" },
];

const STORAGE_KEY = "flipware_laudo_v1";

export default function LaudoTecnicoBancada() {
  const [osNumber, setOsNumber] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");
  const [deviceModel, setDeviceModel] = useState<string>("");
  const [serialNumber, setSerialNumber] = useState<string>("");
  const [technician, setTechnician] = useState<string>("");
  const [generalNotes, setGeneralNotes] = useState<string>("");
  const [items, setItems] = useState<ChecklistItem[]>(INITIAL_ITEMS);
  const [autoSpecs, setAutoSpecs] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>("");

  const [hasGuidedReport, setHasGuidedReport] = useState(false);
  const [storage, setStorage] = useState<{ area: Storage; key: string } | null>(null);

  // Carrega dados salvos e detecta telemetria básica do hardware atual
  useEffect(() => {
    setReportDate(new Date().toLocaleString("pt-BR"));

    const guided = new URLSearchParams(window.location.search).get("origem") === "triagem";
    const target = guided ? { area: sessionStorage, key: reportKey } : { area: localStorage, key: STORAGE_KEY };
    setStorage(target);
    setHasGuidedReport(!guided && Boolean(sessionStorage.getItem(reportKey)));
    const saved = target.area.getItem(target.key);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.osNumber) setOsNumber(parsed.osNumber);
        if (parsed.clientName) setClientName(parsed.clientName);
        if (parsed.deviceModel) setDeviceModel(parsed.deviceModel);
        if (parsed.serialNumber) setSerialNumber(parsed.serialNumber);
        if (parsed.technician) setTechnician(parsed.technician);
        if (parsed.generalNotes) setGeneralNotes(parsed.generalNotes);
        if (Array.isArray(parsed.items)) setItems(parsed.items);
      } catch {}
    }

    // Coleta assinatura rápida do hardware testado
    const cores = navigator.hardwareConcurrency || "?";
    const nav = navigator as Navigator & { deviceMemory?: number };
    const ram = nav.deviceMemory ? `~${nav.deviceMemory}GB+ RAM` : "RAM N/D";
    const res = `${window.screen.width}x${window.screen.height}`;
    let gpuName = "GPU N/D";

    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl");
      const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
      if (gl && dbg) {
        gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
      }
    } catch {}

    setAutoSpecs(`${cores} Threads | ${ram} | Tela ${res} | ${gpuName}`);
  }, []);

  // Persiste alterações automaticamente no navegador
  useEffect(() => {
    const payload = {
      osNumber,
      clientName,
      deviceModel,
      serialNumber,
      technician,
      generalNotes,
      items,
    };
    if (storage) storage.area.setItem(storage.key, JSON.stringify(payload));
  }, [storage, osNumber, clientName, deviceModel, serialNumber, technician, generalNotes, items]);

  const updateItemStatus = (id: string, status: CheckStatus) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const updateItemNotes = (id: string, notes: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, notes } : item)));
  };

  const resetReport = () => {
    setOsNumber("");
    setClientName("");
    setDeviceModel("");
    setSerialNumber("");
    setGeneralNotes("");
    setItems(INITIAL_ITEMS);
    storage?.area.removeItem(storage.key);
  };

  const handlePrint = () => {
    setReportDate(new Date().toLocaleString("pt-BR"));
    window.print();
  };

  const okCount = items.filter((i) => i.status === "ok").length;
  const failCount = items.filter((i) => i.status === "fail").length;
  const naCount = items.filter((i) => i.status === "na").length;

  return (
    <div className="laudo-tecnico print:text-black print:bg-white">
      {/* Cabeçalho de Ações (Oculto na impressão) */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-bold mb-1">Laudo Técnico &amp; Checklist de Bancada</h1>
          <p className="text-slate-400 text-sm">
            Registre o resultado de cada etapa da triagem e gere um relatório técnico limpo em PDF ou papel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">

          {hasGuidedReport && <a href="?origem=triagem" className="text-sm text-primary underline">Abrir último laudo da sequência</a>}

          <button
            onClick={resetReport}
            className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Limpar Ficha
          </button>

          <button
            onClick={handlePrint}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-on-fill font-bold text-sm rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg"
          >
            <Printer className="w-4 h-4" />
            Imprimir / Salvar PDF
          </button>
        </div>
      </div>

      {/* Cabeçalho Exclusivo para Impressão / PDF */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-slate-900 pb-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black">
            LAUDO DE DIAGNÓSTICO DE HARDWARE
          </h1>
          <p className="text-xs text-slate-600 font-mono">
            Relatório Técnico de Triagem e Testes de Bancada
          </p>
        </div>
        <div className="text-right text-xs font-mono text-slate-700">
          <div>Emissão: {reportDate}</div>
          {osNumber && <div className="font-bold text-sm">OS / Protocolo: #{osNumber}</div>}
        </div>
      </div>

      {/* Resumo de Telemetria Detectada */}
      <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl mb-6 flex items-center gap-3 text-xs font-mono text-slate-300 print:bg-slate-100 print:border-slate-300 print:text-slate-900">
        <Cpu className="w-4 h-4 text-sky-400 shrink-0 print:text-slate-700" />
        <div className="truncate">
          <span className="text-slate-500 print:text-slate-600">Hardware detectado nesta sessão: </span>
          <strong>{autoSpecs}</strong>
        </div>
      </div>

      {/* Dados do Equipamento & Ordem de Serviço */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl mb-6 print:bg-white print:border-slate-300 print:p-4">
        <h2 className="text-sm uppercase font-bold text-slate-400 mb-4 print:text-slate-800">
          Identificação do Equipamento &amp; Atendimento
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-slate-500 block mb-1 print:text-slate-700">
              Nº Ordem de Serviço (OS)
            </label>
            <input
              type="text"
              value={osNumber}
              onChange={(e) => setOsNumber(e.target.value)}
              placeholder="Ex: 2026-042"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
            />
          </div>

          <div>
            <label className="text-xs text-slate-500 block mb-1 print:text-slate-700">
              Cliente / Setor
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nome do cliente ou departamento"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
            />
          </div>

          <div>
            <label className="text-xs text-slate-500 block mb-1 print:text-slate-700">
              Técnico Responsável
            </label>
            <input
              type="text"
              value={technician}
              onChange={(e) => setTechnician(e.target.value)}
              placeholder="Nome do técnico"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs text-slate-500 block mb-1 print:text-slate-700">
              Marca / Modelo do Equipamento
            </label>
            <input
              type="text"
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
              placeholder="Ex: Notebook Lenovo ThinkPad T470 / Desktop Custom"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
            />
          </div>

          <div>
            <label className="text-xs text-slate-500 block mb-1 print:text-slate-700">
              Número de Série / Patrimônio
            </label>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="S/N ou Etiqueta"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
            />
          </div>
        </div>
      </div>

      {/* Contadores Rápidos */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between print:bg-white print:border-slate-300">
          <span className="text-xs font-semibold text-slate-400 print:text-slate-700">Aprovados</span>
          <span className="text-lg font-mono font-bold text-emerald-400 print:text-emerald-700">
            {okCount}/{items.length}
          </span>
        </div>
        <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between print:bg-white print:border-slate-300">
          <span className="text-xs font-semibold text-slate-400 print:text-slate-700">Com Falha</span>
          <span className="text-lg font-mono font-bold text-red-400 print:text-red-700">
            {failCount}
          </span>
        </div>
        <div className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between print:bg-white print:border-slate-300">
          <span className="text-xs font-semibold text-slate-400 print:text-slate-700">N/A</span>
          <span className="text-lg font-mono font-bold text-slate-300 print:text-slate-700">
            {naCount}
          </span>
        </div>
      </div>

      {/* Tabela do Checklist Técnico */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden mb-6 print:bg-white print:border-slate-300">
        <div className="divide-y divide-slate-800 print:divide-slate-300">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:py-2"
            >
              <div className="flex flex-col items-start gap-1 min-w-0 flex-1">
                <span className="px-2 py-0.5 bg-slate-950 border border-slate-800 rounded text-[10px] font-mono uppercase text-slate-400 print:bg-slate-100 print:border-slate-300 print:text-slate-700">
                  {item.category}
                </span>
                <span className="text-sm font-medium text-slate-100 print:text-black">
                  {item.label}
                </span>
                {item.evidence && <p className="text-xs break-words text-on-surface-muted print:text-black">{item.evidence}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                {/* Botões de Status (Interativos na tela) */}
                <div className="flex gap-1.5 print:hidden">
                  <button
                    onClick={() => updateItemStatus(item.id, "ok")}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition cursor-pointer ${
                      item.status === "ok"
                        ? "bg-emerald-500 text-on-fill border-emerald-400"
                        : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    OK
                  </button>

                  <button
                    onClick={() => updateItemStatus(item.id, "fail")}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition cursor-pointer ${
                      item.status === "fail"
                        ? "bg-red-500 text-on-fill border-red-400"
                        : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Defeito
                  </button>

                  <button
                    onClick={() => updateItemStatus(item.id, "na")}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition cursor-pointer ${
                      item.status === "na"
                        ? "bg-slate-600 text-white border-slate-500"
                        : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <MinusCircle className="w-3.5 h-3.5" />
                    N/A
                  </button>
                </div>

                {/* Badge textual exclusivo para impressão */}
                <span className="hidden print:inline-block font-mono text-xs font-bold px-2 py-0.5 border border-slate-400 rounded">
                  {item.status === "ok" && "[ APROVADO ]"}
                  {item.status === "fail" && "[ DEFEITO ]"}
                  {item.status === "na" && "[ N/A ]"}
                  {item.status === "pending" && (item.evidence ? "[ SEM PARECER ]" : "[ NÃO TESTADO ]")}
                </span>

                {item.notes && <p className="hidden print:block text-xs">{item.notes}</p>}
                {/* Observação rápida do item */}
                <input
                  type="text"
                  value={item.notes}
                  onChange={(e) => updateItemNotes(item.id, e.target.value)}
                  placeholder="Observação (ex: tecla Enter falhando, SSD 510 MB/s...)"
                  className="print:hidden w-full sm:w-72 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500 print:bg-white print:border-none print:text-slate-800 print:w-64"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Parecer Técnico Geral */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl print:bg-white print:border-slate-300 print:p-4">
        <div className="flex items-center gap-2 mb-2">
          <ClipboardCheck className="w-4 h-4 text-emerald-400 print:text-slate-800" />
          <h2 className="text-sm uppercase font-bold text-slate-400 print:text-slate-800">
            Parecer Técnico / Conclusão da Bancada
          </h2>
        </div>
        <textarea
          rows={3}
          value={generalNotes}
          onChange={(e) => setGeneralNotes(e.target.value)}
          placeholder="Descreva o diagnóstico final, peças recomendadas para substituição ou serviços realizados..."
          className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-emerald-500 print:bg-white print:border-slate-300 print:text-black"
        />

        {/* Campo de Assinatura apenas na impressão */}
        <div className="hidden print:grid grid-cols-2 gap-12 mt-12 pt-4 text-center text-xs text-slate-700">
          <div className="border-t border-slate-500 pt-2">
            Assinatura do Técnico ({technician || "Responsável"})
          </div>
          <div className="border-t border-slate-500 pt-2">
            Ciência do Cliente ({clientName || "Recebedor"})
          </div>
        </div>
      </div>
    </div>
  );
}