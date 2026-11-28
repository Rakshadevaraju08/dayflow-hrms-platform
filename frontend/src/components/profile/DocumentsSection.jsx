import React, { useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  File,
  Upload,
  Eye,
  Download,
  Trash2,
  Lock,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { employeeService } from '../../services/employeeService';
import { extractApiError } from '../../lib/profileValidation';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { useToast } from '../../hooks/useToast';

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const DOCUMENT_TYPE_LABELS = {
  ID_PROOF: 'ID Proof',
  ADDRESS_PROOF: 'Address Proof',
  EDUCATION: 'Education Certificate',
  OFFER_LETTER: 'Offer Letter',
  PAYSLIP: 'Payslip',
  OTHER: 'Other Document',
};

const SELF_UPLOAD_TYPES = ['ID_PROOF', 'ADDRESS_PROOF', 'EDUCATION', 'OFFER_LETTER', 'OTHER'];
const HR_UPLOAD_TYPES = [
  'ID_PROOF',
  'ADDRESS_PROOF',
  'EDUCATION',
  'OFFER_LETTER',
  'PAYSLIP',
  'OTHER',
];
const SELF_DELETABLE_TYPES = new Set(['ID_PROOF', 'ADDRESS_PROOF', 'EDUCATION', 'OTHER']);

const formatFileSize = (bytes) => {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDate = (dateValue) => {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getFileIcon = (mimeType, fileName) => {
  if (mimeType?.startsWith('image/') || /\.(jpg|jpeg|png)$/i.test(fileName || '')) {
    return ImageIcon;
  }
  if (mimeType === 'application/pdf' || /\.pdf$/i.test(fileName || '')) {
    return FileText;
  }
  return File;
};

export function DocumentsSection({
  documents = [],
  mode = 'self',
  employeeId,
  onDocumentsChange,
}) {
  const isHrMode = mode === 'hr';
  const availableTypes = isHrMode ? HR_UPLOAD_TYPES : SELF_UPLOAD_TYPES;
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [documentType, setDocumentType] = useState(
    isHrMode ? 'OFFER_LETTER' : 'ID_PROOF'
  );
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const [activeDocAction, setActiveDocAction] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleFilePicked = (e) => {
    const file = e.target.files?.[0];
    setUploadError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!ALLOWED_DOC_MIMES.has(file.type)) {
      setSelectedFile(null);
      e.target.value = '';
      setUploadError('Unsupported file format. Allowed: PDF, JPG, PNG, or DOCX.');
      return;
    }

    if (file.size > MAX_DOC_BYTES) {
      setSelectedFile(null);
      e.target.value = '';
      setUploadError('File exceeds the 5 MB size limit.');
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setUploadError('');

    if (!selectedFile) {
      setUploadError('Please select a file to upload.');
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      const onProgress = (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      };

      const res = isHrMode
        ? await employeeService.uploadEmployeeDocument(
            employeeId,
            { file: selectedFile, documentType },
            onProgress
          )
        : await employeeService.uploadMyDocument(
            { file: selectedFile, documentType },
            onProgress
          );

      const created = res.data;
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (onDocumentsChange) {
        await onDocumentsChange([created, ...documents]);
      }

      toast.success(
        `${DOCUMENT_TYPE_LABELS[documentType] || documentType} uploaded successfully.`,
        'Document Uploaded'
      );
    } catch (err) {
      const { message } = extractApiError(err, 'Document upload failed.');
      setUploadError(message);
      toast.error(message, 'Upload Failed');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleOpenOrDownload = async (doc, download) => {
    const actionKey = `${doc.id}:${download ? 'download' : 'view'}`;
    setActiveDocAction(actionKey);
    try {
      const blob = await employeeService.fetchDocumentBlob(doc.id, { download });
      const blobUrl = URL.createObjectURL(blob);

      if (download) {
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = doc.fileName || 'document';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } else {
        const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
        if (!opened) {
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = doc.fileName || 'document';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        }
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      }
    } catch (err) {
      const { status, message } = extractApiError(err, 'Unable to load document.');
      toast.error(
        status === 403
          ? 'You do not have permission to access this file.'
          : message,
        'File Error'
      );
    } finally {
      setActiveDocAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (isHrMode) {
        await employeeService.deleteEmployeeDocument(employeeId, deleteTarget.id);
      } else {
        await employeeService.deleteMyDocument(deleteTarget.id);
      }

      const remaining = documents.filter((d) => d.id !== deleteTarget.id);
      if (onDocumentsChange) {
        await onDocumentsChange(remaining);
      }

      toast.success(`"${deleteTarget.fileName}" has been deleted.`, 'Document Deleted');
      setDeleteTarget(null);
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to delete document.');
      toast.error(message, 'Delete Failed');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-surface-200 bg-surface-50/70 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-surface-900">
              {isHrMode ? 'Upload Employee Document' : 'Upload Personal Document'}
            </h4>
            <p className="text-xs text-surface-500 mt-0.5">
              Accepted formats: PDF, JPG, PNG, DOCX (max 5 MB per file)
            </p>
          </div>
          {isHrMode && (
            <Badge variant="primary" className="text-[11px]">
              HR Upload Access
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <Label htmlFor={`doc-type-${mode}`}>Document Type</Label>
            <select
              id={`doc-type-${mode}`}
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              disabled={uploading}
              className="flex h-10 w-full rounded-xl border border-surface-200 bg-white px-3 text-sm text-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {availableTypes.map((type) => (
                <option key={type} value={type}>
                  {DOCUMENT_TYPE_LABELS[type] || type}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <Label htmlFor={`doc-file-${mode}`}>Select File</Label>
            <input
              id={`doc-file-${mode}`}
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFilePicked}
              disabled={uploading}
              className="block w-full text-xs text-surface-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-surface-200 file:text-xs file:font-semibold file:bg-white file:text-surface-700 hover:file:bg-surface-50 cursor-pointer"
            />
          </div>

          <div className="md:col-span-3">
            <Button
              type="submit"
              disabled={uploading || !selectedFile}
              className="w-full gap-1.5 h-10"
            >
              {uploading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload size={15} />
                  Upload File
                </>
              )}
            </Button>
          </div>
        </div>

        {selectedFile && !uploading && !uploadError && (
          <p className="text-xs text-surface-600 flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-green-600 shrink-0" />
            Ready to upload <span className="font-semibold">{selectedFile.name}</span> (
            {formatFileSize(selectedFile.size)})
          </p>
        )}

        {uploading && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-medium text-surface-600">
              <span>Uploading {selectedFile?.name}...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-200 overflow-hidden">
              <div
                className="h-full bg-brand-600 transition-all duration-150"
                style={{ width: `${Math.max(progress, 8)}%` }}
              />
            </div>
          </div>
        )}

        {uploadError && (
          <p className="text-xs text-red-600 flex items-center gap-1.5 font-medium">
            <AlertCircle size={14} className="shrink-0" />
            <span>{uploadError}</span>
          </p>
        )}
      </form>

      {/* Documents List */}
      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-200 py-10 px-4 text-center">
          <FileText size={32} className="mx-auto text-surface-300 mb-2" />
          <p className="text-sm font-medium text-surface-700">No documents uploaded yet</p>
          <p className="text-xs text-surface-500 mt-1">
            {isHrMode
              ? 'Upload an offer letter, payslip, or verification document for this employee.'
              : 'Upload your ID proof, address proof, or education certificates above.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {documents.map((doc) => {
            const Icon = getFileIcon(doc.mimeType, doc.fileName);
            const canDelete = isHrMode || SELF_DELETABLE_TYPES.has(doc.documentType);
            const isViewing = activeDocAction === `${doc.id}:view`;
            const isDownloading = activeDocAction === `${doc.id}:download`;
            const isImageOrPdf =
              doc.mimeType === 'application/pdf' || doc.mimeType?.startsWith('image/');

            return (
              <div
                key={doc.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-surface-200 bg-white px-4 py-3 hover:border-surface-300 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-surface-900 truncate max-w-[260px] sm:max-w-[340px]">
                        {doc.fileName}
                      </p>
                      <Badge variant="default" className="text-[11px] font-medium">
                        {DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}
                      </Badge>
                    </div>
                    <p className="text-xs text-surface-500">
                      Uploaded {formatDate(doc.uploadedAt)}
                      {doc.size ? ` · ${formatFileSize(doc.size)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  {isImageOrPdf && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(activeDocAction)}
                      onClick={() => handleOpenOrDownload(doc, false)}
                      className="gap-1.5 h-8 px-2.5 text-xs bg-white"
                    >
                      {isViewing ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Eye size={13} />
                      )}
                      View
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(activeDocAction)}
                    onClick={() => handleOpenOrDownload(doc, true)}
                    className="gap-1.5 h-8 px-2.5 text-xs bg-white"
                  >
                    {isDownloading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    Download
                  </Button>

                  {canDelete ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(doc)}
                      className="h-8 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                      title="Delete document"
                    >
                      <Trash2 size={14} />
                    </Button>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-surface-400"
                      title="HR-issued documents cannot be deleted by employees"
                    >
                      <Lock size={12} />
                      Locked
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete document?"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.fileName}"?`
            : ''
        }
        confirmText="Delete Document"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}
