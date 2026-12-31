import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  listDocuments,
  getDocument,
  uploadDocument,
  updateDocument,
  downloadDocument,
  deleteDocument,
} from '../controllers/documentController.js';

const router = Router();

// Strictly private — documents are never exposed publicly.
router.use(protect, adminOnly);

router.get('/', listDocuments);
router.post('/', ...uploadDocument);
router.get('/:id/download', downloadDocument);
router.get('/:id', getDocument);
router.put('/:id', updateDocument);
router.delete('/:id', deleteDocument);

export default router;
