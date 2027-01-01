"use client";

import { PageContainer } from "@/components/layout/page-header";
import { Encabezado } from "@/features/shell/components/encabezado";
import { GruposDeSoporte } from "./grupos-de-soporte";
import { NumeroDeAsistencia } from "./numero-de-asistencia";
import { VideosDeCapacitacion } from "./videos-de-capacitacion";

/** Administrador → «Soporte» (A7): grupos de WhatsApp pendientes, número de asistencia y videos de «Aprende». */
export function SoportePage() {
  return (
    <PageContainer className="space-y-6">
      <Encabezado plataforma seccion="Soporte" titulo="Ayuda para" resalte="cada cuenta" />
      <GruposDeSoporte />
      <NumeroDeAsistencia />
      <VideosDeCapacitacion />
    </PageContainer>
  );
}
