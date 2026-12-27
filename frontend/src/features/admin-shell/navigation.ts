import { Building2, Coins, Headset, KeyRound, ScrollText, ShieldCheck, type LucideIcon } from "lucide-react";

export interface SeccionAdmin {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** X4 · Las secciones del administrador de la plataforma. Solo las lee su propio marco: la app de clientes no las conoce. */
export const ADMIN_NAV: SeccionAdmin[] = [
  { href: "/admin/empresas", label: "Empresas", icon: Building2 },
  { href: "/admin/consumo-ia", label: "Consumo IA", icon: Coins },
  { href: "/admin/ia-plataforma", label: "IA de la plataforma", icon: KeyRound },
  { href: "/admin/soporte", label: "Soporte", icon: Headset },
  { href: "/admin/auditoria", label: "Auditoría", icon: ScrollText },
  { href: "/admin/operadores", label: "Operadores", icon: ShieldCheck },
];

/** A dónde entra el operador y a dónde vuelve desde la cuenta de un cliente. */
export const INICIO_ADMIN = "/admin/empresas";

/** ¿Esta dirección es del entorno del administrador? */
export const esRutaAdmin = (pathname: string | null | undefined) => pathname === "/admin" || (pathname ?? "").startsWith("/admin/");
