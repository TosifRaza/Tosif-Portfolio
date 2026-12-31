import { useState, useRef, useEffect, useCallback } from 'react';
import {
  FolderOpen, Upload, Search, Download, Eye, Pencil, FileText, FileImage,
  FileSpreadsheet, FileArchive, FileCode2, File, Loader2, X, ShieldCheck,
  SlidersHorizontal, Check,
} from 'lucide-react';
import { osApi } from '../osApi.js';
import { consumeSharedFile } from '../utils/sharedFileStore.js';
import {
  Modal, Field, EmptyState, Spinner, ErrorState,
  DeleteButton, inputCls, btnPrimary, btnGhost,
} from '../components/ui.jsx';

const DEFAULT_CATEGORIES = [
  'College',
  'School',
  'Office',
  'Identity',
  'Personal',
  'Finance',
  'Medical',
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

const ROW_GRID = 'lg:grid-cols-[44px_minmax(0,1fr)_120px_88px_112px_248px]';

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
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const sharedCheckedRef = useRef(false);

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
    if (sharedCheckedRef.current) return;
    sharedCheckedRef.current = true;
    consumeSharedFile().then((payload) => {
      if (!payload?.file) return;
      const file = payload.file;
      setUploadError('');
      if (file.size > MAX_SIZE_BYTES) {
        setUploadFile(null);
        setUploadError('Shared file exceeds the 50 MB limit.');
      } else {
        setUploadFile(file);
        setUploadForm({
          title: payload.title || titleFromFile(file.name),
          category: 'Personal',
          tags: '',
          notes: payload.text || '',
        });
      }
      setUploadOpen(true);
      if (window.location.search.includes('shared=')) {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!filterOpen) return undefined;
    const onPointerDown = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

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

  return (
    <div className="space-y-3">
      {/* Ultra-slim header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground truncate" style={{ fontFamily: 'Inter, system-ui' }}>
          Documents
        </h1>
        <button
          type="button"
          onClick={() => {
            setUploadForm({ title: '', category: activeCategory !== 'All' ? activeCategory : 'Personal', tags: '', notes: '' });
            setUploadFile(null);
            setUploadError('');
            setUploadOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity flex-shrink-0"
        >
          <Upload size={13} />
          <span>Upload</span>
        </button>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} aria-label="Dismiss error" className="text-red-400 hover:text-red-300">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Compact search + professional Filter popover */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            id="documents-search"
            name="documents-search"
            type="search"
            aria-label="Search documents"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={activeCategory === 'All' ? 'Search documents…' : `Search in ${activeCategory}…`}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-card/70 border border-border/80 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
          />
        </div>

        <div className="relative flex-shrink-0" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={filterOpen}
            className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              activeCategory !== 'All' || filterOpen
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-border/80 bg-card/70 text-foreground hover:bg-muted/50'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>{activeCategory === 'All' ? 'Filter' : activeCategory}</span>
          </button>

          {filterOpen && (
            <div
              role="menu"
              aria-label="Filter by category"
              className="absolute right-0 mt-1.5 w-52 rounded-xl border border-border bg-card shadow-xl py-1.5 z-50"
            >
              <div className="px-3 py-1 text-[10px] mono uppercase tracking-wider text-muted-foreground">
                Category
              </div>
              {['All', ...categories].map((cat) => {
                const count = cat === 'All' ? summary.totalCount : (summary.categoryCounts?.[cat] || 0);
                const selected = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setActiveCategory(cat);
                      setFilterOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors ${
                      selected
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Check size={12} className={selected ? 'opacity-100' : 'opacity-0'} />
                      <span>{cat === 'All' ? 'All Documents' : cat}</span>
                    </span>
                    <span className={`text-[10px] mono tabular-nums ${selected ? 'text-primary' : 'text-muted-foreground'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Show active filter chip only when filtering */}
      {activeCategory !== 'All' && (
        <div className="flex items-center gap-2 -mt-1">
          <button
            type="button"
            onClick={() => setActiveCategory('All')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-primary/30 bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/15 transition-colors"
          >
            <span>{activeCategory}</span>
            <X size={11} />
          </button>
          {query.trim() && (
            <button
              type="button"
              onClick={() => { setSearchInput(''); setActiveCategory('All'); }}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Clean document list container */}
      <div className="rounded-xl border border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden">

        {/* Table content */}
        {loading ? (
          <Spinner label="Loading documents…" />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={loadDocuments} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title={summary.totalCount === 0 ? 'No documents yet' : 'No matching documents'}
            hint={
              summary.totalCount === 0
                ? 'Upload IDs, certificates, resumes, contracts, or any file to keep them safe and downloadable.'
                : 'Try adjusting your search or category filter.'
            }
            action={
              summary.totalCount === 0 ? (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  <Upload size={14} /> Upload Document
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
        ) : (
          <>
            <div className={`hidden lg:grid ${ROW_GRID} items-center gap-3 px-4 py-2.5 border-b border-border/60 bg-muted/15 text-[10px] mono uppercase tracking-wider text-muted-foreground`}>
              <span>#</span>
              <span>Name</span>
              <span>Category</span>
              <span>Size</span>
              <span>Added</span>
              <span className="text-right">Actions</span>
            </div>

            <div className="divide-y divide-border/50">
              {items.map((doc, index) => {
                const meta = fileMeta(doc);
                const Icon = meta.icon;
                const canPreview = PREVIEWABLE_MIMES.has(doc.mimeType);
                const uploadedDate = doc.createdAt
                  ? new Date(doc.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
                  : '';

                const mobileLabel = (Array.isArray(doc.tags) && doc.tags[0]) ? doc.tags[0] : doc.title;

                return (
                  <div
                    key={doc._id}
                    className="group px-4 py-3 hover:bg-muted/20 transition-colors"
                  >
                    {/* Mobile compact single-line row: tag + type + download/eye/edit icons */}
                    <div className="flex lg:hidden items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-[13px] font-medium text-foreground truncate" title={mobileLabel}>
                          {mobileLabel}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] mono font-medium flex-shrink-0"
                          style={{ color: meta.color, background: `${meta.color}14` }}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `dl-${doc._id}`}
                          onClick={() => handleDownload(doc)}
                          className="p-2 rounded-md border border-primary/25 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors disabled:opacity-50"
                          title="Download"
                          aria-label="Download document"
                        >
                          {busyId === `dl-${doc._id}` ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                        </button>
                        {canPreview && (
                          <button
                            type="button"
                            disabled={busyId === `pv-${doc._id}`}
                            onClick={() => handlePreview(doc)}
                            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50"
                            title="Preview"
                            aria-label="Preview document"
                          >
                            {busyId === `pv-${doc._id}` ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(doc)}
                          className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                          title="Edit details"
                          aria-label="Edit document details"
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Desktop 6-column table row */}
                    <div className={`hidden lg:grid ${ROW_GRID} items-center gap-3`}>
                      <span className="mono text-xs text-muted-foreground/80 tabular-nums">
                        {index + 1}
                      </span>

                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
                          style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}28` }}
                        >
                          <Icon size={15} style={{ color: meta.color }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[13px] font-medium text-foreground truncate" title={doc.title}>
                              {doc.title}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] mono font-medium flex-shrink-0"
                              style={{ color: meta.color, background: `${meta.color}14` }}
                            >
                              {meta.label}
                            </span>
                            {doc.encrypted && (
                              <ShieldCheck
                                size={12}
                                className="text-emerald-500 flex-shrink-0"
                                title="Encrypted with AES-256-GCM"
                                aria-label="Encrypted"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground min-w-0 mt-0.5">
                            <span className="truncate" title={doc.originalName}>
                              {doc.originalName}
                            </span>
                            {Array.isArray(doc.tags) && doc.tags.length > 0 && (
                              <span className="hidden xl:inline-flex items-center gap-1 flex-shrink-0">
                                {doc.tags.slice(0, 3).map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-1.5 py-px rounded bg-muted/40 border border-border/60 text-[9px] mono text-muted-foreground"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                                {doc.tags.length > 3 && (
                                  <span className="text-[9px] mono opacity-70">+{doc.tags.length - 3}</span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-muted/40 border border-border/70 text-[11px] text-foreground/80">
                          {doc.category}
                        </span>
                      </div>
                      <span className="mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatBytes(doc.size)}
                      </span>
                      <span className="mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {uploadedDate}
                      </span>

                      <div className="flex items-center justify-end gap-1 flex-shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `dl-${doc._id}`}
                          onClick={() => handleDownload(doc)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-primary/25 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground text-[11px] font-medium transition-colors disabled:opacity-50"
                          title="Download"
                        >
                          {busyId === `dl-${doc._id}` ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                          <span>Download</span>
                        </button>
                        {canPreview && (
                          <button
                            type="button"
                            disabled={busyId === `pv-${doc._id}`}
                            onClick={() => handlePreview(doc)}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50"
                            title="Preview"
                            aria-label="Preview document"
                          >
                            {busyId === `pv-${doc._id}` ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(doc)}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                          title="Edit details"
                          aria-label="Edit document details"
                        >
                          <Pencil size={13} />
                        </button>
                        <DeleteButton onConfirm={() => handleDelete(doc._id)} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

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

            <div className="flex items-center justify-between gap-2 pt-1">
              <DeleteButton
                onConfirm={async () => {
                  const id = editDoc._id;
                  setEditDoc(null);
                  await handleDelete(id);
                }}
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditDoc(null)} className={btnGhost} disabled={savingEdit}>
                  Cancel
                </button>
                <button type="submit" className={btnPrimary} disabled={savingEdit}>
                  {savingEdit ? <Loader2 size={13} className="animate-spin" /> : null}
                  Save Changes
                </button>
              </div>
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
