"use client";

import { useEffect, useState } from "react";
import { Check, CheckCircle2, CreditCard, Download, ListChecks, Loader2, Printer, ReceiptText, Star } from "lucide-react";
import { Dialog } from "@/components/ui/overlays";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Aviso, Card } from "@/components/ui/primitives";
import { PageContainer } from "@/components/layout/page-header";
import { BOTON_DEL_HEROE, Cabecera, Dato, Heroe, PestanasDeCuenta, Titulo } from "./piezas-cuenta";
import { descargarArchivo } from "@/features/contacts/descargar-archivo";
import { useNumeroSoporte } from "../hooks/use-numero-soporte";
import { enlaceDeAyuda } from "../soporte";
import { useActiveAccount } from "@/features/auth/store/session.store";
import { refreshSession } from "@/lib/api/client";
import type { PagoDeSuscripcion } from "../api/billing.service";
import { HASTA_MS, usePagar, usePagoDeVuelta, useResumenDeCobro } from "../hooks/use-cobro";
import { useEstadoDelPlan } from "../hooks/use-estado-del-plan";
import { PRECIO_MENSUAL_COP, pesos } from "../planes";
import { UsoDelPlan } from "./uso-del-plan";
import { DesgloseDeCobro } from "./desglose-de-cobro";
import { insigniaDePlan } from "./perfil-menu";
import { PALABRA_DEL_PLAN } from "./plan-estado";

const fechaLarga = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const mesYAno = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { month: "short", year: "numeric", timeZone: "UTC" });
const enDias = (n: number) => (n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`);
const PALABRA_DEL_PAGO: Record<PagoDeSuscripcion["status"], string> = { PENDING: "Pendiente", APPROVED: "Pagado", REJECTED: "No se pudo cobrar", MISMATCH: "En revisión" };

const conceptoDe = (p: PagoDeSuscripcion) => (p.months > 1 ? `Suscripción · ${p.months} meses` : "Suscripción · 1 mes");
const fechaDe = (p: PagoDeSuscripcion) => fechaLarga(p.paidAt ?? p.createdAt);
const TONO_DEL_PAGO: Record<PagoDeSuscripcion["status"], string> = {
  PENDING: "bg-warning/15 text-foreground",
  APPROVED: "bg-success/15 text-success",
  REJECTED: "bg-danger/10 text-danger",
  MISMATCH: "bg-warning/15 text-foreground",
};

const COLUMNAS = "sm:grid sm:grid-cols-[1.1fr_2fr_1fr_1fr_9rem] sm:items-center sm:gap-4";

/** Un renglón del historial: en computador va en columnas; en el celular se parte en líneas, nunca una tabla ancha. */
function Comprobante({ pago, alAbrir }: { pago: PagoDeSuscripcion; alAbrir: () => void }) {
  return (
    <li className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 text-sm ${COLUMNAS}`} data-testid="comprobante">
      <p className="font-semibold">{fechaDe(pago)}</p>
      <div className="min-w-0 basis-full sm:basis-auto">
        <p className="break-words">{conceptoDe(pago)}</p>
        {pago.status === "APPROVED" && pago.periodEnd ? <p className="text-[13px] break-words text-muted">Queda activo hasta antes del {fechaLarga(pago.periodEnd)}</p> : null}
        {pago.status !== "APPROVED" && pago.failureReason ? <p className="text-[13px] break-words text-danger">{pago.failureReason}</p> : null}
      </div>
      <span className="font-bold tabular-nums">{pesos(pago.amountCop)}</span>
      <span className={`justify-self-start rounded-full px-2.5 py-0.5 text-[12px] font-bold ${TONO_DEL_PAGO[pago.status]}`}>{PALABRA_DEL_PAGO[pago.status]}</span>
      {pago.status === "APPROVED" ? (
        <Button type="button" variant="secondary" className="min-h-11 sm:justify-self-end" onClick={alAbrir}>
          Comprobante
        </Button>
      ) : null}
    </li>
  );
}

/** El historial del año para Excel (en español separa con punto y coma y necesita la marca UTF-8 para las tildes). */
function csvDePagos(pagos: PagoDeSuscripcion[]) {
  const celda = (v: unknown) => {
    const t = String(v ?? "");
    // Lo que empiece por = + - @ se abriría en Excel como fórmula.
    return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`;
  };
  const filas = [["Fecha", "Concepto", "Valor (COP)", "Estado", "Número"], ...pagos.map((p) => [fechaDe(p), conceptoDe(p), p.amountCop, PALABRA_DEL_PAGO[p.status], p.id])];
  return `\uFEFF${filas.map((f) => f.map(celda).join(";")).join("\r\n")}`;
}

const FILTROS = [
  { id: "ano", nombre: String(new Date().getFullYear()) },
  { id: "todos", nombre: "Todos" },
  { id: "pagados", nombre: "Pagados" },
  { id: "problema", nombre: "Con problema" },
] as const;

/** Historial de pagos con filtros y el comprobante de cada pago aprobado, para imprimir o guardar en PDF. */
function Historial({ pagos, negocio }: { pagos: PagoDeSuscripcion[]; negocio: string }) {
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todos");
  const [abierto, setAbierto] = useState<PagoDeSuscripcion | null>(null);
  const ano = String(new Date().getFullYear());
  const delAno = pagos.filter((p) => (p.paidAt ?? p.createdAt).startsWith(ano));
  const visibles = pagos.filter((p) =>
    filtro === "todos" ? true : filtro === "ano" ? (p.paidAt ?? p.createdAt).startsWith(ano) : filtro === "pagados" ? p.status === "APPROVED" : p.status !== "APPROVED",
  );
  return (
    <Card>
      <section aria-labelledby="titulo-comprobantes">
        <Cabecera id="titulo-comprobantes" icono={<ReceiptText />} titulo="Historial de pagos" detalle="Cada pago aprobado tiene su comprobante." />
        <div className="px-5 pt-4 pb-2">
          <div className="flex flex-wrap gap-2">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                className={`min-h-11 cursor-pointer rounded-full border px-4 text-[13px] font-semibold ${filtro === f.id ? "border-transparent bg-foreground text-background" : "border-border"}`}
              >
                {f.nombre}
              </button>
            ))}
            {delAno.length ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 rounded-full sm:ml-auto"
                onClick={() => descargarArchivo(new Blob([csvDePagos(delAno)], { type: "text/csv;charset=utf-8" }), `pagos-redzilla-${ano}.csv`)}
              >
                <Download /> Descargar {ano}
              </Button>
            ) : null}
          </div>
        </div>
        {visibles.length ? (
          <>
            <div aria-hidden className={`hidden border-b border-border px-5 py-2 text-[11px] font-bold tracking-widest text-muted uppercase ${COLUMNAS}`}>
              <span>Fecha</span>
              <span>Concepto</span>
              <span>Valor</span>
              <span>Estado</span>
            </div>
            <ul className="divide-y divide-border pb-2">{visibles.map((p) => <Comprobante key={p.id} pago={p} alAbrir={() => setAbierto(p)} />)}</ul>
          </>
        ) : (
          <p className="px-5 pb-5 text-[13px] text-muted">{pagos.length ? "No hay pagos con ese filtro." : "Aquí verás cada pago que hagas, con su comprobante."}</p>
        )}
      </section>
      <Dialog open={!!abierto} onOpenChange={(o) => !o && setAbierto(null)} title="Comprobante de pago">
        {abierto ? (
          <div data-imprimible className="space-y-3 text-sm">
            <p className="text-center text-3xl font-extrabold">{pesos(abierto.amountCop)}</p>
            <dl className="divide-y divide-border">
              {[
                ["Negocio", negocio],
                ["Concepto", conceptoDe(abierto)],
                ["Fecha de pago", fechaDe(abierto)],
                ["Activo hasta antes del", abierto.periodEnd ? fechaLarga(abierto.periodEnd) : "—"],
                ["Pagado con", "Bold"],
                ["Número", abierto.id],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2">
                  <dt className="text-muted">{k}</dt>
                  <dd className="min-w-0 text-right font-semibold break-all">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[12px] text-muted">Soporte de pago de Redzilla CRM. No es una factura electrónica.</p>
            <Button type="button" variant="primary" className="min-h-11 w-full print:hidden" onClick={() => window.print()}>
              <Printer /> Imprimir o guardar en PDF
            </Button>
          </div>
        ) : null}
      </Dialog>
    </Card>
  );
}

const INCLUYE = ["Bandeja de WhatsApp y contactos", "Redzy, tu asistente con IA", "Difusiones con plantillas", "Resumen e informes"];

/** Lo que se ve al volver de Bold: «Pago recibido» solo cuando el aviso firmado ya lo confirmó. */
export function VueltaDeBold({ id }: { id: string }) {
  const { data: pago, isError } = usePagoDeVuelta(id);
  const qc = useQueryClient();
  const [tarde, setTarde] = useState(false);
  const aprobado = pago?.status === "APPROVED";

  useEffect(() => {
    if (!aprobado) return;
    // La cuenta ya quedó activa en el servidor: se refresca para que el plan y la fecha se vean al instante.
    void refreshSession();
    void qc.invalidateQueries({ queryKey: ["billing"] });
  }, [aprobado, qc]);

  useEffect(() => {
    const t = setTimeout(() => setTarde(true), HASTA_MS);
    return () => clearTimeout(t);
  }, []);

  if (aprobado)
    return (
      <div role="status" className="max-w-xl space-y-1 rounded-xl border border-success/30 bg-success/10 px-3 py-3 text-[13px] text-foreground">
        <p className="flex items-center gap-2 text-base font-semibold"><CheckCircle2 className="size-5 text-success" aria-hidden /> Pago recibido</p>
        <p>Tu cuenta quedó activa.{pago?.periodEnd ? ` Tu próximo pago va antes del ${fechaLarga(pago.periodEnd)}.` : ""} Abajo está tu comprobante.</p>
      </div>
    );
  if (pago?.status === "REJECTED" || pago?.status === "MISMATCH")
    return <Aviso tone="danger" className="max-w-xl">{pago.status === "REJECTED" ? "Bold no pudo cobrar el pago. No se te descontó nada de la cuenta: inténtalo de nuevo con «Pagar»." : "Recibimos el pago, pero el valor no coincide. Escríbenos y lo resolvemos."}</Aviso>;
  if (isError) return <Aviso tone="warning" className="max-w-xl">No encontramos ese pago. Si ya pagaste, tu cuenta se activa sola en unos minutos.</Aviso>;
  return (
    <Aviso tone="info" className="max-w-xl">
      <div role="status" className="flex items-start gap-2">
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
        <span>{tarde ? "Bold todavía no nos confirma el pago. No lo repitas: tu cuenta se activa sola cuando llegue la confirmación." : "Confirmando tu pago con Bold…"}</span>
      </div>
    </Aviso>
  );
}

/** Suscripción de la cuenta: plan, precio en COP, estado y fecha de renovación. Con la cuenta suspendida es la única pantalla a la que se puede entrar. */
export function SuscripcionPage() {
  const cuenta = useActiveAccount();
  const { estado, dias, venceEl, bloqueada } = useEstadoDelPlan();
  const insignia = cuenta?.basico ? null : insigniaDePlan(cuenta?.plan);
  const resumen = useResumenDeCobro();
  const pagar = usePagar();
  const vuelta = useSearchParams().get("pago");
  const [detalle, setDetalle] = useState(false);

  // A6 · El precio es el del plan de la cuenta. Mientras carga se muestra el del Básico; si el plan no tiene precio definido (null) no se puede pagar.
  const precio = resumen.data ? resumen.data.precioMensualCop : (PRECIO_MENSUAL_COP.Básico ?? null);
  const sinPrecio = precio === null;
  const cobro = resumen.data?.cobro ?? null;
  const esDemo = cuenta?.plan?.toLowerCase() === "demo";
  const aviso =
    estado === "suspendido"
      ? cuenta?.plan && cuenta.plan.toLowerCase() === "demo"
        ? "Tu prueba gratuita terminó. Realiza el pago para entrar a la bandeja y seguir usando el CRM."
        : "Tu servicio se cortó por falta de pago. Realiza el pago para volver a entrar a la bandeja y seguir usando el CRM."
      : estado === "demo"
        ? `Estás en la prueba gratuita${dias !== null ? `: termina ${enDias(dias)}` : ""}. Paga antes de que termine para no perder el acceso.`
        : estado === "vence"
          ? `Tu plan vence ${enDias(dias ?? 0)}. Paga a tiempo para no perder el servicio.`
          : null;
  // P3 · En los días de gracia el aviso fijo de arriba ya lo dice (con los días que da el servidor): aquí no se repite.
  const avisoVisible = aviso && !vuelta && !cobro?.gracia;
  const comprobantes = resumen.data?.pagos ?? [];
  const ultimoFallo = comprobantes[0]?.status === "REJECTED" && !vuelta;
  const aprobados = comprobantes.filter((p) => p.status === "APPROVED");
  const esteAno = String(new Date().getFullYear());
  const delAno = aprobados.filter((p) => (p.paidAt ?? p.createdAt).startsWith(esteAno));
  const primero = aprobados.at(-1);
  const mesesPagados = aprobados.reduce((t, p) => t + p.months, 0);
  const comoVa = estado === "suspendido" ? "suspendido" : cobro?.gracia ? "por pagar" : estado === "vence" ? "por vencer" : estado === "demo" ? "en prueba" : "al día";
  const numeroSoporte = useNumeroSoporte();

  return (
    <PageContainer className="space-y-4">
      <PestanasDeCuenta />
      <Titulo sobre={cuenta?.name ? `${cuenta.name} · Suscripción` : "Suscripción"} titulo="Tu plan," resalte={comoVa} />
      {vuelta ? <VueltaDeBold id={vuelta} /> : null}
      {avisoVisible ? <Aviso tone={estado === "activo" ? "info" : estado === "vence" ? "warning" : "danger"}>{aviso}</Aviso> : null}
      {ultimoFallo ? <Aviso tone="danger">Tu último cobro no se pudo completar. Vuelve a intentarlo con «Pagar»; si el problema sigue, escríbenos.</Aviso> : null}
      <Heroe
        imagen="/redzy/informes/trofeo.webp"
        accion={
          /* P3 · Con el detalle a mano, «Pagar» lo muestra primero. Si no se pudo cargar, va directo a Bold, que muestra el valor antes de cobrar. */
          <Button variant="primary" className={BOTON_DEL_HEROE} onClick={() => (cobro ? setDetalle(true) : pagar.mutate())} loading={!cobro && pagar.isPending} disabled={sinPrecio}>
            <CreditCard /> {sinPrecio ? "Precio por definir" : cobro ? `Pagar ${pesos(cobro.montoCop)}` : "Pagar"}
          </Button>
        }
      >
        <p className="flex flex-wrap items-center gap-2 text-xl font-bold">
          Plan {cuenta?.plan}
          {insignia ? <span className="rounded-md border border-white/50 px-1.5 py-0.5 text-[11px]">{insignia}</span> : null}
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-black">{PALABRA_DEL_PLAN[estado]}</span>
        </p>
        <p className="text-4xl font-extrabold" data-testid="precio-mensual">
          {sinPrecio ? "Precio por definir" : pesos(precio)} {sinPrecio ? null : <span className="text-[13px] font-normal text-white/80">al mes</span>}
        </p>
        <p className="text-[13px] text-white/80">
          {estado === "demo" || (estado === "suspendido" && esDemo) ? "La prueba termina" : estado === "suspendido" ? "Se cortó el" : "Fecha de corte si no pagas"}: {venceEl ? fechaLarga(venceEl) : "sin fecha, tu plan está al día"}
        </p>
      </Heroe>
      {resumen.isError && !cobro ? <Aviso tone="warning">No pudimos mostrar el total en este momento. Puedes pagar igual: Bold te muestra el valor antes de cobrar.</Aviso> : null}
      {pagar.isError && !detalle ? <Aviso tone="danger">{pagar.error.message}</Aviso> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Dato destacado titulo="Pagado este año" valor={pesos(delAno.reduce((t, p) => t + p.amountCop, 0))} detalle={delAno.length === 1 ? "1 pago" : `${delAno.length} pagos`} />
        <Dato titulo="Primer pago" valor={primero ? mesYAno(primero.paidAt ?? primero.createdAt) : "—"} detalle={primero ? (mesesPagados === 1 ? "1 mes pagado" : `${mesesPagados} meses pagados`) : "Aún no hay pagos"} />
        <Dato titulo={estado === "suspendido" ? "Se cortó el" : "Fecha de corte"} valor={venceEl ? fechaCorta(venceEl) : "Sin fecha"} detalle="Se paga con Bold, sin débito automático" />
      </div>

      <div className={`grid gap-4 ${cuenta?.basico ? "lg:grid-cols-2" : ""}`}>
        <UsoDelPlan />
        {cuenta?.basico ? (
          <Card className="min-w-0">
            <section aria-labelledby="titulo-incluye">
              <Cabecera id="titulo-incluye" icono={<ListChecks />} titulo="Lo que incluye tu plan" />
              <ul className="mt-3 divide-y divide-border px-5 text-sm">
                {INCLUYE.map((t) => (
                  <li key={t} className="flex min-h-12 items-center gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-success/15 text-success">
                      <Check className="size-4" aria-hidden />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
              <div className="m-5 mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-brand/10 p-4">
                <Star className="size-5 shrink-0 text-brand" aria-hidden />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-bold">¿Necesitas más?</p>
                  <p className="text-[13px] text-muted">Te contamos el plan Profesional.</p>
                </div>
                <Button asChild variant="secondary" className="min-h-11 w-full sm:w-auto">
                  <a href={enlaceDeAyuda(cuenta.name, numeroSoporte)} target="_blank" rel="noopener noreferrer">Preguntar</a>
                </Button>
              </div>
            </section>
          </Card>
        ) : null}
      </div>

      <Historial pagos={comprobantes} negocio={cuenta?.name ?? ""} />

      <Dialog open={detalle && !!cobro} onOpenChange={setDetalle} title="Detalle de tu pago">
        {cobro ? (
          <div className="space-y-3">
            <DesgloseDeCobro cobro={cobro} />
            <Button variant="primary" className="h-12 w-full" onClick={() => pagar.mutate()} loading={pagar.isPending}>
              <CreditCard /> Continuar a Bold
            </Button>
            {pagar.isError ? <Aviso tone="danger">{pagar.error.message}</Aviso> : null}
            <p className="text-[12px] text-muted">El pago se hace en la página segura de Bold, desde tu celular o tu computador. Al terminar, tu cuenta se activa sola{bloqueada ? " y vuelve el servicio" : ""}. Es un pago de una sola vez: cada mes pagas desde aquí, del 1 al 5.</p>
          </div>
        ) : null}
      </Dialog>
    </PageContainer>
  );
}
