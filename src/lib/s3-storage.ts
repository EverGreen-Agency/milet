import crypto from "node:crypto";

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  urlStyle: "path" | "virtual";
}

export interface S3UploadResult {
  uploaded: boolean;
  fileKey: string | null;
  reason?: string;
}

function cleanEnv(value: string | undefined): string {
  return String(value ?? "").trim();
}

export function loadS3StorageConfig(
  env: Record<string, string | undefined> = process.env
): S3StorageConfig | null {
  const endpoint = cleanEnv(env.S3_ENDPOINT);
  const bucket = cleanEnv(env.S3_BUCKET);
  const accessKeyId = cleanEnv(env.S3_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(env.S3_SECRET_ACCESS_KEY);

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    endpoint: endpoint.replace(/\/$/, ""),
    region: cleanEnv(env.S3_REGION) || "iad",
    bucket,
    accessKeyId,
    secretAccessKey,
    urlStyle: cleanEnv(env.S3_URL_STYLE).toLowerCase() === "virtual" ? "virtual" : "path"
  };
}

export function sanitizeUploadFileName(fileName: string): string {
  return (fileName || "fatura.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

export function signS3PutHeaders(params: {
  endpoint: string;
  bucket: string;
  key: string;
  contentType: string;
  payloadHash: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  urlStyle: "path" | "virtual";
  date?: Date;
}): { url: string; headers: Record<string, string> } {
  const date = params.date ?? new Date();
  const isoDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = isoDate.slice(0, 8);
  const parsedEndpoint = new URL(params.endpoint);
  const basePath = parsedEndpoint.pathname.replace(/\/$/, "");

  const host =
    params.urlStyle === "virtual"
      ? `${params.bucket}.${parsedEndpoint.host}`
      : parsedEndpoint.host;
  const canonicalUri =
    params.urlStyle === "virtual"
      ? `${basePath}/${params.key}`.replace(/\/{2,}/g, "/")
      : `${basePath}/${params.bucket}/${params.key}`.replace(/\/{2,}/g, "/");
  const url = `${parsedEndpoint.protocol}//${host}${canonicalUri}`;

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${params.payloadHash}\nx-amz-date:${isoDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = `PUT\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${params.payloadHash}`;
  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const canonicalHash = crypto.createHash("sha256").update(canonicalRequest).digest("hex");
  const stringToSign = `AWS4-HMAC-SHA256\n${isoDate}\n${credentialScope}\n${canonicalHash}`;

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    url,
    headers: {
      "content-type": params.contentType,
      "x-amz-content-sha256": params.payloadHash,
      "x-amz-date": isoDate,
      authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    }
  };
}

export async function uploadBufferToS3(
  buffer: Buffer,
  key: string,
  contentType: string,
  config: S3StorageConfig | null = loadS3StorageConfig(),
  httpFetch: typeof fetch = fetch
): Promise<S3UploadResult> {
  if (!config) {
    return { uploaded: false, fileKey: null, reason: "s3_unconfigured" };
  }

  try {
    const payloadHash = crypto.createHash("sha256").update(buffer).digest("hex");
    const signed = signS3PutHeaders({
      endpoint: config.endpoint,
      bucket: config.bucket,
      key,
      contentType,
      payloadHash,
      region: config.region,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      urlStyle: config.urlStyle
    });

    const res = await httpFetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(buffer)
    });

    if (!res.ok) {
      return { uploaded: false, fileKey: null, reason: `s3_http_${res.status}` };
    }

    return { uploaded: true, fileKey: key };
  } catch {
    return { uploaded: false, fileKey: null, reason: "s3_network_error" };
  }
}
