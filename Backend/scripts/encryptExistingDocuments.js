// Encrypt any legacy unencrypted DocumentFile entries in MongoDB GridFS using AES-256-GCM.
// Safe and idempotent: verifies byte-for-byte decryption before removing the old unencrypted file.
// Usage: node scripts/encryptExistingDocuments.js
import 'dotenv/config';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { connectDB, closeDB } from '../config/db.js';
import DocumentFile from '../models/DocumentFile.js';
import {
  DOCUMENT_ENCRYPTION_ALGO,
  getDocumentEncryptionKey,
  createDocumentEncryptStream,
  createDocumentDecryptStream,
} from '../utils/documentCrypto.js';

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function run() {
  getDocumentEncryptionKey(); // fail fast if key is missing/invalid
  await connectDB();

  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'documents' });
  const unencrypted = await DocumentFile.find({
    $or: [
      { 'encryption.algorithm': { $exists: false } },
      { 'encryption.algorithm': null },
      { 'encryption.algorithm': { $ne: DOCUMENT_ENCRYPTION_ALGO } },
    ],
  });

  if (!unencrypted.length) {
    console.log('[encrypt-docs] All documents are already encrypted.');
    await closeDB();
    return;
  }

  let migrated = 0;
  for (const doc of unencrypted) {
    const oldFileId = doc.gridFsFileId;
    const plaintext = await streamToBuffer(bucket.openDownloadStream(oldFileId));
    const originalHash = crypto.createHash('sha256').update(plaintext).digest('hex');

    const { ivBase64, cipher } = createDocumentEncryptStream();
    const uploadStream = bucket.openUploadStream(`enc-${crypto.randomUUID()}.bin`, {
      contentType: 'application/octet-stream',
      metadata: { owner: doc.owner, encrypted: true, algorithm: DOCUMENT_ENCRYPTION_ALGO },
    });
    const newFileId = uploadStream.id;

    try {
      await pipeline(Readable.from(plaintext), cipher, uploadStream);
      const authTagBase64 = cipher.getAuthTag().toString('base64');

      // Verify decryption matches original SHA-256 before swapping pointer.
      const decipher = createDocumentDecryptStream(ivBase64, authTagBase64);
      const verifyBuf = await streamToBuffer(bucket.openDownloadStream(newFileId).pipe(decipher));
      const verifiedHash = crypto.createHash('sha256').update(verifyBuf).digest('hex');
      if (verifiedHash !== originalHash) {
        throw new Error('Decryption verification checksum mismatch');
      }

      doc.encryption = {
        algorithm: DOCUMENT_ENCRYPTION_ALGO,
        iv: ivBase64,
        authTag: authTagBase64,
        keyVersion: 1,
      };
      doc.gridFsFileId = newFileId;
      await doc.save();

      await bucket.delete(oldFileId);
      migrated += 1;
      console.log(`[encrypt-docs] Encrypted & verified document id=${doc._id} (${plaintext.length} bytes)`);
    } catch (err) {
      await bucket.delete(newFileId).catch(() => {});
      throw err;
    }
  }

  console.log(`[encrypt-docs] Done. Encrypted ${migrated} document(s).`);
  await closeDB();
}

run().catch(async (err) => {
  console.error('[encrypt-docs] Failed:', err.message);
  await closeDB().catch(() => {});
  process.exit(1);
});
