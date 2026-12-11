"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "flipware-theme";

/**
 * Roda no <head> antes da primeira pintura, para a página já abrir no tema
 * certo (sem "piscar" escuro → claro). Usa a escolha salva ou, se não houver,
 * assume "dark" por padrão.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t="dark"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="dark"}})();`;

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

// A fonte da verdade é o atributo no <html>: o React só o lê.
function getSnapshot(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerSnapshot(): Theme {
  return "dark";
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Armazenamento bloqueado (modo privado, etc.): o tema vale só nesta sessão.
  }
  listeners.forEach((notify) => notify());
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={next === "light" ? "Mudar para tema claro" : "Mudar para tema escuro"}
      title={next === "light" ? "Tema claro" : "Tema escuro"}
      className="inline-flex items-center gap-2 rounded border border-outline-variant bg-surface-container px-2.5 py-1.5 font-mono text-[11px] tracking-wider text-on-surface-variant transition-colors duration-100 hover:border-primary hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">{theme === "dark" ? "Claro" : "Escuro"}</span>
    </button>
  );
}