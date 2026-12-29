import type { Metadata } from "next";
import Link from "next/link";
import { Isotype } from "@/components/brand/brand";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Esta página no existe", robots: { index: false, follow: false } };

/** X6 · Lo que ve quien abre una dirección que no existe. Es neutra a propósito: no dice qué hay en otras direcciones. */
export default function NoExiste() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 py-6 text-center" data-testid="pagina-no-existe">
      <Isotype size={64} />
      <div className="max-w-md space-y-2">
        <h1 className="font-display text-xl font-bold sm:text-2xl">Esta página no existe</h1>
        <p className="text-sm text-foreground/80">Revisa la dirección o vuelve al inicio.</p>
      </div>
      <Button asChild variant="primary" size="lg" className="h-12 w-full max-w-sm text-base">
        <Link href="/">Ir al inicio</Link>
      </Button>
    </main>
  );
}
