export interface TestItem {
  id: string;
  title: string;
  description: string;
  href: string;
  category: "Periféricos de Entrada" | "Vídeo & Display" | "Áudio & Multimídia" | "Sistema & Rede";
  iconName: "keyboard" | "mouse" | "gamepad" | "monitor" | "camera" | "speaker" | "mic" | "cpu" | "gpu" | "battery" | "disk"| "network" | "memory" | "report";
  badge?: string;
  code: string;       // ex.: MOD-01
  shortTitle: string; // texto curto da navegação
  showOnHome?: boolean; // false = não aparece nos atalhos da página inicial (padrão: aparece)
}

export const DIAGNOSTIC_TESTS: TestItem[] = [
  // Categoria 1: Periféricos de Entrada
  
 
  {
    id: "laudo",
    code: "MOD-13",
    shortTitle: "Laudo Técnico",
    title: "Laudo Técnico & Checklist de Bancada",
    description: "Consolida resultados da triagem, observações técnicas e gera relatório pronto para PDF/impressão.",
    href: "/laudo",
    category: "Sistema & Rede",
    iconName: "report",
    badge: "PDF / Print",
    showOnHome: false,
  },
  {
    id: "cpu",
    code: "MOD-11",
    shortTitle: "CPU",
    title: "CPU Multi-Core & Throttling",
    description: "Estresse simultâneo de núcleos via Web Workers, telemetria em MOPS e detecção de thermal throttling.",
    href: "/cpu",
    category: "Sistema & Rede",
    iconName: "cpu",
    badge: "CPU",
  },
  {
    id: "gpu",
    code: "MOD-12",
    shortTitle: "GPU",
    title: "GPU: Benchmark 3D & Raio-X WebGL",
    description: "FPS em tempo real, cenas 3D de estresse, alternância iGPU/dGPU e inspeção das extensões WebGL.",
    href: "/gpu",
    category: "Vídeo & Display",
    iconName: "gpu",
    badge: "WebGL",
  },
  {
    id: "memoria",
    code: "MOD-10",
    shortTitle: "Memória RAM",
    title: "Memória RAM (Estresse & Bit-Check)",
    description: "Aloca blocos na RAM, grava padrões binários (0x55/0xAA) e valida integridade bit a bit.",
    href: "/memoria",
    category: "Sistema & Rede",
    iconName: "memory",
    badge: "RAM",
  },
  {
    id: "teclado",
    code: "MOD-01",
    shortTitle: "Teclado",
    title: "Teclado (ABNT2 / ANSI)",
    description: "Detecta teclas travadas, falhas de contato, anti-ghosting e códigos físicos.",
    href: "/teclado",
    category: "Periféricos de Entrada",
    iconName: "keyboard",
    badge: "ABNT2",
  },
  {
    id: "mouse",
    code: "MOD-02",
    shortTitle: "Mouse",
    title: "Mouse & Polling Rate",
    description: "Verifica duplo clique acidental, scroll e taxa de resposta real em Hz.",
    href: "/mouse",
    category: "Periféricos de Entrada",
    iconName: "mouse",
    badge: "Hz",
  },
  {
    id: "gamepad",
    code: "MOD-03",
    shortTitle: "Gamepad",
    title: "Gamepad & Controles",
    description: "Diagnostica stick drift nos analógicos, pressão dos gatilhos e vibração.",
    href: "/gamepad",
    category: "Periféricos de Entrada",
    iconName: "gamepad",
  },

  // Categoria 2: Vídeo & Display
 {
    id: "monitor",
    code: "MOD-04",
    shortTitle: "Monitor",
    title: "Monitor, Dead Pixel & Ghosting",
    description: "Teste de tempo de resposta (Motion Blur), taxa de Hz, vazamento de luz e pixels.",
    href: "/monitor",
    category: "Vídeo & Display",
    iconName: "monitor",
    badge: "Hz / UFO",
  },
  {
    id: "webcam",
    code: "MOD-05",
    shortTitle: "Webcam",
    title: "Webcam & Vídeo",
    description: "Testa resolução real, FPS, foco da lente, espelhamento e captura de imagem.",
    href: "/webcam",
    category: "Vídeo & Display",
    iconName: "camera",
    badge: "HD / FHD",
  },

  // Categoria 3: Áudio & Multimídia
  {
    id: "audio",
    code: "MOD-06",
    shortTitle: "Áudio",
    title: "Áudio Estéreo & Microfone",
    description: "Testa canais L/R separados, varredura de frequência e espectro de voz.",
    href: "/audio",
    category: "Áudio & Multimídia",
    iconName: "speaker",
  },

  // Categoria 4: Sistema & Rede
{
    id: "rede",
    code: "MOD-09",
    shortTitle: "Rede",
    title: "Rede (Ping & Velocidade)",
    description: "Mede latência (Ping), Jitter, perda de pacotes e velocidade real de download em Mbps.",
    href: "/rede",
    category: "Sistema & Rede",
    iconName: "network",
    badge: "Mbps",
  },

  {
    id: "bateria",
    code: "MOD-07",
    shortTitle: "Bateria",
    title: "Bateria & Carregamento",
    description: "Verifica estado do carregador, mau contato no jack DC, autonomia e taxa de carga.",
    href: "/bateria",
    category: "Sistema & Rede",
    iconName: "battery",
    badge: "ACPI",
  },
  {
    id: "disco",
    code: "MOD-08",
    shortTitle: "Disco",
    title: "HD & SSD (Velocidade)",
    description: "Benchmark de leitura e escrita sequencial em MB/s e integridade de I/O.",
    href: "/disco",
    category: "Sistema & Rede",
    iconName: "disk",
    badge: "MB/s",
  },
    
];

export const CATEGORIES = [
  "Periféricos de Entrada",
  "Vídeo & Display",
  "Áudio & Multimídia",
  "Sistema & Rede",
] as const;