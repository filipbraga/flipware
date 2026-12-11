# ⚡ Flipware — Suíte de Diagnóstico de Hardware & Periféricos

Aplicação web modular desenvolvida para triagem rápida, manutenção preventiva e diagnóstico técnico de notebooks, desktops e dispositivos móveis diretamente pelo navegador — sem necessidade de instalação.

---

## 🛠️ Módulos de Diagnóstico

### Periféricos de Entrada
* **Teclado (ABNT2 / ANSI):** Mapeamento físico via `e.code`, detecção de teclas travadas, falhas de contato e teste de *anti-ghosting*.
* **Mouse & Polling Rate:** Medição real da taxa de atualização em **Hz**, detecção de duplo clique acidental (`<80ms`), botões laterais e telemetria de scroll.
* **Gamepad & Controles:** Diagnóstico de *stick drift* nos analógicos (deadzones), pressão gradual dos gatilhos, mapeamento digital e teste de vibração (*rumble*).

### Vídeo & Display
* **Monitor & Dead Pixel:** Telas de cores sólidas em *Fullscreen*, gradientes, padrões de alinhamento, detecção de vazamento de luz (*backlight bleed*) e aferição da taxa de atualização (Hz).
* **Webcam & Vídeo:** Verificação de resolução máxima suportada, FPS real, foco da lente, espelhamento horizontal e captura de imagem.

### Áudio & Multimídia
* **Áudio Estéreo & Microfone:** Isolamento de canais L/R, gerador de frequência ajustável, varredura sonora e analisador de espectro de voz em tempo real via Canvas.

### Sistema & Rede
* **Bateria & Carregamento (ACPI):** Monitoramento de carga, autonomia estimada e log em tempo real de oscilações de energia (ideal para identificar mau contato no jack DC ou cabo USB-C).
* **HD & SSD (Benchmark):** Teste de velocidade de leitura e escrita sequencial em **MB/s** e verificação de integridade de I/O via *Origin Private File System API*.

---

## 🚀 Tecnologias Utilizadas

* **Framework:** [Next.js](https://nextjs.org/) (App Router & TypeScript)
* **Estilização:** [Tailwind CSS](https://tailwindcss.com/)
* **Ícones:** [Lucide React](https://lucide.dev/)
* **APIs Nativas do Navegador:** Web Audio API, Gamepad API, MediaDevices, Fullscreen API, Battery Status API e Origin Private File System (OPFS).

---

## 💻 Como Executar Localmente

```bash
# 1. Clone o repositório
git clone [https://github.com/filipbraga/flipware.git](https://github.com/filipbraga/flipware.git)

# 2. Acesse a pasta do projeto
cd flipware

# 3. Instale as dependências
npm install

# 4. Inicie o servidor de desenvolvimento
npm run dev