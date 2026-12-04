import { useState, useEffect } from 'react'
import { listDocuments, deleteDocument } from '../services/api'
import { Document } from '../types/rag'
import { useToast } from './Toast'
import { getErrorMessage } from '../utils/errors'
import ConfirmDialog from './ConfirmDialog'
import UploadModal from './UploadModal'
import DocumentInfoModal from './DocumentInfoModal'
import './PDFUpload.css'

interface PDFUploadProps {
  onDocumentUploaded?: (document: Document) => void
  onDocumentSelected?: (documentIds: string[]) => void
  selectedDocuments?: string[]
}

const PDFUpload = ({ onDocumentUploaded, onDocumentSelected, selectedDocuments = [] }: PDFUploadProps) => {
  const toast = useToast()
  const [documents, setDocuments] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [droppedFile, setDroppedFile] = useState<File | null>(null)
  const [dragDepth, setDragDepth] = useState(0)
  const [infoId, setInfoId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  useEffect(() => {
    listDocuments()
      .then(setDocuments)
      .catch((err) => { if (err?.code !== 'ERR_NETWORK') toast.error(getErrorMessage(err, 'Could not load documents.')) })
      .finally(() => setLoading(false))
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  // Drop a PDF anywhere on the window to start an upload.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files')
    const enter = (e: DragEvent) => hasFiles(e) && setDragDepth((d) => d + 1)
    const leave = (e: DragEvent) => hasFiles(e) && setDragDepth((d) => Math.max(0, d - 1))
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault(); setDragDepth(0)
      const f = e.dataTransfer?.files?.[0]
      if (f) { setDroppedFile(f); setUploadOpen(true) }
    }
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over); window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop) }
  }, [])

  const toggle = (id: string) =>
    onDocumentSelected?.(selectedDocuments.includes(id) ? selectedDocuments.filter((x) => x !== id) : [...selectedDocuments, id])

  const handleUploaded = (doc: Document) => {
    setDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)])
    onDocumentUploaded?.(doc)
    onDocumentSelected?.([...selectedDocuments, doc.id])
    toast.success(`"${doc.name}" is ready to chat with`)
  }

  const closeUpload = () => { setUploadOpen(false); setDroppedFile(null) }

  const confirmDelete = async () => {
    const id = pendingDelete
    setPendingDelete(null); setInfoId(null)
    if (!id) return
    try {
      await deleteDocument(id)
      setDocuments((prev) => prev.filter((d) => d.id !== id))
      if (selectedDocuments.includes(id)) onDocumentSelected?.(selectedDocuments.filter((x) => x !== id))
      toast.success('Document deleted')
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete document.'))
    }
  }

  const infoDoc = documents.find((d) => d.id === infoId)
  const deleteDoc = documents.find((d) => d.id === pendingDelete)

  return (
    <div className="docs">
      <div className="docs-head">
        <span className="docs-title">Documents{documents.length > 0 && <span className="docs-count">{documents.length}</span>}</span>
        <button className="docs-add" onClick={() => setUploadOpen(true)} aria-label="Upload PDF" title="Upload PDF">+ Add</button>
      </div>

      {loading ? (
        <div className="docs-skeleton" aria-label="Loading documents"><span /><span /></div>
      ) : documents.length === 0 ? (
        <button className="docs-empty" onClick={() => setUploadOpen(true)}>
          <span className="docs-empty-icon">⬆</span>
          <strong>Upload a PDF</strong>
          <span>Chat with your documents. Drag & drop works anywhere.</span>
        </button>
      ) : (
        <ul className="docs-list">
          {documents.map((doc) => {
            const on = selectedDocuments.includes(doc.id)
            return (
              <li key={doc.id} className={`doc ${on ? 'on' : ''}`}>
                <button className="doc-main" onClick={() => toggle(doc.id)} aria-pressed={on} title={on ? 'Click to stop using in chat' : 'Click to use in chat'}>
                  <span className="doc-badge">PDF</span>
                  <span className="doc-text">
                    <span className="doc-name">{doc.name}</span>
                    <span className="doc-meta">{doc.totalPages} pages · {doc.chunksCount} chunks</span>
                  </span>
                  <span className={`doc-switch ${on ? 'on' : ''}`} aria-hidden="true" />
                </button>
                <button className="doc-info" onClick={() => setInfoId(doc.id)} aria-label={`Details for ${doc.name}`}>⋯</button>
              </li>
            )
          })}
        </ul>
      )}

      {dragDepth > 0 && <div className="drop-overlay"><div><span>⬆</span>Drop a PDF to upload</div></div>}
      {uploadOpen && <UploadModal initialFile={droppedFile} onClose={closeUpload} onUploaded={handleUploaded} />}
      {infoDoc && (
        <DocumentInfoModal doc={infoDoc} selected={selectedDocuments.includes(infoDoc.id)} onToggle={() => toggle(infoDoc.id)} onDelete={() => setPendingDelete(infoDoc.id)} onClose={() => setInfoId(null)} />
      )}
      {deleteDoc && (
        <ConfirmDialog title="Delete document?" message={`"${deleteDoc.name}" and its indexed chunks will be permanently removed. This can't be undone.`} onConfirm={confirmDelete} onCancel={() => setPendingDelete(null)} />
      )}
    </div>
  )
}

export default PDFUpload
