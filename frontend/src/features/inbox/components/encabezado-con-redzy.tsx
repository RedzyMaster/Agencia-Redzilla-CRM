import Image from "next/image";

/** El título de la lista con la cara de Redzy y, en una línea, lo que hay pendiente. Con todo al día, Redzy lo celebra. */
export function EncabezadoConRedzy({ sinLeer, porResponder }: { sinLeer?: number; porResponder?: number }) {
  const cargado = sinLeer !== undefined && porResponder !== undefined;
  const alDia = cargado && sinLeer === 0 && porResponder === 0;
  return (
    <div data-testid="encabezado-con-redzy" className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden className="size-12 shrink-0">
        <Image src={alDia ? "/redzy/celebra.webp" : "/redzy/chats.webp"} alt="" width={48} height={48} unoptimized className="size-12 object-contain" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[17px] leading-tight font-bold tracking-tight text-foreground">RedzyChats</p>
        <p className="mt-0.5 flex min-h-[15px] flex-wrap gap-x-2 text-[12px] leading-tight text-muted tabular">
          {!cargado ? null : alDia ? (
            "¡Todo al día!"
          ) : (
            <>
              <span className={sinLeer > 0 ? "font-semibold text-brand" : undefined}>{sinLeer} sin leer</span> <span>{porResponder} por responder</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
