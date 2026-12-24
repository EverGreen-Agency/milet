import { describe, expect, it } from "vitest";
import {
  attributionMetadata,
  describeAttribution,
  mergeAttribution,
  sanitizeAttribution,
  touchFromVisit,
  type AttributionSnapshot
} from "./attribution";

const NOW = new Date("2026-12-23T12:00:00.000Z");
const SITE = "https://www.usemilet.com.br";

describe("origem das visitas", () => {
  it("captures campaign parameters and the landing page from a tagged link", () => {
    const touch = touchFromVisit({
      url: `${SITE}/hora-certa?utm_source=Instagram&utm_medium=social&utm_campaign=Hora Certa&utm_content=s12`,
      referrer: "https://l.instagram.com/",
      now: NOW
    });

    expect(touch).toEqual({
      source: "instagram",
      medium: "social",
      campaign: "hora-certa",
      content: "s12",
      referrerHost: "l.instagram.com",
      landingPath: "/hora-certa",
      at: NOW.toISOString()
    });
  });

  it("names the social network when the link has no campaign parameters", () => {
    expect(touchFromVisit({ url: `${SITE}/`, referrer: "https://lnkd.in/abc", now: NOW })).toMatchObject({
      source: "linkedin",
      medium: "social",
      referrerHost: "lnkd.in"
    });
    expect(touchFromVisit({ url: `${SITE}/`, referrer: "https://www.google.com.br/", now: NOW })).toMatchObject({
      source: "google",
      medium: "organic"
    });
  });

  it("treats typed visits and the site's own pages as direct", () => {
    expect(touchFromVisit({ url: `${SITE}/hora-certa`, referrer: "", now: NOW })).toEqual({
      source: "direto",
      landingPath: "/hora-certa",
      at: NOW.toISOString()
    });
    expect(touchFromVisit({ url: `${SITE}/diagnostico`, referrer: `${SITE}/`, now: NOW }).source).toBe("direto");
  });

  it("drops campaign values that look like an e-mail address", () => {
    const touch = touchFromVisit({ url: `${SITE}/?utm_source=newsletter&utm_term=ana@empresa.com.br`, now: NOW });

    expect(touch.term).toBeUndefined();
    expect(touch.source).toBe("newsletter");
  });

  it("keeps the first visit and updates the last one only for campaign visits", () => {
    const first = touchFromVisit({ url: `${SITE}/?utm_source=youtube&utm_campaign=s01`, now: NOW });
    const later = new Date("2026-12-25T12:00:00.000Z");
    const linkedin = touchFromVisit({ url: `${SITE}/hora-certa`, referrer: "https://www.linkedin.com/", now: later });
    const typed = touchFromVisit({ url: `${SITE}/`, now: later });

    const afterLinkedin = mergeAttribution({ first, last: first }, linkedin, later);
    expect(afterLinkedin.first.source).toBe("youtube");
    expect(afterLinkedin.last.source).toBe("linkedin");
    expect(mergeAttribution(afterLinkedin, typed, later)).toBe(afterLinkedin);
  });

  it("starts over when the first visit is older than the attribution window", () => {
    const old = touchFromVisit({ url: `${SITE}/?utm_source=x`, now: new Date("2026-10-01T00:00:00.000Z") });
    const typed = touchFromVisit({ url: `${SITE}/`, now: NOW });

    expect(mergeAttribution({ first: old, last: old }, typed, NOW)).toEqual({ first: typed, last: typed });
  });

  it("labels unknown referrers as referral and survives a broken landing URL", () => {
    expect(touchFromVisit({ url: `${SITE}/?utm_source=parceiro&utm_term=energia`, referrer: "https://blog.exemplo.com.br/post", now: NOW })).toEqual({
      source: "parceiro",
      term: "energia",
      referrerHost: "blog.exemplo.com.br",
      landingPath: "/",
      at: NOW.toISOString()
    });
    expect(touchFromVisit({ url: `${SITE}/`, referrer: "https://blog.exemplo.com.br/post", now: NOW })).toMatchObject({
      source: "blog.exemplo.com.br",
      medium: "referral"
    });
    expect(touchFromVisit({ url: "não é uma url", referrer: "também não", now: NOW })).toEqual({
      source: "direto",
      landingPath: "/",
      at: NOW.toISOString()
    });
  });

  it("treats an unreadable first visit as expired", () => {
    const typed = touchFromVisit({ url: `${SITE}/`, now: NOW });
    const broken = { ...typed, at: "ontem" };

    expect(mergeAttribution({ first: broken, last: broken }, typed, NOW)).toEqual({ first: typed, last: typed });
  });

  it("accepts only well-formed payloads from the browser", () => {
    expect(sanitizeAttribution([])).toBeNull();
    expect(sanitizeAttribution({ first: [] })).toBeNull();
    expect(sanitizeAttribution({ first: { source: "x", landingPath: "/", at: "não é data" } })).toBeNull();
    expect(
      sanitizeAttribution({
        first: { source: 42, medium: "!!!", referrerHost: "host inválido!", landingPath: "https://fora.com/x", at: NOW.toISOString() },
        last: "inválido"
      })
    ).toEqual({
      first: { source: "direto", landingPath: "/", at: NOW.toISOString() },
      last: { source: "direto", landingPath: "/", at: NOW.toISOString() }
    });

    expect(sanitizeAttribution(null)).toBeNull();
    expect(sanitizeAttribution({ first: { source: "instagram" } })).toBeNull();

    const sanitized = sanitizeAttribution({
      first: {
        source: "Instagram<script>",
        landingPath: "/hora-certa?email=ana@empresa.com.br",
        at: NOW.toISOString(),
        extra: "ignorado"
      }
    });
    expect(sanitized).toEqual({
      first: { source: "instagram-script", landingPath: "/hora-certa", at: NOW.toISOString() },
      last: { source: "instagram-script", landingPath: "/hora-certa", at: NOW.toISOString() }
    });
  });

  it("describes the origin for the team e-mail and flattens it for funnel events", () => {
    const first = touchFromVisit({ url: `${SITE}/hora-certa?utm_source=instagram&utm_medium=social&utm_campaign=hora-certa`, now: NOW });
    const last = touchFromVisit({ url: `${SITE}/`, referrer: "https://t.co/xyz", now: NOW });
    const snapshot: AttributionSnapshot = { first, last };

    expect(describeAttribution({ first, last: first })).toBe("instagram / social / hora-certa (entrada: /hora-certa)");
    expect(describeAttribution(snapshot)).toBe(
      "instagram / social / hora-certa (entrada: /hora-certa); última visita: x / social (entrada: /)"
    );
    expect(describeAttribution(null)).toBeUndefined();
    expect(attributionMetadata(null)).toEqual({});
    expect(attributionMetadata(snapshot)).toEqual({
      first_source: "instagram",
      first_medium: "social",
      first_campaign: "hora-certa",
      first_landing: "/hora-certa",
      last_source: "x",
      last_medium: "social"
    });
  });
});
