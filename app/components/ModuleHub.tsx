import Link from "next/link";
import { Activity, ArrowUpRight, ChevronDown, Keyboard, MonitorSpeaker } from "lucide-react";
import styles from "./Triagem.module.css";

const symptoms = [
  {
    title: "Lentidão ou travamentos",
    description: "O computador demora a responder, trava ou perde desempenho durante o uso.",
    icon: Activity,
    tests: [
      { label: "Testar armazenamento", href: "/disco" },
      { label: "Verificar memória RAM", href: "/memoria" },
      { label: "Testar CPU", href: "/cpu" },
      { label: "Testar GPU", href: "/gpu" },
    ],
  },
  {
    title: "Falhas na imagem ou no som",
    description: "A tela apresenta manchas, a webcam perde o foco ou o áudio sai com falhas.",
    icon: MonitorSpeaker,
    tests: [
      { label: "Verificar monitor", href: "/monitor" },
      { label: "Conferir webcam", href: "/webcam" },
      { label: "Testar áudio e microfone", href: "/audio" },
    ],
  },
  {
    title: "Problemas nos controles",
    description: "Uma tecla falha, o mouse dá clique duplo ou o analógico se move sozinho.",
    icon: Keyboard,
    tests: [
      { label: "Verificar teclado", href: "/teclado" },
      { label: "Testar mouse", href: "/mouse" },
      { label: "Conferir gamepad", href: "/gamepad" },
    ],
  },
];

export function ModuleHub() {
  return (
    <div data-catalog-menu="" className={styles.panel}>
      <h2 className={styles.title}>Qual problema você quer investigar?</h2>
      <div className={styles.grid}>
        {symptoms.map(({ title, description, icon: Icon, tests }) => (
          <details className={styles.card} name="triagem-flipware" key={title}>
            <summary className={styles.summary}>
              <span className={styles.mark}><Icon size={23} aria-hidden="true" /></span>
              <strong>{title}</strong>
              <span className={styles.description}>{description}</span>
              <span className={styles.action}>
                <span className={styles.show}>Ver testes</span>
                <span className={styles.hide}>Recolher testes</span>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </summary>
            <ul className={styles.tests}>
              {tests.map(test => <li key={test.href}><Link href={test.href}>{test.label}<ArrowUpRight size={15} aria-hidden="true" /></Link></li>)}
            </ul>
          </details>
        ))}
      </div>
    </div>
  );
}
