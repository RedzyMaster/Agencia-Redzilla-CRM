import { NextResponse, type NextRequest } from "next/server";
import { decidirRuta } from "@/lib/modo-admin";

/** X3 · Separa el ingreso del administrador (su dirección propia) del de clientes. */
export function proxy(request: NextRequest) {
  const d = decidirRuta(request.headers.get("host"), request.nextUrl.pathname);
  if (d.tipo === "pasar") return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = d.a;
  return d.tipo === "reescribir" ? NextResponse.rewrite(url) : NextResponse.redirect(url);
}

export const config = {
  matcher: ["/login", "/ingreso-admin", "/registro/:path*", "/invitacion/:path*", "/clave/:path*", "/ingreso/:path*"],
};
