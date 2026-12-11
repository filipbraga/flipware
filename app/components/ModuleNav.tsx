"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { DIAGNOSTIC_TESTS } from "@/app/data/tests";
import { TestIcon } from "@/app/components/TestIcon";

export function ModuleNav({ className }: { className: string }) {
  const pathname = usePathname();
  const active = DIAGNOSTIC_TESTS.find(({ href }) => pathname === href || pathname.startsWith(href + "/"));
  if (!active) return null;

  return (
    <nav aria-label="Módulos" className="border-t border-outline-variant">
      <div className={`flex gap-1 overflow-x-auto py-1.5 ${className}`}>
        {DIAGNOSTIC_TESTS.map((test) => (
          <Link
            key={test.id}
            href={test.href}
            aria-current={active.id === test.id ? "page" : undefined}
            className="shrink-0 flex items-center gap-2 px-2.5 py-1 rounded font-mono text-[11px] tracking-wider text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors duration-100"
          >
            <TestIcon name={test.iconName} className="w-3.5 h-3.5" />
            <span>{test.shortTitle}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
