import { useState, useRef, useEffect, useCallback } from 'react';
import {
  FolderOpen, Upload, Search, Download, Eye, Pencil, FileText, FileImage,
  FileSpreadsheet, FileArchive, FileCode2, File, HardDrive, Layers, Loader2, X, ShieldCheck,
} from 'lucide-react';
import { osApi } from '../osApi.js';
import {
  Panel, StatCard, Modal, Field, Badge, EmptyState, Spinner, ErrorState,
  DeleteButton, inputCls, btnPrimary, btnGhost,
} from '../components/ui.jsx';

const DEFAULT_CATEGORIES = [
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

const PREVIEWABLE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const MAX_SIZE_BYTES = 50 * 1024 * 1024;

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fileMeta(doc) {
  const ext = (doc.extension || '').toLowerCase();
  const mime = (doc.mimeType || '').toLowerCase();
  if (mime === 'application/pdf' || ext === 'pdf') {
    return { icon: FileText, color: '#EF4444', label: 'PDF' };
  }
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'svg'].includes(ext)) {
    return { icon: FileImage, color: '#06B6D4', label: ext ? ext.toUpperCase() : 'IMG' };
  }
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext) || mime.includes('spreadsheet') || mime === 'text/csv') {
    return { icon: FileSpreadsheet, color: '#10B981', label: ext ? ext.toUpperCase() : 'SHEET' };
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mime.includes('zip') || mime.includes('archive')) {
    return { icon: FileArchive, color: '#F59E0B', label: ext ? ext.toUpperCase() : 'ZIP' };
  }
  if (['json', 'xml', 'js', 'ts', 'py', 'html', 'css', 'md', 'yml', 'yaml'].includes(ext)) {
    return { icon: FileCode2, color: '#8B5CF6', label: ext.toUpperCase() };
  }
  if (['doc', 'docx', 'odt', 'rtf', 'txt', 'ppt', 'pptx', 'odp'].includes(ext)) {
    return { icon: FileText, color: '#3B82F6', label: ext.toUpperCase() };
  }
  return { icon: File, color: '#64748B', label: ext ? ext.toUpperCase() : 'FILE' };
}

function titleFromFile(name) {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).trim();
}

export default function DocumentsOS() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [summary, setSummary] = useState({ totalCount: 0, totalSize: 0, categoryCounts: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [activeCategory, setActiveCategory] = useState('All');
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({ title: '', category: 'Personal', tags: '', notes: '' });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const [editDoc, setEditDoc] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', category: 'Personal', tags: '', notes: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [busyId, setBusyId] = useState(null);
  const [preview, setPreview] = useState(null); // { doc, url, contentType }
  const previewUrlRef = useRef(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (activeCategory !== 'All') params.set('category', activeCategory);
      if (query.trim()) params.set('q', query.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await osApi.documents.list(qs);
      setItems(data.items || []);
      if (Array.isArray(data.categories) && data.categories.length) {
        setCategories(data.categories);
      }
      setSummary(data.summary || { totalCount: 0, totalSize: 0, categoryCounts: {} });
    } catch (err) {
      setError(err.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, query]);

  useEffect(() => {
    const t = setTimeout(() => setQuery(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const pickFile = (file) => {
    setUploadError('');
    if (!file) return;
    if (file.size > MAX_SIZE_BYTES) {
      setUploadError('File exceeds the 50 MB limit.');
      return;
    }
    setUploadFile(file);
    setUploadForm((prev) => ({
      ...prev,
      title: prev.title.trim() ? prev.title : titleFromFile(file.name),
    }));
  };

  const resetUpload = () => {
    setUploadOpen(false);
    setUploadFile(null);
    setUploadForm({ title: '', category: activeCategory !== 'All' ? activeCategory : 'Personal', tags: '', notes: '' });
    setUploadError('');
    setDragOver(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Please select a file to upload.');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('title', uploadForm.title.trim() || titleFromFile(uploadFile.name));
      fd.append('category', uploadForm.category);
      fd.append('tags', uploadForm.tags);
      fd.append('notes', uploadForm.notes);
      await osApi.documents.upload(fd);
      resetUpload();
      await loadDocuments();
    } catch (err) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (doc) => {
    setEditError('');
    setEditDoc(doc);
    setEditForm({
      title: doc.title || '',
      category: doc.category || 'Personal',
      tags: Array.isArray(doc.tags) ? doc.tags.join(', ') : '',
      notes: doc.notes || '',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editForm.title.trim()) {
      setEditError('Title cannot be empty.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await osApi.documents.update(editDoc._id, {
        title: editForm.title.trim(),
        category: editForm.category,
        tags: editForm.tags,
        notes: editForm.notes,
      });
      setEditDoc(null);
      await loadDocuments();
    } catch (err) {
      setEditError(err.message || 'Failed to update document');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDownload = async (doc) => {
    setActionError('');
    setBusyId(`dl-${doc._id}`);
    try {
      const { blob } = await osApi.documents.fetchFile(doc._id, { inline: false });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName || `${doc.title}${doc.extension ? `.${doc.extension}` : ''}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setActionError(err.message || 'Failed to download document');
    } finally {
      setBusyId(null);
    }
  };

  const closePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  };

  const handlePreview = async (doc) => {
    setActionError('');
    setBusyId(`pv-${doc._id}`);
    try {
      const { blob, contentType } = await osApi.documents.fetchFile(doc._id, { inline: true });
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreview({ doc, url, contentType });
    } catch (err) {
      setActionError(err.message || 'Failed to preview document');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setActionError('');
    try {
      await osApi.documents.remove(id);
      if (preview?.doc?._id === id) closePreview();
      await loadDocuments();
    } catch (err) {
      setActionError(err.message || 'Failed to delete document');
    }
  };

  const activeCategoryCount = Object.keys(summary.categoryCounts || {}).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground" style={{ fontFamily: 'Inter, system-ui' }}>
            Documents Vault
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Files are encrypted with AES-256-GCM before storage in your private MongoDB Atlas vault (PDF, images, Office docs, archives — up to 50 MB each).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUploadForm({ title: '', category: activeCategory !== 'All' ? activeCategory : 'Personal', tags: '', notes: '' });
            setUploadFile(null);
            setUploadError('');
            setUploadOpen(true);
          }}
          className={btnPrimary}
        >
          <Upload size={14} /> Upload Document
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Documents" value={summary.totalCount} icon={FolderOpen} color="hsl(var(--primary))" />
        <StatCard label="Storage Used" value={formatBytes(summary.totalSize)} icon={HardDrive} color="#06B6D4" />
        <StatCard label="Categories Used" value={activeCategoryCount} icon={Layers} color="#10B981" />
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} aria-label="Dismiss error" className="text-red-400 hover:text-red-300">
            <X size={14} />
          </button>
        </div>
      )}

      <Panel>
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title, filename, extension, tag, or notes…"
              className={`${inputCls} pl-9`}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['All', ...categories].map((cat) => {
              const count = cat === 'All' ? summary.totalCount : (summary.categoryCounts?.[cat] || 0);
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                    active
                      ? 'bg-primary/15 text-primary border-primary/40 font-medium'
                      : 'bg-muted/30 text-muted-foreground border-border hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  {cat}
                  <span className="ml-1.5 opacity-70 mono text-[10px]">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      {loading ? (
        <Spinner label="Loading documents…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDocuments} />
      ) : items.length === 0 ? (
        <Panel>
          <EmptyState
            icon={FolderOpen}
            title={summary.totalCount === 0 ? 'Your Documents Vault is empty' : 'No matching documents'}
            hint={
              summary.totalCount === 0
                ? 'Upload IDs, certificates, resumes, contracts, receipts, or any other file so you can download it whenever needed.'
                : 'Try clearing your search query or switching categories.'
            }
            action={
              summary.totalCount === 0 ? (
                <button type="button" onClick={() => setUploadOpen(true)} className={btnPrimary}>
                  <Upload size={14} /> Upload your first document
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setSearchInput(''); setActiveCategory('All'); }}
                  className={btnGhost}
                >
                  Reset filters
                </button>
              )
            }
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((doc) => {
            const meta = fileMeta(doc);
            const Icon = meta.icon;
            const canPreview = PREVIEWABLE_MIMES.has(doc.mimeType);
            const uploadedDate = doc.createdAt
              ? new Date(doc.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
              : '';

            return (
              <div key={doc._id} className="glass rounded-xl p-5 flex flex-col gap-3 border border-border/60 hover:border-primary/30 transition-colors">
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: `${meta.color}15`, border: `1px solid ${meta.color}30` }}
                  >
                    <Icon size={18} style={{ color: meta.color }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground truncate" title={doc.title}>
                        {doc.title}
                      </h3>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5" title={doc.originalName}>
                      {doc.originalName}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <Badge color={meta.color}>{meta.label}</Badge>
                      <Badge color="hsl(var(--primary))">{doc.category}</Badge>
                      {doc.encrypted && (
                        <Badge color="#10B981">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck size={9} /> AES-256
                          </span>
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {doc.notes && (
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{doc.notes}</p>
                )}

                {Array.isArray(doc.tags) && doc.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {doc.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded bg-muted/50 border border-border text-[10px] text-muted-foreground mono"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-3 border-t border-border/70 flex items-center justify-between gap-2 text-[10px] mono text-muted-foreground">
                  <span>{formatBytes(doc.size)}</span>
                  <span>{uploadedDate}</span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={busyId === `dl-${doc._id}`}
                    onClick={() => handleDownload(doc)}
                    className={`${btnPrimary} py-1.5 px-3 flex-1 justify-center`}
                  >
                    {busyId === `dl-${doc._id}` ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    Download
                  </button>
                  {canPreview && (
                    <button
                      type="button"
                      disabled={busyId === `pv-${doc._id}`}
                      onClick={() => handlePreview(doc)}
                      className={`${btnGhost} py-1.5 px-2.5`}
                      title="Preview"
                      aria-label="Preview document"
                    >
                      {busyId === `pv-${doc._id}` ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(doc)}
                    className={`${btnGhost} py-1.5 px-2.5`}
                    title="Edit details"
                    aria-label="Edit document details"
                  >
                    <Pencil size={13} />
                  </button>
                  <DeleteButton onConfirm={() => handleDelete(doc._id)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {uploadOpen && (
        <Modal title="Upload Document" onClose={resetUpload}>
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                dragOver
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-muted/20 hover:border-primary/50 hover:bg-muted/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <Upload size={22} className="mx-auto mb-2 text-primary" />
              {uploadFile ? (
                <div>
                  <div className="text-sm font-semibold text-foreground break-all">{uploadFile.name}</div>
                  <div className="text-[11px] text-muted-foreground mono mt-1">
                    {formatBytes(uploadFile.size)} · Click to change file
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-sm font-medium text-foreground">Drop a file here or click to browse</div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    All document types supported · Max 50 MB
                  </div>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Title" full>
                <input
                  className={inputCls}
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  placeholder="e.g. PAN Card, B.Tech Marksheet, Offer Letter"
                />
              </Field>
              <Field label="Category">
                <select
                  className={inputCls}
                  value={uploadForm.category}
                  onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </Field>
              <Field label="Tags (comma separated)">
                <input
                  className={inputCls}
                  value={uploadForm.tags}
                  onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
                  placeholder="e.g. govt, verified, 2026"
                />
              </Field>
              <Field label="Notes (optional)" full>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={uploadForm.notes}
                  onChange={(e) => setUploadForm({ ...uploadForm, notes: e.target.value })}
                  placeholder="Optional reference details…"
                />
              </Field>
            </div>

            {uploadError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {uploadError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={resetUpload} className={btnGhost} disabled={uploading}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={uploading}>
                {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                {uploading ? 'Uploading…' : 'Save to Vault'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editDoc && (
        <Modal title="Edit Document Details" onClose={() => setEditDoc(null)}>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="text-xs text-muted-foreground mono truncate">
              File: {editDoc.originalName} ({formatBytes(editDoc.size)})
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Title" full>
                <input
                  className={inputCls}
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                />
              </Field>
              <Field label="Category">
                <select
                  className={inputCls}
                  value={editForm.category}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </Field>
              <Field label="Tags (comma separated)">
                <input
                  className={inputCls}
                  value={editForm.tags}
                  onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                />
              </Field>
              <Field label="Notes" full>
                <textarea
                  rows={3}
                  className={inputCls}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                />
              </Field>
            </div>

            {editError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {editError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditDoc(null)} className={btnGhost} disabled={savingEdit}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={savingEdit}>
                {savingEdit ? <Loader2 size={13} className="animate-spin" /> : null}
                Save Changes
              </button>
            </div>
          </form>
        </Modal>
      )}

      {preview && (
        <Modal title={preview.doc.title} onClose={closePreview} wide>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="truncate mono">{preview.doc.originalName}</span>
              <button
                type="button"
                onClick={() => handleDownload(preview.doc)}
                className={`${btnPrimary} py-1.5 px-3 flex-shrink-0`}
              >
                <Download size={13} /> Download
              </button>
            </div>
            {preview.contentType.startsWith('image/') ? (
              <div className="rounded-lg overflow-hidden bg-muted/20 border border-border flex items-center justify-center max-h-[65vh]">
                <img src={preview.url} alt={preview.doc.title} className="max-h-[65vh] w-auto object-contain" />
              </div>
            ) : (
              <iframe
                src={preview.url}
                title={preview.doc.title}
                className="w-full h-[65vh] rounded-lg border border-border bg-white"
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
