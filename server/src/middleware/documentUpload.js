import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink } from 'node:fs/promises';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const middlewareDirectory = path.dirname(fileURLToPath(import.meta.url));
const uploadDirectory = path.resolve(middlewareDirectory, '..', '..', 'uploads', 'documents');

const storage = multer.diskStorage({
  destination(request, file, callback) {
    mkdir(uploadDirectory, { recursive: true })
      .then(() => callback(null, uploadDirectory), callback);
  },
  filename(request, file, callback) {
    callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 1,
    headerPairs: 100,
  },
  fileFilter(request, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMimeType = extension === '.pdf'
      ? 'application/pdf'
      : extension === '.txt'
        ? 'text/plain'
        : null;

    if (!expectedMimeType) {
      const error = new Error('Only PDF and TXT documents are supported.');
      error.status = 415;
      callback(error);
      return;
    }

    if (file.fieldname !== 'document') {
      const error = new Error('The document multipart field is required.');
      error.status = 400;
      callback(error);
      return;
    }

    if (file.mimetype !== expectedMimeType) {
      const error = new Error(`This file must use the ${expectedMimeType} MIME type.`);
      error.status = 415;
      callback(error);
      return;
    }

    callback(null, true);
  },
}).single('document');

function getUploadError(error) {
  if (error.status) return error;

  if (error instanceof multer.MulterError) {
    const uploadError = new Error(error.code === 'LIMIT_FILE_SIZE'
      ? 'The document exceeds the 10 MB upload limit.'
      : 'The upload must contain exactly one document in the document field.');
    uploadError.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return uploadError;
  }

  return error;
}

function validateFileContents(file, contents) {
  if (contents.length === 0) {
    const error = new Error('The uploaded document is empty.');
    error.status = 422;
    throw error;
  }

  if (file.extension === '.pdf' && contents.subarray(0, 5).toString('latin1') !== '%PDF-') {
    const error = new Error('The file signature is not a valid PDF document.');
    error.status = 422;
    throw error;
  }

  if (file.extension === '.txt') {
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(contents);
      if (text.includes('\0')) throw new TypeError('NUL characters are not valid document text.');
    } catch {
      const error = new Error('The TXT document is not valid UTF-8 text.');
      error.status = 422;
      throw error;
    }
  }
}

export function requireDocumentUpload(request, response, next) {
  upload(request, response, async (uploadError) => {
    if (uploadError) {
      if (request.file?.path) {
        try {
          await deleteTemporaryDocument(request.file.path);
        } catch (cleanupError) {
          console.error('Could not remove a rejected document upload:', cleanupError.message);
        }
      }
      next(getUploadError(uploadError));
      return;
    }

    if (!request.file) {
      const error = new Error('Choose a PDF or TXT document to upload.');
      error.status = 400;
      next(error);
      return;
    }

    const extension = path.extname(request.file.originalname).toLowerCase();
    const safeFilename = path.basename(request.file.originalname.replace(/\\/g, '/'))
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 255);

    try {
      const contents = await readFile(request.file.path);
      const file = {
        extension,
        originalFilename: safeFilename,
        mimeType: request.file.mimetype,
        size: request.file.size,
        storedPath: request.file.path,
        checksum: createHash('sha256').update(contents).digest('hex'),
      };
      validateFileContents(file, contents);
      request.documentUpload = file;
      next();
    } catch (error) {
      try {
        await deleteTemporaryDocument(request.file.path);
      } catch (cleanupError) {
        console.error('Could not remove a rejected document upload:', cleanupError.message);
      }
      next(error);
    }
  });
}

export async function deleteTemporaryDocument(filePath) {
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
