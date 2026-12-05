# LabBhasha — Vernacular Medical Report Simplifier

A full-stack **HealthTech** web app built with **Next.js (App Router) + TypeScript + Tailwind CSS** and **Google Gemini** (`gemini-3.5-flash-lite`) that translates complex lab & blood test reports into **English, Hindi (हिंदी), Gujarati (ગુજરાતી), or Hinglish**.

## Features
- **Photo OCR + Simplification (Gemini Vision):** Upload a photo/screenshot of a blood test report (JPG, PNG, WEBP up to 4 MB).
- **PDF & Text Report Upload:** Upload a pathology PDF (`pdfjs-dist`) or paste raw test values.
- **Visual Biomarker Breakdown:** Highlights `Normal`, `Borderline`, `High`, and `Low` values alongside normal reference ranges and everyday-language explanations.
- **Doctor Visit Prep:** Generates 4 tailored questions to ask your doctor plus practical next steps and follow-up Q&A.

## Security & Architecture
- **Server-only backend (`src/server/`):** Marked with `import "server-only";` so `GEMINI_API_KEY` stays strictly on the server and cannot leak into client bundles.
- **Backend API route (`src/app/api/simplify/route.ts`):** Handles image OCR, report translation, and follow-up Q&A with IP rate limiting (`src/server/rateLimit.ts`).
- **Git safety:** `.gitignore` excludes `.env*` except `.env.example`.

## Run Locally
```powershell
copy .env.example .env.local
# Add your GEMINI_API_KEY inside .env.local

npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel
1. Push `lab-report-simplifier` to GitHub.
2. Import the repository at [vercel.com](https://vercel.com).
3. Add `GEMINI_API_KEY` in Vercel **Environment Variables** and deploy.
