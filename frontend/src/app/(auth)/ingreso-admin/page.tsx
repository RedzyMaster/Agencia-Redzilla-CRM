import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLoginForm } from "@/features/auth/components/admin-login-form";

export const metadata: Metadata = { title: "Administración · Ingreso", robots: { index: false, follow: false } };

/** X3 · Ingreso del administrador de la plataforma. Solo se sirve en su dirección propia (admin.…); ver `proxy.ts`. */
export default function IngresoAdminPage() {
  return (
    <Suspense>
      <AdminLoginForm />
    </Suspense>
  );
}
