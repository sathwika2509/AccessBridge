import { Router } from 'express';
import { deleteTemporaryDocument, requireDocumentUpload } from '../middleware/documentUpload.js';
import { processDocument } from '../services/documentProcessing.js';

const router = Router();

function requireAuthentication(request, response, next) {
  const userId = request.session?.userId;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return response.status(401).json({ error: 'Authentication required.' });
  }
  return next();
}

router.post('/upload', requireAuthentication, requireDocumentUpload, async (request, response) => {
  let status = 201;
  let payload;
  try {
    const result = await processDocument(request.documentUpload);
    payload = {
      status: 'ready',
      document: {
        filename: request.documentUpload.originalFilename,
        mimeType: request.documentUpload.mimeType,
        size: request.documentUpload.size,
        checksum: request.documentUpload.checksum,
        pageCount: result.pageCount,
        extractedText: result.text,
        paragraphs: result.paragraphs,
        parser: result.packageUsed ? 'pdf-package' : 'text',
      },
    };
  } catch (error) {
    if (error.status === 422) {
      status = 422;
      payload = { error: error.message };
    } else {
      console.error('Document upload processing failed:', error.message);
      status = 500;
      payload = { error: 'The document could not be processed. Please try another PDF or TXT file.' };
    }
  }

  try {
    await deleteTemporaryDocument(request.documentUpload?.storedPath);
  } catch (error) {
    console.error('Could not remove a processed document upload:', error.message);
  }

  return response.status(status).json(payload);
}, (error, request, response, next) => {
  if (response.headersSent) return next(error);

  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;
  if (status === 500) console.error('Document upload failed:', error.message);
  return response.status(status).json({
    error: status === 500 ? 'The document upload could not be processed.' : error.message,
  });
});

export default router;
