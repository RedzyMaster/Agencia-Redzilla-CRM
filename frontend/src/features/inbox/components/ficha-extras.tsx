"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Check, Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, Textarea } from "@/components/ui/primitives";
import { useMembers } from "@/features/team";
import { cn } from "@/lib/utils";

/** Un botón pequeño que copia un dato con un clic; aparece al pasar el cursor por su fila (en pantallas táctiles, siempre). */
export function BotonCopiar({ texto, que, className }: { texto: string; que: string; className?: string }) {
  const [hecho, setHecho] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copiar ${que}`}
      title={`Copiar ${que}`}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(texto);
          setHecho(true);
          toast.success(`${que} copiado`);
          window.setTimeout(() => setHecho(false), 1500);
        } catch {
          toast.error("No se pudo copiar");
        }
      }}
      className={cn(
        "grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted opacity-0 transition group-hover/fila:opacity-100 hover:bg-surface-2 hover:text-brand focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand [&_svg]:size-3.5 [@media(hover:none)]:opacity-100",
        hecho && "text-success opacity-100",
        className,
      )}
    >
      {hecho ? <Check /> : <Copy />}
    </button>
  );
}

/** Banderas sencillas (franjas de colores) de los países que reconoce la ficha por el código del teléfono: en Windows las banderas emoji no se dibujan. */
type Franjas = { dir: "h" | "v"; franjas: [string, number][]; extra?: ReactNode };
const AZUL = "#1d4ed8";
const ROJO = "#dc2626";
const AMARILLO = "#facc15";
const VERDE = "#16a34a";
const BLANCO = "#ffffff";
const CELESTE = "#7dd3fc";
const BANDERAS: Record<string, Franjas> = {
  "57": { dir: "h", franjas: [[AMARILLO, 2], ["#1e40af", 1], [ROJO, 1]] },
  "593": { dir: "h", franjas: [[AMARILLO, 2], ["#1e40af", 1], [ROJO, 1]] },
  "58": { dir: "h", franjas: [[AMARILLO, 1], ["#1e40af", 1], [ROJO, 1]] },
  "52": { dir: "v", franjas: [[VERDE, 1], [BLANCO, 1], [ROJO, 1]] },
  "51": { dir: "v", franjas: [[ROJO, 1], [BLANCO, 1], [ROJO, 1]] },
  "54": { dir: "h", franjas: [[CELESTE, 1], [BLANCO, 1], [CELESTE, 1]], extra: <circle cx="12" cy="8" r="1.6" fill="#f59e0b" /> },
  "55": { dir: "h", franjas: [[VERDE, 1]], extra: (<><polygon points="12,2 22,8 12,14 2,8" fill={AMARILLO} /><circle cx="12" cy="8" r="3" fill={AZUL} /></>) },
  "56": { dir: "h", franjas: [[BLANCO, 1], [ROJO, 1]], extra: <rect x="0" y="0" width="9" height="8" fill={AZUL} /> },
  "591": { dir: "h", franjas: [[ROJO, 1], [AMARILLO, 1], [VERDE, 1]] },
  "595": { dir: "h", franjas: [[ROJO, 1], [BLANCO, 1], [AZUL, 1]] },
  "598": { dir: "h", franjas: [[BLANCO, 1], [AZUL, 1], [BLANCO, 1], [AZUL, 1], [BLANCO, 1], [AZUL, 1]] },
  "507": { dir: "h", franjas: [[BLANCO, 1], [AZUL, 1]], extra: (<><rect x="12" y="0" width="12" height="8" fill={ROJO} /><rect x="12" y="8" width="12" height="8" fill={BLANCO} /></>) },
  "506": { dir: "h", franjas: [[AZUL, 1], [BLANCO, 1], [ROJO, 2], [BLANCO, 1], [AZUL, 1]] },
  "502": { dir: "v", franjas: [[CELESTE, 1], [BLANCO, 1], [CELESTE, 1]] },
  "503": { dir: "h", franjas: [[AZUL, 1], [BLANCO, 1], [AZUL, 1]] },
  "504": { dir: "h", franjas: [[AZUL, 1], [BLANCO, 1], [AZUL, 1]] },
  "505": { dir: "h", franjas: [[AZUL, 1], [BLANCO, 1], [AZUL, 1]] },
  "34": { dir: "h", franjas: [[ROJO, 1], [AMARILLO, 2], [ROJO, 1]] },
  "1": { dir: "h", franjas: [[ROJO, 1], [BLANCO, 1], [ROJO, 1], [BLANCO, 1], [ROJO, 1], [BLANCO, 1], [ROJO, 1]], extra: <rect x="0" y="0" width="11" height="9" fill="#1e3a8a" /> },
};

/** La bandera del país (por el código del teléfono); sin bandera conocida no dibuja nada. */
export function Bandera({ codigo, className }: { codigo: string | null; className?: string }) {
  const b = codigo ? BANDERAS[codigo] : undefined;
  if (!b) return null;
  const total = b.franjas.reduce((s, [, p]) => s + p, 0);
  const inicios = b.franjas.map((_, i) => b.franjas.slice(0, i).reduce((s, [, p]) => s + p, 0));
  return (
    <svg aria-hidden viewBox="0 0 24 16" className={cn("!h-3 !w-[18px] shrink-0 rounded-[2px] ring-1 ring-black/15", className)}>
      {b.franjas.map(([color, peso], i) => {
        const largo = (peso / total) * (b.dir === "h" ? 16 : 24);
        const pos = (inicios[i] / total) * (b.dir === "h" ? 16 : 24);
        return b.dir === "h" ? <rect key={i} x="0" y={pos} width="24" height={largo + 0.2} fill={color} /> : <rect key={i} x={pos} y="0" width={largo + 0.2} height="16" fill={color} />;
      })}
      {b.extra}
    </svg>
  );
}

const COLORES_CONFETI = ["#dc2626", "#f59e0b", "#16a34a", "#2563eb", "#a855f7"];

/** Confeti suave que sale desde el centro de su contenedor (que debe ser `relative`); cada cambio de `disparo` lo lanza otra vez. */
export function Confeti({ disparo }: { disparo: number }) {
  if (!disparo) return null;
  return (
    <span key={disparo} aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {Array.from({ length: 20 }, (_, i) => {
        const angulo = (i / 20) * Math.PI * 2 + (i % 3) * 0.2;
        const distancia = 48 + (i % 4) * 16;
        return (
          <span
            key={i}
            className="redzy-confeti absolute top-1/2 left-1/2 h-2 w-1.5 rounded-[1px]"
            style={{
              background: COLORES_CONFETI[i % COLORES_CONFETI.length],
              animationDelay: `${(i % 5) * 25}ms`,
              ["--cx" as string]: `${Math.cos(angulo) * distancia}px`,
              ["--cy" as string]: `${Math.sin(angulo) * distancia - 20}px`,
              ["--cr" as string]: `${(i * 47) % 360}deg`,
            }}
          />
        );
      })}
    </span>
  );
}

type Miembro = { userId: string; name: string; avatarUrl: string | null };

/** Resalta los `@Nombre` de personas del equipo dentro del texto de una nota. */
export function conMenciones(texto: string, nombres: string[]): ReactNode {
  if (!nombres.length) return texto;
  const re = new RegExp(`(@(?:${[...nombres].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`, "g");
  return texto.split(re).map((trozo, i) =>
    i % 2 === 1 ? (
      <span key={i} className="rounded bg-brand/10 px-1 font-medium text-brand">
        {trozo}
      </span>
    ) : (
      <Fragment key={i}>{trozo}</Fragment>
    ),
  );
}

/**
 * El campo para escribir una nota nueva en la ficha. Al escribir `@` se elige a alguien del equipo y, al guardar, le llega un aviso
 * (solo a quien sigue mencionado en el texto final).
 */
export function CampoDeNota({ onGuardar, guardando }: { onGuardar: (texto: string, mencionados: string[], limpiar: () => void) => void; guardando: boolean }) {
  const { data } = useMembers();
  const equipo: Miembro[] = useMemo(() => (data?.members ?? []).filter((x) => x.isActive && x.role !== "VIEWER"), [data]);
  const [texto, setTexto] = useState("");
  const [elegidos, setElegidos] = useState<Miembro[]>([]);
  const [consulta, setConsulta] = useState<string | null>(null);
  const detectar = (valor: string) => {
    const hit = /(?:^|\s)@([^\s@]{0,30})$/.exec(valor);
    setConsulta(hit ? hit[1] : null);
  };
  const sugeridos = consulta === null ? [] : equipo.filter((e) => e.name.toLowerCase().includes(consulta.toLowerCase())).slice(0, 5);
  const elegir = (e: Miembro) => {
    setTexto((t) => t.replace(/@[^\s@]{0,30}$/, `@${e.name} `));
    setElegidos((l) => (l.some((x) => x.userId === e.userId) ? l : [...l, e]));
    setConsulta(null);
  };
  const mencionados = elegidos.filter((e) => texto.includes(`@${e.name}`));
  const limpiar = () => {
    setTexto("");
    setElegidos([]);
    setConsulta(null);
  };
  return (
    <div className="space-y-1.5">
      <div className="relative flex gap-2">
        <Textarea
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            detectar(e.target.value);
          }}
          onKeyDown={(e) => e.key === "Escape" && setConsulta(null)}
          placeholder="Escribe una nota interna…"
          className="min-h-10 text-[13px]"
          rows={1}
          maxLength={4000}
        />
        <Button size="icon-sm" variant="secondary" disabled={!texto.trim() || guardando} onClick={() => onGuardar(texto.trim(), mencionados.map((e) => e.userId), limpiar)} aria-label="Guardar nota">
          <Plus />
        </Button>
        {sugeridos.length > 0 ? (
          <ul role="listbox" aria-label="Personas del equipo" className="absolute right-0 bottom-full left-0 z-10 mb-1 overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
            {sugeridos.map((e) => (
              <li key={e.userId}>
                <button type="button" role="option" aria-selected={false} onMouseDown={(ev) => ev.preventDefault()} onClick={() => elegir(e)} className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2">
                  <Avatar name={e.name} src={e.avatarUrl} size={22} />
                  {e.name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {mencionados.length > 0 ? <p className="text-[12px] text-muted">Se le avisará a {mencionados.map((e) => e.name).join(", ")}</p> : null}
    </div>
  );
}
