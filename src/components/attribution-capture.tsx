"use client";

import { useEffect } from "react";
import { captureAttribution } from "@/lib/attribution-storage";

/** Guarda de onde veio a visita (campanha, rede social ou acesso direto). Não renderiza nada. */
export function AttributionCapture() {
  useEffect(() => {
    captureAttribution();
  }, []);
  return null;
}
