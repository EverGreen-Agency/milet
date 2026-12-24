"use client";

import {
  mergeAttribution,
  sanitizeAttribution,
  touchFromVisit,
  type AttributionSnapshot
} from "@/domain/attribution";

export const ATTRIBUTION_STORAGE_KEY = "milet-attribution";

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** Origem guardada neste navegador (fica só aqui; segue com o diagnóstico quando a pessoa o envia). */
export function readAttribution(storage: Pick<Storage, "getItem"> | undefined = browserStorage()): AttributionSnapshot | null {
  try {
    const raw = storage?.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? sanitizeAttribution(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Registra a visita atual: guarda a primeira e atualiza a última quando vem de campanha ou indicação. */
export function captureAttribution(): AttributionSnapshot | null {
  const storage = browserStorage();
  if (!storage) return null;

  const now = new Date();
  const touch = touchFromVisit({ url: window.location.href, referrer: document.referrer, now });
  const next = mergeAttribution(readAttribution(storage), touch, now);
  try {
    storage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Navegação privada ou armazenamento cheio: segue sem origem.
  }
  return next;
}
