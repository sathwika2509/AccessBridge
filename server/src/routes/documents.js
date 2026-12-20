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
  let result;

  try {
    result = await processDocument(request.documentUpload);

    return response.status(201).json({
      status: 'ready',
      document: {
        filename: request.documentUpload.originalFilename,
        mimeType: request.documentUpload.mimeType,
        size: request.documentUpload.size,
        checksum: request.documentUpload.checksum,
        pageCount: result.pageCount,
        extractedText: result.text,
        paragraphs: result.paragraphs,
        parser: result.packageUsed ? 'pdf-package' : 'built-in-fallback',
      },
    });
  } catch (error) {
    if (error.status === 422) {
      return response.status(422).json({ error: error.message });
    }

    console.error('Document upload processing failed:', error.message);
    return response.status(500).json({
      error: 'The document could not be processed. Please try another PDF or TXT file.',
    });
  } finally {
    await deleteTemporaryDocument(request.documentUpload?.storedPath);
  }
});

export default router;
