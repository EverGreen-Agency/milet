import { describe, expect, it, vi } from "vitest";
import {
  loadS3StorageConfig,
  sanitizeUploadFileName,
  signS3PutHeaders,
  uploadBufferToS3
} from "./s3-storage";

describe("s3-storage", () => {
  it("loads config when all env vars are set and returns null otherwise", () => {
    expect(loadS3StorageConfig({})).toBeNull();

    const cfgPath = loadS3StorageConfig({
      S3_ENDPOINT: "https://storage.railway.app/",
      S3_BUCKET: "milet-invoices",
      S3_ACCESS_KEY_ID: "AKIA_TEST",
      S3_SECRET_ACCESS_KEY: "SECRET_TEST"
    });
    expect(cfgPath).toEqual({
      endpoint: "https://storage.railway.app",
      region: "iad",
      bucket: "milet-invoices",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      urlStyle: "path"
    });

    const cfgVirtual = loadS3StorageConfig({
      S3_ENDPOINT: "https://storage.railway.app",
      S3_BUCKET: "milet-invoices",
      S3_ACCESS_KEY_ID: "AKIA_TEST",
      S3_SECRET_ACCESS_KEY: "SECRET_TEST",
      S3_REGION: "us-east-1",
      S3_URL_STYLE: "virtual"
    });
    expect(cfgVirtual?.urlStyle).toBe("virtual");
    expect(cfgVirtual?.region).toBe("us-east-1");
  });

  it("sanitizes filenames and signs AWS SigV4 PUT headers for path and virtual styles", () => {
    expect(sanitizeUploadFileName("fatura Cemig (agosto)!.pdf")).toBe("fatura_Cemig__agosto__.pdf");
    expect(sanitizeUploadFileName("")).toBe("fatura.pdf");

    const pathSigned = signS3PutHeaders({
      endpoint: "https://storage.railway.app",
      bucket: "milet-invoices",
      key: "invoices/test.pdf",
      contentType: "application/pdf",
      payloadHash: "abc123",
      region: "iad",
      accessKeyId: "AKIA",
      secretAccessKey: "SECRET",
      urlStyle: "path",
      date: new Date("2026-12-06T12:00:00.000Z")
    });
    expect(pathSigned.url).toBe("https://storage.railway.app/milet-invoices/invoices/test.pdf");
    expect(pathSigned.headers.authorization).toContain("AWS4-HMAC-SHA256 Credential=AKIA/20261206/iad/s3/aws4_request");

    const virtualSigned = signS3PutHeaders({
      endpoint: "https://storage.railway.app",
      bucket: "milet-invoices",
      key: "invoices/test.pdf",
      contentType: "application/pdf",
      payloadHash: "abc123",
      region: "iad",
      accessKeyId: "AKIA",
      secretAccessKey: "SECRET",
      urlStyle: "virtual",
      date: new Date("2026-12-06T12:00:00.000Z")
    });
    expect(virtualSigned.url).toBe("https://milet-invoices.storage.railway.app/invoices/test.pdf");
  });

  it("uploads buffer to S3 and handles unconfigured, HTTP error and network error cases", async () => {
    const buf = Buffer.from("pdf-bytes");

    expect(await uploadBufferToS3(buf, "k", "application/pdf", null)).toEqual({
      uploaded: false,
      fileKey: null,
      reason: "s3_unconfigured"
    });

    const cfg = loadS3StorageConfig({
      S3_ENDPOINT: "https://storage.railway.app",
      S3_BUCKET: "milet",
      S3_ACCESS_KEY_ID: "AKIA",
      S3_SECRET_ACCESS_KEY: "SECRET"
    })!;

    const okFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    expect(await uploadBufferToS3(buf, "invoices/1.pdf", "application/pdf", cfg, okFetch as unknown as typeof fetch)).toEqual({
      uploaded: true,
      fileKey: "invoices/1.pdf"
    });

    const errFetch = vi.fn().mockResolvedValue({ ok: false, status: 403 });
    expect(await uploadBufferToS3(buf, "invoices/1.pdf", "application/pdf", cfg, errFetch as unknown as typeof fetch)).toEqual({
      uploaded: false,
      fileKey: null,
      reason: "s3_http_403"
    });

    const netFetch = vi.fn().mockRejectedValue(new Error("timeout"));
    expect(await uploadBufferToS3(buf, "invoices/1.pdf", "application/pdf", cfg, netFetch as unknown as typeof fetch)).toEqual({
      uploaded: false,
      fileKey: null,
      reason: "s3_network_error"
    });
  });
});
