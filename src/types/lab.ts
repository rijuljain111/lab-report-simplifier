export type ReportLanguage = "english" | "hindi" | "gujarati" | "hinglish";

export type BiomarkerStatus = "Normal" | "Borderline" | "High" | "Low";

export interface BiomarkerItem {
  testName: string;
  observedValue: string;
  normalRange: string;
  status: BiomarkerStatus;
  plainExplanation: string;
}

export interface SimplifiedReport {
  overallStatus: "Needs Doctor Review" | "Mildly Out of Range" | "Mostly Normal";
  summary: string;
  extractedReportText?: string;
  markers: BiomarkerItem[];
  questionsForDoctor: string[];
  practicalNextSteps: string[];
}
