# LabBhasha — Vernacular Medical Report Simplifier

[![Live App](https://img.shields.io/badge/Live%20Demo-lab--report--simplifier.vercel.app-0ea5e9?style=for-the-badge&logo=vercel&logoColor=white)](https://lab-report-simplifier.vercel.app)

> **Live App:** [https://lab-report-simplifier.vercel.app](https://lab-report-simplifier.vercel.app)
>
> **Medical disclaimer:** Educational report-reading aid only—not a substitute for a qualified doctor's diagnosis or clinical interpretation.

**LabBhasha** translates dense pathology and blood-test reports—uploaded as **camera photos/screenshots, PDFs, TXT/CSV files, or pasted text**—into clear, structured explanations in **English**, **Hindi (हिंदी)**, **Gujarati (ગુજરાતી)**, or **Hinglish**, highlighting out-of-range biomarkers and generating questions to ask a doctor plus contextual follow-up Q&A.

---

## How It Works & Architecture

### 1. Dual-Path Document Ingestion
- **Client-Side Digital PDF & Text Extraction (`src/lib/extractPdf.ts`):**
  - Dynamically imports `pdfjs-dist` (`^6.5.438`, worker loaded from `unpkg.com`) to parse PDF text **entirely inside the browser**, tagging pages as `[Page 1] ...`, `[Page 2] ...`.
  - Reads `.txt`, `.csv`, and `text/*` via `file.text()`.
  - Caps extracted text at `16,000` characters. Scanned/image-only PDFs return empty text and prompt users to use **Scan Photo (OCR)** instead.
- **Vision OCR + Single-Pass Simplification (`multipart/form-data` → `/api/simplify`):**
  - Accepts `image/jpeg`, `image/png`, `image/webp`, and `image/heic` photos up to **`4 MB`**.
  - Converts bytes server-side into base64 `inlineData` for **Gemini Vision** (`temperature: 0.2`, JSON mode), extracting lab text and generating the vernacular explanation in one round trip.

### 2. Structured Clinical Simplification Pipeline (`POST /api/simplify`)
Both JSON and image flows share a single rate-limited server route (`server-only` Gemini client, `maxOutputTokens: 2500`, default `gemini-3.5-flash-lite`):

| Mode | Input Caps | Structured Output |
| --- | --- | --- |
| `simplify` (or image OCR) | `reportText ≤ 16,000` chars or image `≤ 4 MB` | `overallStatus` (`Needs Doctor Review` \| `Mildly Out of Range` \| `Mostly Normal`), `summary`, `extractedReportText`, up to **16** `markers` (`testName`, `observedValue`, `normalRange`, `status`: `Normal` \| `Borderline` \| `High` \| `Low`, `plainExplanation`), `questionsForDoctor` (4), `practicalNextSteps` (3) |
| `followup` | `question ≤ 800` chars, last **6** chat turns | Plain-text contextual explanation grounded in the active report |

### 3. Vernacular Re-Explanation & Presets
- Switching between **English**, **Hindi**, **Gujarati**, and **Hinglish** while a report is loaded automatically re-runs simplification in the selected language.
- Includes 3 built-in sample panels for instant testing: **CBC & Iron Panel**, **Diabetes & Lipid Profile**, and **Thyroid, Liver & Vitamin D**.

---

## Tech Stack & Security

- **Framework:** Next.js `15` (App Router), React `19`, TypeScript `5.8`, Tailwind CSS, Lucide React
- **Parsing:** `pdfjs-dist` (`^6.5.438`, browser-side PDF extraction)
- **AI Security:** `import "server-only"` keeps `GEMINI_API_KEY` strictly on the server; `4 MB` upload guard; in-memory IP rate limit of **`20` requests / `60 s`** (`HTTP 429`).
- **Zero Persistence:** No database—uploaded images and report text are processed transiently and never stored on the server.

---

## Caveats

- Biomarker interpretation is **LLM-based** rather than backed by an external LOINC/FHIR or certified laboratory reference-range database; always verify units and reference intervals printed on your original report.
- `pdfjs-dist` loads its worker from `unpkg.com`, requiring internet access for PDF parsing.

---

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Required | Server-side Gemini Vision & language simplification key |
| `GEMINI_MODEL` | Optional | Overrides default model (`gemini-3.5-flash-lite`) |

---

## Run Locally

```bash
copy .env.example .env.local
# Add GEMINI_API_KEY
npm install
npm run dev
```

Build & lint: `npm run build && npm run start && npm run lint`.

---

## Author

Built by **Rijul Jain** · Computer Science & Bioscience, Uka Tarsadia University, Bardoli  
Portfolio: [https://rijul-jain.vercel.app](https://rijul-jain.vercel.app)
