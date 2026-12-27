import type { Metadata } from "next";
import { AdminShell } from "@/features/admin-shell/components/admin-shell";

export const metadata: Metadata = { title: { default: "Administración", template: "%s · Administración" }, robots: { index: false, follow: false } };

/** X4 · El administrador de la plataforma tiene su propio marco: nada de lo que hay aquí pasa por el de la app de clientes. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
