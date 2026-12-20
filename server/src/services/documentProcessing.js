import { readFile } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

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

function decodePdfLiteral(value) {
  let output = '';

  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== '\\') {
      output += value[index];
      continue;
    }

    index += 1;
    const escaped = value[index];
    if (!escaped) break;

    if (escaped === 'n') output += '\n';
    else if (escaped === 'r') output += '\r';
    else if (escaped === 't') output += '\t';
    else if (escaped === '\\' || escaped === '(' || escaped === ')') output += escaped;
    else if (/^[0-7]$/.test(escaped)) {
      const octal = value.slice(index, index + 3);
      if (/^[0-7]{3}$/.test(octal)) {
        output += String.fromCharCode(Number.parseInt(octal, 8));
        index += 2;
      } else {
        output += escaped;
      }
    } else {
      output += escaped;
    }
  }

  return output;
}

function extractLiteralStrings(pdfText) {
  const strings = [];
  const pattern = /\((?:\\.|[^\\()])*\)\s*Tj/g;

  for (const match of pdfText.matchAll(pattern)) {
    const literal = match[0].slice(1, match[0].lastIndexOf(')'));
    const decoded = decodePdfLiteral(literal);
    if (decoded.trim()) strings.push(decoded.trim());
  }

  return strings;
}

function extractHexStrings(pdfText) {
  const strings = [];
  const pattern = /<([0-9A-Fa-f\s]+)>\s*Tj/g;

  for (const match of pdfText.matchAll(pattern)) {
    const hex = match[1].replace(/\s/g, '');
    if (hex.length % 2 !== 0) continue;

    const buffer = Buffer.from(hex, 'hex');
    const decoded = buffer.toString('latin1').trim();
    if (decoded) strings.push(decoded);
  }

  return strings;
}

function extractUncompressedPdfText(buffer) {
  const source = buffer.toString('latin1');
  if (/\/Encrypt\b/.test(source)) {
    const error = new Error('Encrypted PDFs are not supported in this Phase 1 implementation.');
    error.status = 422;
    throw error;
  }

  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const collected = [];

  for (const match of source.matchAll(streamPattern)) {
    const streamHeader = source.slice(Math.max(0, match.index - 300), match.index);
    const streamStart = match[1];

    if (/\/Filter\s*\/FlateDecode/.test(streamHeader)) {
      try {
        const streamBuffer = Buffer.from(streamStart, 'latin1');
        const inflated = zlib.inflateSync(streamBuffer);
        collected.push(inflated.toString('latin1'));
      } catch {
        // Continue with other streams; one compressed stream does not invalidate the document.
      }
    } else {
      collected.push(streamStart);
    }
  }

  const textSources = collected.length > 0 ? collected.join('\n') : source;
  const strings = [...extractLiteralStrings(textSources), ...extractHexStrings(textSources)];
  return cleanText(strings.join(' '));
}

async function tryPdfParsePackage(filePath) {
  try {
    const pdfParseModule = await import('pdf-parse');

    if (typeof pdfParseModule.PDFParse === 'function') {
      const parser = new pdfParseModule.PDFParse({ url: filePath });
      const result = await parser.getText();
      return {
        text: cleanText(result.text),
        pageCount: Array.isArray(result.pages) ? result.pages.length : Number(result.total) || undefined,
        packageUsed: true,
      };
    }

    if (typeof pdfParseModule.default === 'function') {
      const result = await pdfParseModule.default(await readFile(filePath));
      return {
        text: cleanText(result.text),
        pageCount: result.numpages,
        packageUsed: true,
      };
    }

    return null;
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND') return null;
    throw error;
  }
}

export async function processDocument(upload) {
  if (upload.extension === '.txt') {
    const bytes = await readFile(upload.storedPath);

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      const error = new Error('The TXT document is not valid UTF-8 text.');
      error.status = 422;
      throw error;
    }

    text = cleanText(text);
    if (!text) {
      const error = new Error('The TXT document contains no usable text.');
      error.status = 422;
      throw error;
    }

    return {
      text,
      paragraphs: splitParagraphs(text),
      pageCount: undefined,
      packageUsed: false,
    };
  }

  if (upload.extension === '.pdf') {
    const packageResult = await tryPdfParsePackage(upload.storedPath);
    if (packageResult) {
      if (!packageResult.text) {
        const error = new Error('No extractable text was found in this PDF. It may be scanned or image-only.');
        error.status = 422;
        throw error;
      }

      return {
        text: packageResult.text,
        paragraphs: splitParagraphs(packageResult.text),
        pageCount: packageResult.pageCount,
        packageUsed: packageResult.packageUsed,
      };
    }

    const buffer = await readFile(upload.storedPath);
    const text = extractUncompressedPdfText(buffer);

    if (!text) {
      const error = new Error('No extractable text was found in this PDF. This Phase 1 parser does not support OCR for scanned documents.');
      error.status = 422;
      throw error;
    }

    const source = buffer.toString('latin1');
    const pageCount = (source.match(/\/Type\s*\/Page\b/g) || []).length || undefined;

    return {
      text,
      paragraphs: splitParagraphs(text),
      pageCount,
      packageUsed: false,
    };
  }

  const error = new Error('Unsupported document type.');
  error.status = 415;
  throw error;
}
