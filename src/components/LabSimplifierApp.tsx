"use client";

import React, { useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  FileText,
  FileUp,
  Info,
  Languages,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { extractTextFromReportFile } from "@/lib/extractPdf";
import type {
  BiomarkerStatus,
  ReportLanguage,
  SimplifiedReport,
} from "@/types/lab";

const SAMPLE_REPORTS: Array<{ label: string; content: string }> = [
  {
    label: "CBC & Iron Panel",
    content: `COMPLETE BLOOD COUNT (CBC)
Hemoglobin (Hb): 9.8 g/dL (Ref: 12.0 - 15.5 g/dL) [LOW]
RBC Count: 4.1 million/uL (Ref: 3.8 - 4.8)
MCV: 72.4 fL (Ref: 80.0 - 96.0 fL) [LOW]
RDW-CV: 16.8 % (Ref: 11.5 - 14.5 %) [HIGH]
Total WBC Count: 6,900 /uL (Ref: 4,000 - 11,000)
Platelet Count: 285,000 /uL (Ref: 150,000 - 450,000)
Serum Ferritin: 8.5 ng/mL (Ref: 15 - 150 ng/mL) [LOW]`,
  },
  {
    label: "Diabetes & Lipid Profile",
    content: `DIABETES & LIPID PROFILE
Fasting Blood Glucose: 138 mg/dL (Ref: 70 - 99 mg/dL) [HIGH]
HbA1c: 7.4 % (Ref: < 5.7 % Normal, >= 6.5 % Diabetes) [HIGH]
Total Cholesterol: 234 mg/dL (Ref: < 200 mg/dL) [HIGH]
LDL Cholesterol: 158 mg/dL (Ref: < 100 mg/dL) [HIGH]
HDL Cholesterol: 39 mg/dL (Ref: > 40 mg/dL) [LOW]
Triglycerides: 210 mg/dL (Ref: < 150 mg/dL) [HIGH]`,
  },
  {
    label: "Thyroid, Liver & Vitamin D",
    content: `METABOLIC & THYROID PANEL
TSH (Thyroid Stimulating Hormone): 6.8 mIU/L (Ref: 0.4 - 4.2 mIU/L) [HIGH]
Free T4: 1.05 ng/dL (Ref: 0.8 - 1.8 ng/dL)
ALT (SGPT): 62 U/L (Ref: 7 - 45 U/L) [HIGH]
AST (SGOT): 41 U/L (Ref: 8 - 40 U/L) [BORDERLINE]
25-OH Vitamin D: 14 ng/mL (Ref: 30 - 100 ng/mL) [LOW]`,
  },
];

const LANGUAGES: Array<{ id: ReportLanguage; label: string }> = [
  { id: "english", label: "English" },
  { id: "hindi", label: "हिंदी" },
  { id: "gujarati", label: "ગુજરાતી" },
  { id: "hinglish", label: "Hinglish" },
];

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

function getMarkerBadge(status: BiomarkerStatus): string {
  switch (status) {
    case "Normal":
      return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40";
    case "Borderline":
      return "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40";
    case "High":
    case "Low":
      return "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/40";
  }
}

export default function LabSimplifierApp() {
  const [language, setLanguage] = useState<ReportLanguage>("english");
  const [reportText, setReportText] = useState<string>(
    SAMPLE_REPORTS[0].content
  );
  const [report, setReport] = useState<SimplifiedReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [fileStatus, setFileStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<ChatMsg[]>([]);
  const [asking, setAsking] = useState<boolean>(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  async function handlePhotoUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setFileStatus(null);
    setLoading(true);
    setChatHistory([]);

    try {
      const formData = new FormData();
      formData.append("image", file);
      formData.append("language", language);

      const res = await fetch("/api/simplify", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        report?: SimplifiedReport;
        error?: string;
      };

      if (!res.ok || !data.report) {
        throw new Error(data.error || "Could not read lab report photo.");
      }

      setReport(data.report);
      if (data.report.extractedReportText) {
        setReportText(data.report.extractedReportText);
      }
      setFileStatus(`Scanned photo: ${file.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo scan failed.");
    } finally {
      setLoading(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  async function handleDocUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setFileStatus(null);
    setLoading(true);

    try {
      const text = await extractTextFromReportFile(file);
      if (!text) {
        throw new Error(
          "No text found in this PDF. If it is a scanned PDF, take a screenshot/photo and use 'Scan Photo' instead."
        );
      }
      const trimmed = text.slice(0, 16_000);
      setReportText(trimmed);
      setFileStatus(`Loaded file: ${file.name}`);
      await simplifyReportText(trimmed, language);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read file.");
      setLoading(false);
    } finally {
      if (docInputRef.current) docInputRef.current.value = "";
    }
  }

  async function simplifyReportText(
    textToUse = reportText,
    langToUse = language
  ) {
    if (!textToUse.trim()) return;
    setError(null);
    setLoading(true);
    setChatHistory([]);

    try {
      const res = await fetch("/api/simplify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "simplify",
          reportText: textToUse,
          language: langToUse,
        }),
      });

      const data = (await res.json()) as {
        report?: SimplifiedReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        throw new Error(data.error || "Failed to simplify report.");
      }
      setReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowup() {
    const q = question.trim();
    if (!q || !reportText.trim() || asking) return;

    setError(null);
    setAsking(true);
    const updated: ChatMsg[] = [...chatHistory, { role: "user", content: q }];
    setChatHistory(updated);
    setQuestion("");

    try {
      const res = await fetch("/api/simplify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "followup",
          reportText,
          language,
          question: q,
          history: chatHistory,
        }),
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Failed to answer question.");
      }

      setChatHistory([
        ...updated,
        { role: "assistant", content: data.answer },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-4 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/40">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              LabBhasha
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-slate-400 sm:text-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Vernacular Lab Report OCR &amp; Simplifier
            </p>
          </div>
        </div>

        {/* Language Toggle */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
          <Languages className="mx-2 h-4 w-4 text-cyan-400" />
          {LANGUAGES.map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => {
                setLanguage(lang.id);
                if (report && reportText.trim()) {
                  void simplifyReportText(reportText, lang.id);
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                language === lang.id
                  ? "bg-cyan-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </header>

      {/* Medical Disclaimer */}
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <span>
          <strong>Medical Disclaimer:</strong> Educational report-reading aid
          only. Lab values must always be interpreted by a qualified doctor
          alongside your symptoms and medical history.
        </span>
      </div>

      {error && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold text-rose-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Upload Photo / PDF or Paste Report */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <FileText className="h-4 w-4 text-cyan-400" />
              Lab Report Input
            </h2>
            <span className="text-xs text-slate-500">
              {reportText.length.toLocaleString()} / 16,000
            </span>
          </div>

          {/* Photo OCR + PDF Upload */}
          <div className="grid grid-cols-2 gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              className="hidden"
            />
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.txt,.csv"
              onChange={(e) => void handleDocUpload(e.target.files?.[0])}
              className="hidden"
            />

            <button
              type="button"
              disabled={loading}
              onClick={() => photoInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              Scan Photo (OCR)
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => docInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-white disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" />
              Upload PDF / TXT
            </button>
          </div>

          {fileStatus && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
              {fileStatus}
            </div>
          )}

          {/* Sample Reports */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Sample Lab Reports
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_REPORTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setReportText(sample.content);
                    setReport(null);
                    setFileStatus(null);
                    setChatHistory([]);
                  }}
                  className="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs text-slate-300 transition hover:border-cyan-500/60 hover:text-white"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            maxLength={16000}
            placeholder="Paste blood test values here (e.g., Hemoglobin: 9.8 g/dL, HbA1c: 7.4%) or upload a photo/PDF above..."
            className="min-h-[240px] flex-1 resize-none rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs leading-relaxed text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setReportText("");
                setReport(null);
                setFileStatus(null);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>

            <button
              type="button"
              disabled={loading || !reportText.trim()}
              onClick={() => void simplifyReportText()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {loading ? "Translating Report..." : "Simplify in Selected Language"}
            </button>
          </div>
        </section>

        {/* Right Column: Simplified Vernacular Results */}
        <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-7">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Activity className="h-4 w-4 text-cyan-400" />
            Plain-Language Breakdown
          </h2>

          {!report ? (
            <div className="flex flex-1 min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center text-sm text-slate-500">
              <Languages className="mb-3 h-9 w-9 text-slate-600" />
              <p className="font-medium text-slate-300">
                Choose English, हिंदी, ગુજરાતી, or Hinglish above
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Scan a lab report photo, upload a PDF, or click{" "}
                <span className="text-cyan-400">
                  Simplify in Selected Language
                </span>{" "}
                to see each marker explained simply.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1 max-h-[650px]">
              {/* Overall Summary Banner */}
              <div
                className={`rounded-xl border p-4 ${
                  report.overallStatus === "Needs Doctor Review"
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-100"
                    : report.overallStatus === "Mildly Out of Range"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                }`}
              >
                <div className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  {report.overallStatus === "Mostly Normal" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-300" />
                  )}
                  {report.overallStatus}
                </div>
                <p className="text-sm leading-relaxed">{report.summary}</p>
              </div>

              {/* Biomarkers */}
              {report.markers.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Test Markers ({report.markers.length})
                  </h3>
                  {report.markers.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {m.testName}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-cyan-300">
                            {m.observedValue}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getMarkerBadge(
                              m.status
                            )}`}
                          >
                            {m.status}
                          </span>
                        </div>
                      </div>
                      <div className="mb-1.5 text-[11px] text-slate-500">
                        Normal Range: {m.normalRange}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                        {m.plainExplanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Doctor Questions + Next Steps */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {report.questionsForDoctor.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                      <ClipboardList className="h-3.5 w-3.5" />
                      Next-Step Questions for Your Doctor
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                      {report.questionsForDoctor.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.practicalNextSteps.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Helpful Next Steps
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                      {report.practicalNextSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Follow-up Q&A */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <MessageCircle className="h-3.5 w-3.5 text-cyan-400" />
                  Ask a Question About This Report
                </h4>

                {chatHistory.length > 0 && (
                  <div className="mb-3 space-y-2 max-h-[200px] overflow-y-auto">
                    {chatHistory.map((m, i) => (
                      <div
                        key={i}
                        className={`rounded-lg p-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          m.role === "user"
                            ? "ml-6 border border-cyan-500/30 bg-cyan-500/15 text-cyan-100"
                            : "mr-4 border border-slate-800 bg-slate-900 text-slate-200"
                        }`}
                      >
                        {m.content}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleFollowup();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    maxLength={800}
                    placeholder="Ask anything about these results..."
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {asking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Ask
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
