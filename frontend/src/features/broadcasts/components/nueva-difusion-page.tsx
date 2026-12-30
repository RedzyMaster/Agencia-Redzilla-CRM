"use client";

import { PageContainer } from "@/components/layout/page-header";
import { AccesoDifusiones } from "./acceso-difusiones";
import { AsistenteDifusion } from "./asistente-difusion";
import { Titulo } from "./piezas";

/** Nueva difusión en cuatro pasos. Solo con permiso de difusiones; sin él, el mismo aviso que la lista. */
export function NuevaDifusionPage() {
  return (
    <PageContainer className="space-y-4">
      <AccesoDifusiones sinPermiso={<Titulo inicio="Nueva" rojo="difusión" volver="/difusiones" />}>{() => <AsistenteDifusion />}</AccesoDifusiones>
    </PageContainer>
  );
}
