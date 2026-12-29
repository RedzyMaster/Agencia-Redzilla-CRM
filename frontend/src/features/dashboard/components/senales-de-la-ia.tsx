import { Card, CardHeader } from "@/components/ui/primitives";
import type { Overview } from "../api/analytics.service";

/** R1 · En el Básico no hay Embudo: la intención de compra se mide con las etiquetas del sistema que la IA pone sola. */
export function SenalesDeLaIa({ data, periodo }: { data: Overview["signals"]; periodo: string }) {
  return (
    <Card data-testid="senales-ia">
      <CardHeader title="Lo que detectó la IA" description={`Clientes marcados con cada etiqueta del sistema en ${periodo}`} />
      {data?.length ? (
        <ul className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-2">
          {data.map((s) => (
            <li key={s.tagId} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5">
              <span className="size-3 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
              <span className="min-w-0 flex-1 text-sm font-medium break-words">{s.name}</span>
              <span className="font-display text-xl font-bold tabular">{s.people}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-muted">Aún no hay etiquetas del sistema.</p>
      )}
    </Card>
  );
}
