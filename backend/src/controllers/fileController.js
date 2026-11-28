const fs = require('fs');
const path = require('path');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { UPLOADS_ROOT, DOCUMENTS_DIR } = require('../middleware/upload');

const isValidUuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

exports.getDocumentFile = async (req, res, next) => {
  try {
    const { docId } = req.params;
    if (!isValidUuid(docId)) {
      return next(new AppError('Invalid document id', 400));
    }

    const doc = await prisma.document.findUnique({
      where: { id: docId },
      include: {
        profile: {
          select: { userId: true },
        },
      },
    });

    if (!doc) {
      return next(new AppError('Document not found', 404));
    }

    const isOwner = doc.profile?.userId === req.user.id;
    const isHr = req.user.role === 'HR';
    if (!isOwner && !isHr) {
      return next(
        new AppError('Forbidden. You do not have permission to access this document.', 403)
      );
    }

    if (!doc.storageKey) {
      return next(new AppError('Document file is not stored on the server', 404));
    }

    const resolvedPath = path.resolve(UPLOADS_ROOT, doc.storageKey);
    const docsPrefix = `${DOCUMENTS_DIR}${path.sep}`;
    if (!resolvedPath.startsWith(docsPrefix)) {
      return next(new AppError('Invalid document storage location', 400));
    }

    if (!fs.existsSync(resolvedPath)) {
      return next(new AppError('Document file missing on disk', 404));
    }

    const safeName = String(doc.fileName || 'document')
      .replace(/["\r\n]/g, '_')
      .trim();
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';

    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);

    const stream = fs.createReadStream(resolvedPath);
    stream.on('error', (err) => next(err));
    return stream.pipe(res);
  } catch (error) {
    return next(error);
  }
};
