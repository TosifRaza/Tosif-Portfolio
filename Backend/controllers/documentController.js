import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import multer from 'multer';
import mongoose from 'mongoose';
import DocumentFile, { DOCUMENT_CATEGORIES } from '../models/DocumentFile.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  DOCUMENT_ENCRYPTION_ALGO,
  createDocumentEncryptStream,
  createDocumentDecryptStream,
} from '../utils/documentCrypto.js';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB per document
const PREVIEWABLE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

function getBucket() {
  if (!mongoose.connection.db) {
    const err = new Error('Database not connected');
    err.status = 503;
    throw err;
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'documents' });
}

function serializeDocument(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const encrypted = obj.encryption?.algorithm === DOCUMENT_ENCRYPTION_ALGO;
  delete obj.encryption;
  return { ...obj, encrypted };
}

function parseTags(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((t) => String(t).trim()).filter(Boolean))].slice(0, 20);
  }
  if (typeof raw === 'string') {
    return [...new Set(raw.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 20);
  }
  return [];
}

function normalizeCategory(value) {
  const trimmed = String(value || '').trim();
  return DOCUMENT_CATEGORIES.includes(trimmed) ? trimmed : 'Personal';
}

function safeDownloadFilename(name) {
  const cleaned = String(name || 'document')
    .replace(/[\r\n"]/g, '_')
    .replace(/[\\/]/g, '_')
    .trim();
  return cleaned || 'document';
}

function asciiFallback(name) {
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return ascii || 'document';
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function defaultTitleFromFilename(filename) {
  const base = path.basename(filename, path.extname(filename)).trim();
  return (base || filename || 'Untitled Document').slice(0, 200);
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, os.tmpdir()),
  filename: (_req, _file, cb) => cb(null, `tosif-doc-${crypto.randomUUID()}.tmp`),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
}).single('file');

// GET /api/documents
export const listDocuments = asyncHandler(async (req, res) => {
  const ownerFilter = { owner: req.user._id };
  const query = { ...ownerFilter };

  const category = String(req.query.category || '').trim();
  if (category && category !== 'All' && DOCUMENT_CATEGORIES.includes(category)) {
    query.category = category;
  }

  const q = String(req.query.q || '').trim();
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    query.$or = [
      { title: regex },
      { originalName: regex },
      { notes: regex },
      { tags: regex },
      { extension: regex },
    ];
  }

  const [items, allStats] = await Promise.all([
    DocumentFile.find(query).sort({ createdAt: -1 }).lean(),
    DocumentFile.aggregate([
      { $match: ownerFilter },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          size: { $sum: '$size' },
        },
      },
    ]),
  ]);

  let totalCount = 0;
  let totalSize = 0;
  const categoryCounts = {};
  for (const row of allStats) {
    categoryCounts[row._id] = row.count;
    totalCount += row.count;
    totalSize += row.size;
  }

  res.json({
    items: items.map(serializeDocument),
    categories: DOCUMENT_CATEGORIES,
    summary: { totalCount, totalSize, categoryCounts },
  });
});

// GET /api/documents/:id
export const getDocument = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid document ID' });
  }
  const doc = await DocumentFile.findOne({ _id: req.params.id, owner: req.user._id });
  if (!doc) return res.status(404).json({ message: 'Document not found' });
  res.json(serializeDocument(doc));
});

// POST /api/documents (multipart/form-data: file, title?, category?, tags?, notes?)
// Files are encrypted with AES-256-GCM before being written to MongoDB GridFS.
export const uploadDocument = [
  (req, res, next) => {
    if (!req.headers['content-type']?.startsWith('multipart/form-data')) {
      return res.status(400).json({ message: 'Send multipart/form-data with a "file" field' });
    }
    upload(req, res, (err) => {
      if (!err) return next();
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'File exceeds the 50 MB limit' });
      }
      return res.status(400).json({ message: err.message || 'Upload failed' });
    });
  },
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No file selected' });

    const tempPath = req.file.path;
    let uploadedFileId = null;

    try {
      const { ivBase64, cipher } = createDocumentEncryptStream();
      const originalName = path.basename(req.file.originalname || 'document');
      const extension = path.extname(originalName).replace(/^\./, '').toLowerCase();
      const mimeType = req.file.mimetype || 'application/octet-stream';
      const title = String(req.body.title || '').trim().slice(0, 200) || defaultTitleFromFilename(originalName);
      const category = normalizeCategory(req.body.category);
      const tags = parseTags(req.body.tags);
      const notes = String(req.body.notes || '').trim().slice(0, 2000);

      const bucket = getBucket();
      const uploadStream = bucket.openUploadStream(`enc-${crypto.randomUUID()}.bin`, {
        contentType: 'application/octet-stream',
        metadata: { owner: req.user._id, encrypted: true, algorithm: DOCUMENT_ENCRYPTION_ALGO },
      });
      uploadedFileId = uploadStream.id;

      await pipeline(fs.createReadStream(tempPath), cipher, uploadStream);
      const authTagBase64 = cipher.getAuthTag().toString('base64');

      const doc = await DocumentFile.create({
        owner: req.user._id,
        title,
        category,
        tags,
        notes,
        originalName,
        mimeType,
        extension,
        size: req.file.size,
        gridFsFileId: uploadedFileId,
        encryption: {
          algorithm: DOCUMENT_ENCRYPTION_ALGO,
          iv: ivBase64,
          authTag: authTagBase64,
          keyVersion: 1,
        },
      });

      res.status(201).json(serializeDocument(doc));
    } catch (err) {
      if (uploadedFileId) {
        await getBucket().delete(uploadedFileId).catch(() => {});
      }
      throw err;
    } finally {
      await fs.promises.unlink(tempPath).catch(() => {});
    }
  }),
];

// PUT /api/documents/:id
export const updateDocument = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid document ID' });
  }
  const doc = await DocumentFile.findOne({ _id: req.params.id, owner: req.user._id });
  if (!doc) return res.status(404).json({ message: 'Document not found' });

  if (req.body.title !== undefined) {
    const title = String(req.body.title).trim().slice(0, 200);
    if (!title) return res.status(400).json({ message: 'Title cannot be empty' });
    doc.title = title;
  }
  if (req.body.category !== undefined) {
    doc.category = normalizeCategory(req.body.category);
  }
  if (req.body.tags !== undefined) {
    doc.tags = parseTags(req.body.tags);
  }
  if (req.body.notes !== undefined) {
    doc.notes = String(req.body.notes).trim().slice(0, 2000);
  }

  await doc.save();
  res.json(serializeDocument(doc));
});

// GET /api/documents/:id/download (?inline=1 allowed only for safe previewable types)
export const downloadDocument = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid document ID' });
  }
  const doc = await DocumentFile.findOne({ _id: req.params.id, owner: req.user._id })
    .select('+encryption.iv +encryption.authTag');
  if (!doc) return res.status(404).json({ message: 'Document not found' });

  const bucket = getBucket();
  const existingFiles = await bucket.find({ _id: doc.gridFsFileId }).toArray();
  if (!existingFiles.length) {
    return res.status(404).json({ message: 'Stored file data not found' });
  }

  // Validate encryption key and metadata before sending response headers.
  const isEncrypted = doc.encryption?.algorithm === DOCUMENT_ENCRYPTION_ALGO;
  const decipher = isEncrypted
    ? createDocumentDecryptStream(doc.encryption.iv, doc.encryption.authTag)
    : null;

  const safeName = safeDownloadFilename(doc.originalName);
  const encodedName = encodeURIComponent(safeName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const wantInline = req.query.inline === '1' && PREVIEWABLE_MIMES.has(doc.mimeType);
  const disposition = wantInline ? 'inline' : 'attachment';

  res.set({
    'Content-Type': doc.mimeType || 'application/octet-stream',
    'Content-Length': String(doc.size),
    'Content-Disposition': `${disposition}; filename="${asciiFallback(safeName)}"; filename*=UTF-8''${encodedName}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });

  const downloadStream = bucket.openDownloadStream(doc.gridFsFileId);
  try {
    if (decipher) {
      await pipeline(downloadStream, decipher, res);
    } else {
      await pipeline(downloadStream, res);
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ message: 'Failed to decrypt or stream document' });
    } else {
      res.destroy(err);
    }
  }
});

// DELETE /api/documents/:id
export const deleteDocument = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid document ID' });
  }
  const doc = await DocumentFile.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
  if (!doc) return res.status(404).json({ message: 'Document not found' });

  await getBucket().delete(doc.gridFsFileId).catch(() => {});
  res.json({ message: 'Deleted' });
});
