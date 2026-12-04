import { useEffect, useRef, useState, DragEvent } from 'react'
import Modal from './Modal'
import { uploadPDF } from '../services/api'
import { getErrorMessage } from '../utils/errors'
import { Document } from '../types/rag'
import './UploadModal.css'

const MAX_BYTES = 50 * 1024 * 1024
const fmt = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

type Phase = 'idle' | 'uploading' | 'processing' | 'done' | 'error'

interface Props {
  initialFile?: File | null
  onClose: () => void
  onUploaded: (doc: Document) => void
}

const UploadModal = ({ initialFile = null, onClose, onUploaded }: Props) => {
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [percent, setPercent] = useState(0)
  const [problem, setProblem] = useState<string | null>(null) // validation or server error
  const [result, setResult] = useState<Document | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)

  const busy = phase === 'uploading' || phase === 'processing'

  const pick = (f: File | undefined | null) => {
    if (!f) return
    setResult(null)
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) { setFile(null); return setProblem('Only PDF files are supported.') }
    if (f.size === 0) { setFile(null); return setProblem('That file is empty.') }
    if (f.size > MAX_BYTES) { setFile(null); return setProblem(`That file is ${fmt(f.size)}. The limit is 50 MB.`) }
    setProblem(null); setPhase('idle'); setFile(f)
  }

  useEffect(() => { if (initialFile) pick(initialFile) }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => abort.current?.abort(), [])

  const start = async () => {
    if (!file) return
    abort.current = new AbortController()
    setProblem(null); setPercent(0); setPhase('uploading')
    try {
      const r = await uploadPDF(file, {
        signal: abort.current.signal,
        onProgress: (p) => { setPercent(p); if (p >= 100) setPhase('processing') },
      })
      const doc: Document = { id: r.documentId, name: r.name, uploadedAt: new Date().toISOString(), totalPages: r.totalPages, chunksCount: r.chunksCount, isHRDocument: r.isHRDocument }
      setResult(doc); setPhase('done'); onUploaded(doc)
    } catch (err: any) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return
      setProblem(getErrorMessage(err, 'Upload failed.')); setPhase('error')
    }
  }

  const cancel = () => { abort.current?.abort(); onClose() }

  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]) }

  const footer = phase === 'done' ? (
    <button className="btn btn-primary" onClick={onClose}>Done</button>
  ) : busy ? (
    <button className="btn" onClick={cancel}>Cancel upload</button>
  ) : (
    <>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" onClick={start} disabled={!file}>{phase === 'error' ? 'Try again' : 'Upload & index'}</button>
    </>
  )

  return (
    <Modal title="Upload a PDF" onClose={onClose} footer={footer} dismissible={!busy}>
      {phase === 'done' && result ? (
        <div className="up-success">
          <div className="up-check">✓</div>
          <h4>Ready to chat</h4>
          <p><strong>{result.name}</strong></p>
          <p className="up-muted">{result.totalPages} pages · {result.chunksCount} searchable chunks. It's selected for your next question.</p>
        </div>
      ) : busy && file ? (
        <div className="up-progress">
          <FileCard file={file} />
          <div className="up-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase === 'uploading' ? percent : undefined}>
            <div className={`up-bar-fill ${phase === 'processing' ? 'indeterminate' : ''}`} style={phase === 'uploading' ? { width: `${percent}%` } : undefined} />
          </div>
          <p className="up-status">{phase === 'uploading' ? `Uploading… ${percent}%` : 'Reading and indexing your document…'}</p>
          {phase === 'processing' && <p className="up-muted">Large PDFs can take a few minutes. You can keep this window open.</p>}
        </div>
      ) : (
        <>
          <div
            className={`up-drop ${dragging ? 'over' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => !file && input.current?.click()}
            role="button" tabIndex={0} aria-label="Choose a PDF file"
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !file && input.current?.click()}
          >
            {file ? (
              <div className="up-file-row">
                <FileCard file={file} />
                <button className="up-remove" onClick={(e) => { e.stopPropagation(); setFile(null); setProblem(null) }} aria-label="Remove file">✕</button>
              </div>
            ) : (
              <>
                <div className="up-icon">⬆</div>
                <p className="up-title">Drag & drop a PDF here</p>
                <p className="up-muted">or <span className="up-link">browse your files</span> · up to 50 MB</p>
              </>
            )}
          </div>
          {problem && <p className="up-error" role="alert">{problem}</p>}
        </>
      )}
      <input ref={input} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </Modal>
  )
}

const FileCard = ({ file }: { file: File }) => (
  <div className="up-file">
    <div className="up-file-icon">PDF</div>
    <div className="up-file-meta"><span className="up-file-name">{file.name}</span><span className="up-muted">{fmt(file.size)}</span></div>
  </div>
)

export default UploadModal
