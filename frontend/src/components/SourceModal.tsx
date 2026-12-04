import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Citation } from '../types/rag'
import { fetchDocumentFile } from '../services/api'

/** Shows the cited passage; "View in PDF" loads the original file and opens it at the cited page. */
const SourceModal = ({ citation, onClose }: { citation: Citation; onClose: () => void }) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl) }, [pdfUrl])

  const openPdf = async () => {
    if (!citation.documentId) return
    setLoading(true); setError(null)
    try { setPdfUrl(await fetchDocumentFile(citation.documentId)) }
    catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  return (
    <Modal
      title="Source" onClose={onClose} size={pdfUrl ? 'lg' : 'md'}
      footer={citation.documentId && !pdfUrl ? <button className="btn btn-primary" onClick={openPdf} disabled={loading}>{loading ? 'Loading…' : `View page ${citation.pageNumber} in PDF`}</button> : undefined}
    >
      <div className="source">
        <div className="source-meta">
          {citation.documentName && <strong>{citation.documentName}</strong>}
          <span>Page {citation.pageNumber}</span>
          {citation.section && <span>{citation.section}</span>}
          <span>{(citation.relevanceScore * 100).toFixed(0)}% relevant</span>
        </div>
        {error && <div className="gate-error" role="alert">{error}</div>}
        {pdfUrl
          ? <iframe className="source-pdf" title={`${citation.documentName || 'Document'} page ${citation.pageNumber}`} src={`${pdfUrl}#page=${citation.pageNumber}`} />
          : <blockquote className="source-text">{citation.content}</blockquote>}
      </div>
    </Modal>
  )
}
export default SourceModal
