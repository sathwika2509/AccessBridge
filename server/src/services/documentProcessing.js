import { readFile } from 'node:fs/promises';

function cleanText(text) {
  return String(text || '')
    .replace(/\0/g, '')
    .replace(/[\t ]+/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n /g, '\n')
    .trim();
}

function splitParagraphs(text) {
  return cleanText(text)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\n/g, ' ').trim())
    .filter(Boolean);
}

function documentError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function extractPdfText(filePath) {
  const {
    PDFParse,
    FormatError,
    InvalidPDFException,
    PasswordException,
  } = await import('pdf-parse');
  const parser = new PDFParse({ data: await readFile(filePath) });

  try {
    const result = await parser.getText();
    return {
      text: cleanText(result.text),
      pageCount: Number(result.total) || undefined,
    };
  } catch (error) {
    if (
      error instanceof FormatError
      || error instanceof InvalidPDFException
      || error instanceof PasswordException
    ) {
      throw documentError('The PDF could not be read. It may be damaged, encrypted, or unsupported.', 422);
    }
    throw error;
  } finally {
    await parser.destroy();
  }
}

export async function processDocument(upload) {
  if (upload.extension === '.txt') {
    const bytes = await readFile(upload.storedPath);

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw documentError('The TXT document is not valid UTF-8 text.', 422);
    }

    text = cleanText(text);
    if (!text) {
      throw documentError('The TXT document contains no usable text.', 422);
    }

    return {
      text,
      paragraphs: splitParagraphs(text),
      pageCount: undefined,
      packageUsed: false,
    };
  }

  if (upload.extension === '.pdf') {
    const result = await extractPdfText(upload.storedPath);
    if (!result.text) {
      throw documentError('No extractable text was found in this PDF. Scanned or image-only PDFs are not supported.', 422);
    }

    return {
      ...result,
      paragraphs: splitParagraphs(result.text),
      packageUsed: true,
    };
  }

  throw documentError('Unsupported document type.', 415);
}
