import { NextResponse, type NextRequest } from "next/server";
import { decidirRuta, interruptorEncendido } from "@/lib/modo-admin";

/**
 * X3 · Separa el ingreso del administrador (su dirección propia) del de clientes.
 * X6 · Con el interruptor ADMIN_AUDIENCE_ENFORCED encendido, el administrador vive solo en su dirección. Se lee en cada petición:
 * es una variable del servidor (no se incrusta al compilar), así que encenderla o apagarla no exige recompilar la web.
 */
export function proxy(request: NextRequest) {
  const d = decidirRuta(request.headers.get("host"), request.nextUrl.pathname, interruptorEncendido(process.env.ADMIN_AUDIENCE_ENFORCED));
  if (d.tipo === "pasar") return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = d.a;
  return d.tipo === "reescribir" ? NextResponse.rewrite(url) : NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/login", "/ingreso-admin", "/admin/:path*", "/registro/:path*", "/invitacion/:path*", "/clave/:path*", "/ingreso/:path*"],
};
