import { describe, expect, it, vi } from "vitest";
import {
  dispatchIntakeEmails,
  escapeHtml,
  loadResendConfig,
  sendPartnerApplicationEmail,
  sendPortalMagicLinkEmail,
  type IntakeNotificationPayload
} from "./resend-mailer";

const SAMPLE_INTAKE: IntakeNotificationPayload = {
  protocolId: "INT-1234",
  profile: "company",
  name: "Carlos <Silva>",
  email: "carlos@empresa.com.br",
  phone: "(31) 99999-0000",
  companyName: "Padaria Horizonte",
  documentNumber: "12.345.678/0001-90",
  city: "Belo Horizonte",
  state: "MG",
  distributor: "Cemig",
  consumptionKwh: 12480,
  total: 10920,
  contractedDemandKw: 75,
  voltageGroup: "A4",
  period: "2026-08",
  selectedProposalId: "PROP-ACL-INCENTIVADA",
  fileKey: "invoices/1234.pdf"
};

describe("resend-mailer", () => {
  it("escapes HTML and loads Resend config safely", () => {
    expect(escapeHtml(`<a href="x" data-y='1'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; data-y=&#39;1&#39;&gt;&amp;&lt;/a&gt;"
    );

    expect(loadResendConfig({})).toBeNull();
    expect(
      loadResendConfig({
        RESEND_API_KEY: "re_123",
        RESEND_FROM: "Milet <contato@milet.com.br>",
        INTAKE_NOTIFICATION_TO: "time@milet.com.br"
      })
    ).toEqual({
      apiKey: "re_123",
      from: "Milet <contato@milet.com.br>",
      replyTo: undefined,
      notificationTo: "time@milet.com.br"
    });

    expect(
      loadResendConfig({
        RESEND_API_KEY: "re_123",
        RESEND_FROM: "Milet <contato@milet.com.br>",
        RESEND_REPLY_TO: "suporte@milet.com.br",
        INTAKE_NOTIFICATION_TO: "time@milet.com.br"
      })?.replyTo
    ).toBe("suporte@milet.com.br");
  });

  it("dispatches team and client emails and handles unconfigured, invalid email and network errors", async () => {
    expect(await dispatchIntakeEmails(SAMPLE_INTAKE, null)).toEqual({
      teamNotified: false,
      acknowledgementSent: false,
      reason: "resend_unconfigured"
    });

    const cfg = loadResendConfig({
      RESEND_API_KEY: "re_123",
      RESEND_FROM: "contato@milet.com.br",
      RESEND_REPLY_TO: "reply@milet.com.br",
      INTAKE_NOTIFICATION_TO: "time@milet.com.br"
    })!;

    const okFetch = vi.fn().mockResolvedValue({ ok: true });
    expect(await dispatchIntakeEmails(SAMPLE_INTAKE, cfg, okFetch as unknown as typeof fetch)).toEqual({
      teamNotified: true,
      acknowledgementSent: true
    });
    expect(okFetch).toHaveBeenCalledTimes(2);

    const cfgNoReply = { ...cfg, replyTo: undefined };
    const noEmailPayload: IntakeNotificationPayload = {
      ...SAMPLE_INTAKE,
      name: "",
      email: "",
      city: "São Paulo",
      state: "",
      companyName: undefined,
      fileKey: null
    };
    const oneFetch = vi.fn().mockResolvedValue({ ok: true });
    expect(await dispatchIntakeEmails(noEmailPayload, cfgNoReply, oneFetch as unknown as typeof fetch)).toEqual({
      teamNotified: true,
      acknowledgementSent: false
    });
    expect(oneFetch).toHaveBeenCalledTimes(1);

    const onlyStatePayload: IntakeNotificationPayload = {
      ...noEmailPayload,
      city: undefined,
      state: "MG",
      email: "a@b.com"
    };
    expect(await dispatchIntakeEmails(onlyStatePayload, cfgNoReply, oneFetch as unknown as typeof fetch)).toEqual({
      teamNotified: true,
      acknowledgementSent: true
    });

    const failFetch = vi.fn().mockRejectedValue(new Error("down"));
    expect(await dispatchIntakeEmails(SAMPLE_INTAKE, cfg, failFetch as unknown as typeof fetch)).toEqual({
      teamNotified: false,
      acknowledgementSent: false,
      reason: "resend_network_error"
    });
  });

  it("links the client acknowledgement to the portal only when a portal URL is given", async () => {
    const cfg = loadResendConfig({
      RESEND_API_KEY: "re_123",
      RESEND_FROM: "contato@milet.com.br",
      INTAKE_NOTIFICATION_TO: "time@milet.com.br"
    })!;
    const ackHtml = async (payload: IntakeNotificationPayload) => {
      const spy = vi.fn().mockResolvedValue({ ok: true });
      await dispatchIntakeEmails(payload, cfg, spy as unknown as typeof fetch);
      return String(JSON.parse(spy.mock.calls[1]![1].body).html);
    };

    const withPortal = await ackHtml({
      ...SAMPLE_INTAKE,
      portalUrl: "https://milet.vercel.app/login?email=carlos%40empresa.com.br&origem=\"x\""
    });
    expect(withPortal).toContain(
      'href="https://milet.vercel.app/login?email=carlos%40empresa.com.br&amp;origem=&quot;x&quot;"'
    );
    expect(withPortal).toContain("Acompanhar meu diagnóstico");

    const withoutPortal = await ackHtml(SAMPLE_INTAKE);
    expect(withoutPortal).not.toContain("Acompanhar meu diagnóstico");
  });

  it("sends portal Magic Link emails and fails safely when unconfigured or offline", async () => {
    expect(
      await sendPortalMagicLinkEmail(
        { email: "a@b.com", displayName: "Ana", loginUrl: "https://milet.vercel.app/login?token=1" },
        {}
      )
    ).toBe(false);

    const okFetch = vi.fn().mockResolvedValue({ ok: true });
    expect(
      await sendPortalMagicLinkEmail(
        { email: "a@b.com", displayName: "Ana", loginUrl: "https://milet.vercel.app/login?token=1" },
        { RESEND_API_KEY: "re_123", RESEND_FROM: "contato@milet.com.br" },
        okFetch as unknown as typeof fetch
      )
    ).toBe(true);

    const errFetch = vi.fn().mockRejectedValue(new Error("net"));
    expect(
      await sendPortalMagicLinkEmail(
        { email: "a@b.com", displayName: "Ana", loginUrl: "https://milet.vercel.app/login?token=1" },
        { RESEND_API_KEY: "re_123", RESEND_FROM: "contato@milet.com.br" },
        errFetch as unknown as typeof fetch
      )
    ).toBe(false);
  });

  it("sends partner application emails cleanly", async () => {
    expect(
      await sendPartnerApplicationEmail(
        {
          protocolId: "PAR-1",
          role: "USINA",
          companyName: "Solar Co",
          contactName: "Ana",
          email: "ana@solar.com"
        },
        null
      )
    ).toBe(false);

    const cfg = loadResendConfig({
      RESEND_API_KEY: "re_test_123",
      RESEND_FROM: "Milet <contato@milet.com.br>",
      INTAKE_NOTIFICATION_TO: "time@milet.com.br"
    });
    const okFetch = vi.fn().mockResolvedValue({ ok: true });
    expect(
      await sendPartnerApplicationEmail(
        {
          protocolId: "PAR-2",
          role: "USINA",
          companyName: "Solar Co",
          contactName: "Ana",
          email: "ana@solar.com",
          phone: "(31) 99999-0000",
          documentNumber: "12.345.678/0001-90",
          distributor: "Cemig"
        },
        cfg,
        okFetch as unknown as typeof fetch
      )
    ).toBe(true);

    expect(
      await sendPartnerApplicationEmail(
        {
          protocolId: "PAR-3",
          role: "COMERCIALIZADORA",
          companyName: "Alvorada",
          contactName: "Beto",
          email: ""
        },
        cfg,
        okFetch as unknown as typeof fetch
      )
    ).toBe(true);

    const errFetch = vi.fn().mockRejectedValue(new Error("down"));
    expect(
      await sendPartnerApplicationEmail(
        {
          protocolId: "PAR-4",
          role: "COMERCIALIZADORA",
          companyName: "Alvorada",
          contactName: "Beto",
          email: "beto@alvorada.com"
        },
        cfg,
        errFetch as unknown as typeof fetch
      )
    ).toBe(false);
  });
});
