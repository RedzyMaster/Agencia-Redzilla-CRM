import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:pt-8 md:pb-[var(--alto-de-la-ayuda,2rem)]", className)}>{children}</div>;
}
