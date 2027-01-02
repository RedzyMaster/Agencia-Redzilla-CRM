import { cn } from "@/lib/utils";
import { urlDeFacebook, type OrigenFacebook } from "../facebook";
import type { DesdeInvitacion } from "../google";
import { IconoFacebook } from "./canal-icons";

/**
 * «Continuar con Facebook». Es un enlace y no un botón con código: abrirlo es una navegación completa (en el celular puede
 * abrir la app de Facebook o su página de permiso) y funciona aunque la página todavía no haya terminado de cargar.
 */
export function BotonFacebook({ origen, className, compacto = false, onClick }: { origen: OrigenFacebook | DesdeInvitacion; className?: string; compacto?: boolean; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <a
      href={urlDeFacebook(origen)}
      onClick={onClick}
      aria-label="Continuar con Facebook"
      className={cn(
        "inline-flex h-11 min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-[13px] font-semibold text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 active:bg-zinc-100",
        className,
      )}
    >
      <IconoFacebook className="size-5" />
      {compacto ? (
        <>
          <span className="sm:hidden">Continuar con Facebook</span>
          <span className="hidden sm:inline">Facebook</span>
        </>
      ) : (
        "Continuar con Facebook"
      )}
    </a>
  );
}
