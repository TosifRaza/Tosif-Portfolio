import mongoose from 'mongoose';

export const DOCUMENT_CATEGORIES = [
  'Identity',
  'Education',
  'Career',
  'Finance',
  'Legal',
  'Medical',
  'Personal',
  'Projects',
  'Other',
];

const documentFileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: DOCUMENT_CATEGORIES, default: 'Personal', index: true },
    tags: { type: [String], default: [] },
    notes: { type: String, default: '', trim: true, maxlength: 2000 },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    extension: { type: String, default: '', lowercase: true, trim: true },
    size: { type: Number, required: true, min: 0 },
    gridFsFileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    encryption: {
      algorithm: { type: String, enum: ['aes-256-gcm', null], default: null },
      iv: { type: String, select: false },
      authTag: { type: String, select: false },
      keyVersion: { type: Number, default: 1 },
    },
  },
  { timestamps: true }
);

documentFileSchema.index({ owner: 1, createdAt: -1 });

export default mongoose.model('DocumentFile', documentFileSchema);
