"use client";

import { attributionMetadata } from "@/domain/attribution";
import type { PmeVariant, TelemetryEventName } from "@/domain/experiments";
import { hasAnalyticsConsent } from "@/lib/analytics-consent";
import { readAttribution } from "@/lib/attribution-storage";
import { captureValidationEvent } from "@/lib/posthog-client";

const STORAGE_KEY = "milet-validation-session";

export function getValidationSessionId(): string {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved) return saved;
  const generated = `session-${crypto.randomUUID().toLowerCase()}`;
  window.localStorage.setItem(STORAGE_KEY, generated);
  return generated;
}

export function trackValidationEvent(
  event: TelemetryEventName,
  variant?: PmeVariant,
  metadata?: Record<string, string | number | boolean>
): void {
  if (!hasAnalyticsConsent()) return;

  const visitorId = getValidationSessionId();
  // Origem da visita (campanha/rede social) junto de cada evento, para comparar canais no funil.
  const enriched = { ...attributionMetadata(readAttribution()), ...metadata };
  captureValidationEvent(event, variant, enriched);

  void fetch("/api/experiments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, visitorId, variant, metadata: enriched }),
    keepalive: true
  }).catch(() => {});
}
