"use client";

import { PageContainer } from "@/components/layout/page-header";
import { Encabezado } from "@/features/shell/components/encabezado";
import { AccesoDifusiones } from "./acceso-difusiones";
import { AsistenteDifusion } from "./asistente-difusion";

/** Nueva difusión en cuatro pasos. Solo con permiso de difusiones; sin él, el mismo aviso que la lista. */
export function NuevaDifusionPage() {
  return (
    <PageContainer className="space-y-4">
      <AccesoDifusiones sinPermiso={<Encabezado seccion="Crear" titulo="Nueva" resalte="difusión" volver={{ href: "/difusiones", nombre: "Difusiones" }} />}>{() => <AsistenteDifusion />}</AccesoDifusiones>
    </PageContainer>
  );
}
