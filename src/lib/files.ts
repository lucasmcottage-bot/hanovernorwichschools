
export async function extractTextFromFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.json') || lower.endsWith('.xml') || file.type.startsWith('text/')) {
    return await file.text();
  }
  if (lower.endsWith('.pdf')) {
    return await extractPdf(file);
  }
  if (lower.endsWith('.docx')) {
    return await extractDocx(file);
  }
  throw new Error('Unsupported file type. Supported: txt, md, csv, json, xml, pdf, docx');
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    if(text.trim())pages.push(`[Page ${i}]\n${text}`);
  }
  if(!pages.length)throw new Error('This PDF has no selectable text. Upload screenshots of the pages instead.');
  return pages.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
}
