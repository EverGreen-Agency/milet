import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { sanitizeAndCheckExtractedInvoice } from "@/domain/energy-engine";
import { sanitizeUploadFileName, uploadBufferToS3 } from "@/lib/s3-storage";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp"
]);

// Base64 expande ~33%; ~4,2M chars (~3,0 MB binários) mantém margem segura abaixo do teto 4,5 MB Vercel.
const MAX_BASE64_LENGTH = 4_200_000;

export const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    distributor: { type: "string" },
    period: { type: "string" },
    consumptionKwh: { type: "number" },
    total: { type: "number" },
    contractedDemandKw: { type: "number" },
    voltageGroup: { type: "string" },
    tariffFlag: { type: "string" },
    tariffModality: { type: "string" },
    confidence: { type: "number" }
  },
  required: ["distributor", "consumptionKwh", "total"]
} as const;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const fileData = body.fileData || body.fileBase64;
    const mimeType = String(body.mimeType || "application/pdf").trim().toLowerCase();
    const fileName = sanitizeUploadFileName(String(body.fileName || "fatura.pdf"));

    if (!fileData) {
      return NextResponse.json({ message: "Conteúdo do arquivo ausente." }, { status: 400 });
    }

    if (String(fileData).length > MAX_BASE64_LENGTH) {
      return NextResponse.json({ message: "Arquivo excede o limite seguro de 3 MB." }, { status: 413 });
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ message: "Tipo de arquivo não suportado." }, { status: 400 });
    }

    const fileBuffer = Buffer.from(String(fileData), "base64");
    const candidateKey = `invoices/${crypto.randomUUID()}-${fileName}`;
    const s3Result = await uploadBufferToS3(fileBuffer, candidateKey, mimeType);
    if (!s3Result.uploaded && s3Result.reason && s3Result.reason !== "s3_unconfigured") {
      console.warn("[extract-invoice] S3 archival warning:", { reason: s3Result.reason });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          ok: false,
          code: "OCR_UNCONFIGURED",
          message:
            "Leitura automática por IA não está configurada neste ambiente. Preencha os campos na próxima etapa ou teste com uma fatura de demonstração.",
          fileKey: s3Result.fileKey,
          fileArchived: s3Result.uploaded
        },
        { status: 503 }
      );
    }

    const startedAt = Date.now();
    const geminiModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`;
    const payload = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: "Você é um auditor regulatório especialista em faturas de energia elétrica do Brasil. Extraia estritamente os campos solicitados em JSON válido: distributor, period (AAAA-MM), consumptionKwh (número), total (número), contractedDemandKw (número ou zero), voltageGroup (ex: A4, B1, B3), tariffFlag, tariffModality (ex: Horossazonal Verde, Horossazonal Azul, Convencional) e confidence (número de 0 a 1). Nunca invente dados ilegíveis."
            },
            {
              inlineData: {
                mimeType,
                data: fileData
              }
            }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: EXTRACTION_SCHEMA,
        temperature: 0.1
      }
    };

    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(payload)
    });

    if (!geminiRes.ok) {
      console.error("[extract-invoice] Gemini API failed", {
        model: geminiModel,
        status: geminiRes.status,
        latencyMs: Date.now() - startedAt
      });
      return NextResponse.json(
        {
          ok: false,
          code: "OCR_PROVIDER_ERROR",
          message:
            "Não foi possível concluir a leitura automática desta fatura no momento. Avance para preencher ou conferir os dados manualmente.",
          fileKey: s3Result.fileKey,
          fileArchived: s3Result.uploaded
        },
        { status: 502 }
      );
    }

    const geminiJson = await geminiRes.json();
    const candidateText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidateText) {
      console.error("[extract-invoice] Empty candidate text from Gemini", { model: geminiModel });
      return NextResponse.json(
        {
          ok: false,
          code: "OCR_EMPTY_OUTPUT",
          message:
            "A leitura automática não conseguiu extrair texto legível deste arquivo. Tente outro arquivo ou preencha manualmente.",
          fileKey: s3Result.fileKey,
          fileArchived: s3Result.uploaded
        },
        { status: 422 }
      );
    }

    let parsedRaw: Record<string, unknown>;
    try {
      parsedRaw = JSON.parse(candidateText) as Record<string, unknown>;
    } catch {
      console.error("[extract-invoice] Invalid JSON returned by Gemini", { model: geminiModel });
      return NextResponse.json(
        {
          ok: false,
          code: "OCR_INVALID_JSON",
          message:
            "A resposta da leitura automática veio malformada. Preencha manualmente ou envie outra imagem da fatura.",
          fileKey: s3Result.fileKey,
          fileArchived: s3Result.uploaded
        },
        { status: 422 }
      );
    }

    const sanity = sanitizeAndCheckExtractedInvoice(parsedRaw);
    if (!sanity.valid || !sanity.invoice) {
      return NextResponse.json(
        {
          ok: false,
          code: "OCR_UNREADABLE_FIELDS",
          message:
            "Não foi possível identificar distribuidora, consumo (kWh) e valor total com segurança. Preencha manualmente na próxima etapa.",
          sanityWarnings: sanity.warnings,
          fileKey: s3Result.fileKey,
          fileArchived: s3Result.uploaded
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      ok: true,
      extracted: sanity.invoice,
      sanityWarnings: sanity.warnings,
      source: geminiModel,
      isFallback: false,
      fileKey: s3Result.fileKey,
      fileArchived: s3Result.uploaded,
      latencyMs: Date.now() - startedAt
    });
  } catch (error: unknown) {
    const message = error instanceof Error && error.message ? error.message : "Erro no processamento da fatura.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
