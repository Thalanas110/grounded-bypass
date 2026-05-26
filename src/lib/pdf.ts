import { jsPDF } from "jspdf";

export interface ChatMessageForPdf {
  sender: string;
  content: string;
  created_at: string;
}

/** Generates a clean PDF transcript of chat messages and triggers download. */
export function exportChatToPdf(messages: ChatMessageForPdf[]) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Study Hub — Chat Transcript", margin, y);
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text(`Exported ${new Date().toLocaleString()} · ${messages.length} messages`, margin, y);
  y += 24;
  doc.setDrawColor(220);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;
  doc.setTextColor(20);

  for (const m of messages) {
    const ts = new Date(m.created_at).toLocaleString();
    const header = `${m.sender}  ·  ${ts}`;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    if (y > pageHeight - margin) { doc.addPage(); y = margin; }
    doc.text(header, margin, y);
    y += 14;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    const lines = doc.splitTextToSize(m.content, contentWidth);
    for (const line of lines) {
      if (y > pageHeight - margin) { doc.addPage(); y = margin; }
      doc.text(line, margin, y);
      y += 14;
    }
    y += 10;
  }

  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const filename = `studyhub-chat-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.pdf`;
  doc.save(filename);
}