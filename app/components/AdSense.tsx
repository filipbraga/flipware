"use client";

import { useEffect } from "react";
import Script from "next/script";

/**
 * Google AdSense, desligado por padrão.
 *
 * Para ativar, defina NEXT_PUBLIC_ADSENSE_CLIENT (ex.: ca-pub-1234567890123456)
 * no build. Sem essa variável, nada é carregado e nenhum anúncio aparece.
 *
 * Em EEA/Reino Unido o Google exige uma plataforma de consentimento (CMP)
 * certificada. A mensagem gratuita "Privacidade e mensagens" do próprio
 * AdSense cuida disso e é entregue pelo mesmo script abaixo.
 */
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/** Carrega o script do AdSense uma única vez (colocado no layout). */
export function AdSenseScript() {
  if (!ADSENSE_CLIENT) return null;

  return (
    <Script
      id="adsense-loader"
      async
      strategy="afterInteractive"
      crossOrigin="anonymous"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
    />
  );
}

/**
 * Bloco de anúncio. Uso: <AdSlot slot="1234567890" />
 * O ID do bloco (data-ad-slot) é criado no painel do AdSense.
 */
export function AdSlot({ slot, className = "" }: { slot: string; className?: string }) {
  useEffect(() => {
    if (!ADSENSE_CLIENT) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // O AdSense recusa o segundo push no mesmo bloco (ex.: modo estrito do React).
    }
  }, []);

  if (!ADSENSE_CLIENT) return null;

  return (
    <aside aria-label="Publicidade" className={className}>
      <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-on-surface-muted">
        Publicidade
      </span>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
