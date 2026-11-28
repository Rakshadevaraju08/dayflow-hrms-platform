const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');

const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
const AVATARS_DIR = path.join(UPLOADS_ROOT, 'avatars');
const DOCUMENTS_DIR = path.join(UPLOADS_ROOT, 'documents');

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const AVATAR_MIMES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const DOCUMENT_MIMES = new Map([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.docx',
  ],
]);

const ensureUploadDirs = () => {
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
  fs.mkdirSync(DOCUMENTS_DIR, { recursive: true });
};

ensureUploadDirs();

const createDiskUploader = ({ dir, allowedMimes, fieldName, allowedLabel }) => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      ensureUploadDirs();
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = allowedMimes.get(file.mimetype);
      if (!ext) {
        return cb(
          new AppError(`Unsupported file type. Allowed: ${allowedLabel}`, 400)
        );
      }
      const randomName = `${crypto.randomBytes(16).toString('hex')}${ext}`;
      return cb(null, randomName);
    },
  });

  const uploader = multer({
    storage,
    limits: {
      fileSize: MAX_FILE_SIZE_BYTES,
      files: 1,
    },
    fileFilter: (req, file, cb) => {
      if (!allowedMimes.has(file.mimetype)) {
        return cb(
          new AppError(`Invalid file format. Allowed: ${allowedLabel}`, 400)
        );
      }
      return cb(null, true);
    },
  }).single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();
      if (err instanceof AppError) return next(err);
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('File size must not exceed 5 MB', 400));
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(
            new AppError(`Expected file upload in field "${fieldName}"`, 400)
          );
        }
        return next(new AppError(err.message || 'File upload failed', 400));
      }
      return next(new AppError(err.message || 'File upload failed', 400));
    });
  };
};

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.error('[upload] Failed to remove file:', err.message);
  }
};

module.exports = {
  UPLOADS_ROOT,
  AVATARS_DIR,
  DOCUMENTS_DIR,
  MAX_FILE_SIZE_BYTES,
  ensureUploadDirs,
  safeUnlink,
  uploadAvatar: createDiskUploader({
    dir: AVATARS_DIR,
    allowedMimes: AVATAR_MIMES,
    fieldName: 'avatar',
    allowedLabel: 'JPEG, PNG, or WEBP images',
  }),
  uploadDocument: createDiskUploader({
    dir: DOCUMENTS_DIR,
    allowedMimes: DOCUMENT_MIMES,
    fieldName: 'file',
    allowedLabel: 'PDF, JPEG, PNG, or DOCX files',
  }),
};
