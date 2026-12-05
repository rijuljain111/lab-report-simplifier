export async function extractTextFromReportFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";

  if (ext === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) pages.push(`[Page ${i}] ${text}`);
    }

    return pages.join("\n\n");
  }

  if (ext === "txt" || ext === "csv" || file.type.startsWith("text/")) {
    return (await file.text()).trim();
  }

  throw new Error("Unsupported text file type. Upload a PDF, TXT, or photo.");
}
