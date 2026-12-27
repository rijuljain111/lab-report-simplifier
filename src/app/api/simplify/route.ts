import { NextRequest, NextResponse } from "next/server";
import { callGemini, MissingApiKeyError, parseJsonClean } from "@/server/gemini";
import { checkRateLimit } from "@/server/rateLimit";
import type { ReportLanguage, SimplifiedReport } from "@/types/lab";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_TEXT_LEN = 16_000;
const MAX_QUESTION_LEN = 800;

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);

const LANGUAGE_GUIDES: Record<ReportLanguage, string> = {
  english:
    "Write all explanations, summaries, doctor questions, and next steps in clear, everyday plain English.",
  hindi:
    "Write all explanations, summaries, doctor questions, and next steps in simple, reassuring everyday Hindi (Devanagari script). Keep test abbreviations like HbA1c or TSH recognizable in brackets.",
  gujarati:
    "Write all explanations, summaries, doctor questions, and next steps in simple, reassuring everyday Gujarati (ગુજરાતી script). Keep test abbreviations like HbA1c or TSH recognizable in brackets.",
  hinglish:
    "Write all explanations, summaries, doctor questions, and next steps in simple natural Hinglish (Hindi written in English letters) easy for everyday families.",
};

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

function buildSimplifySystemPrompt(language: ReportLanguage): string {
  const langGuide = LANGUAGE_GUIDES[language] ?? LANGUAGE_GUIDES.english;
  return `You are a compassionate, accurate clinical lab-report translator helping patients understand blood and pathology reports before visiting their doctor.
${langGuide}
Never diagnose diseases definitively or tell a patient to start/stop medication on their own.
Return ONLY valid JSON with exact keys:
- "overallStatus": exactly one of "Needs Doctor Review", "Mildly Out of Range", or "Mostly Normal".
- "summary": 2-3 simple sentences summarizing what looks normal and what deserves a doctor's attention.
- "extractedReportText": clean plain-text summary of the test values read from the report (helpful when input was an image).
- "markers": array of each lab marker found (up to 16), each with:
  - "testName": e.g. "Hemoglobin (Hb)"
  - "observedValue": e.g. "9.8 g/dL"
  - "normalRange": reference range from the report or standard adult range if omitted
  - "status": exactly one of "Normal", "Borderline", "High", or "Low"
  - "plainExplanation": 1-2 simple sentences explaining what this test checks and what the value means
- "questionsForDoctor": array of 4 specific, practical questions the patient should ask their doctor.
- "practicalNextSteps": array of 3 gentle, non-prescriptive next steps (e.g., bring previous reports, stay hydrated, avoid self-medicating).`;
}

export async function POST(req: NextRequest) {
  const limit = checkRateLimit(getClientIp(req));
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit reached. Wait ${limit.retryAfterSeconds}s before trying again.`,
      },
      { status: 429 }
    );
  }

  const contentType = req.headers.get("content-type") || "";
  const userApiKey = req.headers.get("x-gemini-api-key") || "";
  const userModel = req.headers.get("x-gemini-model") || undefined;

  try {
    // Path 1: Multipart image upload (OCR + Vernacular Simplification via Gemini Vision)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("image");
      const language =
        (formData.get("language") as ReportLanguage) || "english";

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Please select a lab report photo." },
          { status: 400 }
        );
      }
      if (!ALLOWED_IMAGE_MIME.has(file.type)) {
        return NextResponse.json(
          { error: "Unsupported image type. Upload JPG, PNG, or WEBP." },
          { status: 400 }
        );
      }
      if (file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Image is too large. Maximum size is 4 MB." },
          { status: 400 }
        );
      }

      const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
      const raw = await callGemini({
        apiKey: userApiKey,
        model: userModel,
        systemInstruction: buildSimplifySystemPrompt(language),
        parts: [
          { inlineData: { mimeType: file.type, data: base64 } },
          {
            text: "Read all test names, observed values, and reference ranges from this lab report image and translate them clearly.",
          },
        ],
        jsonOutput: true,
        temperature: 0.2,
      });

      const report = parseJsonClean<SimplifiedReport>(raw);
      return NextResponse.json({ report });
    }

    // Path 2: JSON request (text simplification OR follow-up Q&A)
    const body = (await req.json()) as {
      action?: "simplify" | "followup";
      reportText?: string;
      language?: ReportLanguage;
      question?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
    };

    const language: ReportLanguage = body.language ?? "english";
    const reportText = (body.reportText ?? "").trim();

    if (!reportText) {
      return NextResponse.json(
        { error: "Upload a lab report photo/PDF or paste test results first." },
        { status: 400 }
      );
    }
    if (reportText.length > MAX_TEXT_LEN) {
      return NextResponse.json(
        {
          error: `Report text is too long (max ${MAX_TEXT_LEN.toLocaleString()} characters).`,
        },
        { status: 400 }
      );
    }

    if (body.action === "followup") {
      const question = (body.question ?? "").trim();
      if (!question) {
        return NextResponse.json(
          { error: "Please enter a question." },
          { status: 400 }
        );
      }
      if (question.length > MAX_QUESTION_LEN) {
        return NextResponse.json(
          { error: `Question must be under ${MAX_QUESTION_LEN} characters.` },
          { status: 400 }
        );
      }

      const langGuide = LANGUAGE_GUIDES[language] ?? LANGUAGE_GUIDES.english;
      const historyStr = (body.history ?? [])
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Patient" : "Assistant"}: ${m.content}`)
        .join("\n");

      const answer = await callGemini({
        apiKey: userApiKey,
        model: userModel,
        systemInstruction: `You are a reassuring lab-report explainer. ${langGuide}
Answer strictly in simple words based on the patient's report below, and remind them to confirm treatment decisions with their doctor.`,
        parts: [
          {
            text: [
              `Lab Report Context:\n"""\n${reportText}\n"""`,
              historyStr ? `Recent Conversation:\n${historyStr}` : "",
              `Patient Question: ${question}`,
            ]
              .filter(Boolean)
              .join("\n\n"),
          },
        ],
        jsonOutput: false,
        temperature: 0.3,
      });

      return NextResponse.json({ answer });
    }

    const raw = await callGemini({
      apiKey: userApiKey,
      model: userModel,
      systemInstruction: buildSimplifySystemPrompt(language),
      parts: [
        {
          text: `Translate and simplify this lab report:\n\n${reportText}`,
        },
      ],
      jsonOutput: true,
      temperature: 0.2,
    });

    const report = parseJsonClean<SimplifiedReport>(raw);
    return NextResponse.json({ report });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected server error.";
    const status = err instanceof MissingApiKeyError ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
