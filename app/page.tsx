import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ModuleHub } from "@/app/components/ModuleHub";
import { TestIcon } from "@/app/components/TestIcon";
import { DIAGNOSTIC_TESTS } from "@/app/data/tests";

const shortcuts = DIAGNOSTIC_TESTS.filter(test => test.showOnHome !== false).sort((a, b) => a.code.localeCompare(b.code));

export default function Home() {
  return (
    <div className="border-x border-b border-outline-variant">
      <section aria-labelledby="titulo-bancada">
        <div className="flex items-center justify-between gap-3 border-y border-outline-variant px-4 py-2.5 font-mono text-[11px] uppercase tracking-widest text-on-surface-variant sm:px-7">
          <span><span className="text-primary">01 / </span>Bem-vindo</span>
          <span>Sessão local</span>
        </div>
        <div className="grid items-center gap-9 px-4 py-8 sm:px-7 sm:py-12 lg:grid-cols-[1fr_0.9fr] lg:gap-14">
          <div>
            <h1 id="titulo-bancada" className="text-[clamp(2.5rem,5vw,4.75rem)] font-medium leading-[0.98] tracking-[-0.055em]">
              Teste seu PC<br /><span className="text-primary">online.</span>
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-on-surface-variant">
              Verifique teclado, tela, som, microfone e desempenho direto no navegador, sem instalar nada.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <Link href="/diagnostico" className="inline-flex items-center gap-2 rounded border border-primary bg-primary px-4 py-2 text-sm font-semibold text-surface transition-colors hover:bg-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2">
                Testar agora <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/laudo" className="inline-flex items-center gap-2 rounded border border-outline bg-surface-container px-4 py-2 text-sm font-semibold transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2">
                Abrir laudo <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <nav aria-label="Acesso rápido aos módulos" className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-6">
            {shortcuts.map(test => (
              <Link key={test.id} href={test.href} className="group flex flex-col items-center gap-2 rounded text-center text-[11px] font-medium leading-tight text-on-surface transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
                <span className="grid size-11 place-items-center rounded-md border border-outline bg-surface-container text-on-primary-container transition-colors duration-150 group-hover:border-primary sm:size-12">
                  <TestIcon name={test.iconName} className="size-6" />
                </span>
                {test.shortTitle}
              </Link>
            ))}
          </nav>
        </div>
      </section>
      <section id="catalogo" aria-labelledby="titulo-catalogo" className="scroll-mt-44 sm:scroll-mt-28">
        <h2 id="titulo-catalogo" className="border-y border-outline-variant px-4 py-2.5 font-mono text-[11px] uppercase tracking-widest text-on-surface-variant sm:px-7">
          <span className="text-primary">02 / </span>Catálogo de módulos
        </h2>
        <div className="px-4 py-5 sm:px-7"><ModuleHub /></div>
      </section>
    </div>
  );
}