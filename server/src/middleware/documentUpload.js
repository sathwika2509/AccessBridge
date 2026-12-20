import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function parseMultipartFile(request) {
  const contentType = request.headers['content-type'] || '';
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);

  if (!boundaryMatch) {
    const error = new Error('The upload must use multipart/form-data.');
    error.status = 400;
    throw error;
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  return { boundary };
}

export function requireDocumentUpload(request, response, next) {
  let size = 0;
  let sizeExceeded = false;
  const chunks = [];

  request.on('data', (chunk) => {
    size += chunk.length;
    if (size > MAX_FILE_SIZE) {
      sizeExceeded = true;
    } else {
      chunks.push(chunk);
    }
  });

  request.on('error', (error) => {
    if (response.headersSent) return;
    error.status = error.status || 400;
    next(error);
  });

  request.on('end', async () => {
    try {
      if (sizeExceeded) {
        const error = new Error('The document exceeds the 10 MB upload limit.');
        error.status = 413;
        throw error;
      }
      const { boundary } = parseMultipartFile(request);
      const body = Buffer.concat(chunks);
      const boundaryBuffer = Buffer.from(`--${boundary}`);
      const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'));

      if (headerEnd < 0) {
        const error = new Error('The uploaded file data is missing.');
        error.status = 400;
        throw error;
      }

      const headerText = body.subarray(0, headerEnd).toString('utf8');
      const fieldMatch = headerText.match(/name="([^"]+)"/i);
      const filenameMatch = headerText.match(/filename="([^"]*)"/i);
      const typeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);

      if (!filenameMatch || (fieldMatch && fieldMatch[1] !== 'document')) {
        const error = new Error('The document multipart field is required.');
        error.status = 400;
        throw error;
      }

      const originalFilename = filenameMatch[1];
      const mimeType = typeMatch ? typeMatch[1].trim().toLowerCase() : '';
      const extension = path.extname(originalFilename).toLowerCase();

      if (extension !== '.pdf' && extension !== '.txt') {
        const error = new Error('Only PDF and TXT documents are supported.');
        error.status = 415;
        throw error;
      }

      if (mimeType !== 'application/pdf' && mimeType !== 'text/plain') {
        const error = new Error('The uploaded MIME type is not supported.');
        error.status = 415;
        throw error;
      }

      if (extension === '.pdf' && mimeType !== 'application/pdf') {
        const error = new Error('PDF files must use the application/pdf MIME type.');
        error.status = 415;
        throw error;
      }

      if (extension === '.txt' && mimeType !== 'text/plain') {
        const error = new Error('TXT files must use the text/plain MIME type.');
        error.status = 415;
        throw error;
      }

      const dataStart = headerEnd + 4;
      const closingMarker = Buffer.concat([
        Buffer.from('\r\n'),
        boundaryBuffer,
      ]);
      const dataEnd = body.indexOf(closingMarker, dataStart);

      if (dataEnd < dataStart) {
        const error = new Error('The uploaded file is incomplete.');
        error.status = 400;
        throw error;
      }

      const fileBuffer = body.subarray(dataStart, dataEnd);
      if (fileBuffer.length === 0) {
        const error = new Error('The uploaded document is empty.');
        error.status = 422;
        throw error;
      }

      if (extension === '.pdf' && fileBuffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
        const error = new Error('The file signature is not a valid PDF document.');
        error.status = 422;
        throw error;
      }

      if (extension === '.txt') {
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(fileBuffer);
        } catch {
          const error = new Error('The TXT document is not valid UTF-8 text.');
          error.status = 422;
          throw error;
        }
      }

      const middlewareDirectory = path.dirname(fileURLToPath(import.meta.url));
      const uploadDirectory = path.resolve(middlewareDirectory, '..', '..', 'uploads', 'documents');
      await mkdir(uploadDirectory, { recursive: true });

      const uniqueName = `${randomUUID()}${extension}`;
      const storedPath = path.join(uploadDirectory, uniqueName);
      await writeFile(storedPath, fileBuffer);

      request.documentUpload = {
        originalFilename,
        mimeType,
        extension,
        size: fileBuffer.length,
        storedPath,
        checksum: createHash('sha256').update(fileBuffer).digest('hex'),
      };

      next();
    } catch (error) {
      error.status = error.status || 400;
      next(error);
    }
  });

  request.on('aborted', () => {
    if (!response.headersSent) {
      const error = new Error('The upload was interrupted.');
      error.status = 400;
      next(error);
    }
  });
}

export async function deleteTemporaryDocument(filePath) {
  if (!filePath) return;
  await unlink(filePath).catch(() => {});
}
