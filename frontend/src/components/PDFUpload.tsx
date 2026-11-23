import { useState, useRef, useEffect } from 'react'
import { uploadPDF, listDocuments, deleteDocument, scanLocalPDFs, processLocalPDF, LocalPDF } from '../services/api'
import { Document } from '../types/rag'
import './PDFUpload.css'

interface PDFUploadProps {
  onDocumentUploaded?: (document: Document) => void
  onDocumentSelected?: (documentIds: string[]) => void
  selectedDocuments?: string[]
}

const PDFUpload = ({ onDocumentUploaded, onDocumentSelected, selectedDocuments = [] }: PDFUploadProps) => {
  const [documents, setDocuments] = useState<Document[]>([])
  const [localPDFs, setLocalPDFs] = useState<LocalPDF[]>([])
  const [uploading, setUploading] = useState(false)
  const [processing, setProcessing] = useState<string | null>(null) // Track which local PDF is being processed
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showLocalPDFs, setShowLocalPDFs] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadDocuments = async () => {
    try {
      setLoading(true)
      setError(null)
      const docs = await listDocuments()
      setDocuments(docs)
    } catch (err: any) {
      console.error('Error loading documents:', err)
      // Don't show network errors - backend might not be running yet
      // Only show specific API errors
      const errorMessage = err.response?.data?.error || err.message
      if (errorMessage && 
          !errorMessage.includes('Network Error') && 
          !errorMessage.includes('Failed to fetch') &&
          !errorMessage.includes('NetworkError') &&
          !errorMessage.includes('ERR_CONNECTION_REFUSED')) {
        setError(errorMessage)
      } else {
        // Silently handle network errors - backend might not be running
        setError(null)
      }
    } finally {
      setLoading(false)
    }
  }

  const loadLocalPDFs = async () => {
    try {
      const pdfs = await scanLocalPDFs()
      setLocalPDFs(pdfs)
    } catch (err: any) {
      console.error('Error loading local PDFs:', err)
      // Silently fail - local PDFs are optional
    }
  }

  const handleProcessLocalPDF = async (filePath: string, fileName: string) => {
    setProcessing(filePath)
    setError(null)

    try {
      const result = await processLocalPDF(filePath)
      const newDoc: Document = {
        id: result.documentId,
        name: result.name,
        uploadedAt: new Date().toISOString(),
        totalPages: result.totalPages,
        chunksCount: result.chunksCount,
        isHRDocument: result.isHRDocument,
      }
      
      setDocuments(prev => [newDoc, ...prev])
      onDocumentUploaded?.(newDoc)
      
      // Automatically select the newly processed document
      if (onDocumentSelected) {
        const newSelected = [...selectedDocuments, newDoc.id]
        onDocumentSelected(newSelected)
      }
      
      // Reload local PDFs to update list
      await loadLocalPDFs()
    } catch (err: any) {
      console.error('Error processing local PDF:', err)
      // Clear processing state immediately on error
      setProcessing(null)
      
      // Check for network/server errors
      const errorMessage = err.response?.data?.error || err.message || 'Failed to process local PDF'
      if (errorMessage.includes('Network Error') || 
          errorMessage.includes('Failed to fetch') ||
          errorMessage.includes('NetworkError') ||
          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
          errorMessage.includes('No response from server')) {
        setError('No response from server. Please check if backend is running.')
      } else {
        setError(errorMessage)
      }
    }
  }

  // Load documents on mount
  useEffect(() => {
    loadDocuments()
    loadLocalPDFs()
  }, [])

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      setError('No file selected')
      return
    }

    // Validate file type
    if (file.type !== 'application/pdf') {
      setError('Please select a PDF file')
      return
    }

    // Validate file size (50MB limit for binary)
    const maxSize = 50 * 1024 * 1024 // 50MB
    if (file.size > maxSize) {
      setError(`File size (${(file.size / 1024 / 1024).toFixed(2)}MB) exceeds maximum allowed size of 50MB`)
      return
    }

    // Validate file is actually a File object
    if (!(file instanceof File)) {
      setError('Invalid file object')
      return
    }

    console.log('Uploading file:', {
      name: file.name,
      size: file.size,
      type: file.type,
      isFile: file instanceof File,
    })

    setUploading(true)
    setError(null)

    try {
      const result = await uploadPDF(file)
      const newDoc: Document = {
        id: result.documentId,
        name: result.name,
        uploadedAt: new Date().toISOString(),
        totalPages: result.totalPages,
        chunksCount: result.chunksCount,
        isHRDocument: result.isHRDocument,
      }
      
      setDocuments(prev => [newDoc, ...prev])
      onDocumentUploaded?.(newDoc)
      
      // Automatically select the newly uploaded document
      if (onDocumentSelected) {
        const newSelected = [...selectedDocuments, newDoc.id]
        onDocumentSelected(newSelected)
      }
      
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } catch (err: any) {
      console.error('Error uploading PDF:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to upload PDF'
      if (errorMessage.includes('Network Error') || errorMessage.includes('Failed to fetch')) {
        setError('Cannot connect to server. Please make sure the backend is running on port 8000.')
      } else if (errorMessage.includes('API_KEY')) {
        setError('Server configuration error. Please check backend API key setup.')
      } else {
        setError(errorMessage)
      }
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (documentId: string, event: React.MouseEvent) => {
    event.stopPropagation()
    if (!confirm('Are you sure you want to delete this document?')) return

    try {
      await deleteDocument(documentId)
      setDocuments(prev => prev.filter(doc => doc.id !== documentId))
    } catch (err: any) {
      setError(err.message || 'Failed to delete document')
    }
  }

  const handleDocumentToggle = (documentId: string) => {
    const newSelected = selectedDocuments.includes(documentId)
      ? selectedDocuments.filter(id => id !== documentId)
      : [...selectedDocuments, documentId]
    
    onDocumentSelected?.(newSelected)
  }

  return (
    <div className="pdf-upload-container">
      <div className="pdf-upload-header">
        <div className="header-title-section">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
            <polyline points="10 9 9 9 8 9"></polyline>
          </svg>
          <h3>PDF Documents</h3>
        </div>
        <div className="header-actions">
          <button
            className={`local-pdf-button ${showLocalPDFs ? 'active' : ''}`}
            onClick={() => {
              setShowLocalPDFs(!showLocalPDFs)
              if (!showLocalPDFs) {
                loadLocalPDFs()
              }
            }}
            title="Local PDFs"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
            </svg>
          </button>
          <button
            className="upload-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Upload PDF"
          >
            {uploading ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="spinning">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            )}
          </button>
        </div>
      </div>

      {showLocalPDFs && localPDFs.length > 0 && (
        <div className="local-pdfs-section">
          <div className="local-pdfs-header">
            <h4>Local PDF Files</h4>
          </div>
          <div className="local-pdfs-list">
            {localPDFs.map((pdf) => {
              const isProcessing = processing === pdf.path
              const isProcessed = documents.some(doc => doc.name === pdf.name)
              return (
                <div 
                  key={pdf.path} 
                  className={`local-pdf-item ${isProcessing ? 'processing' : ''} ${isProcessed ? 'processed' : ''}`}
                  onClick={() => !isProcessing && !isProcessed && handleProcessLocalPDF(pdf.path, pdf.name)}
                >
                  <div className="local-pdf-icon-wrapper">
                    {isProcessing ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="spinning">
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                      </svg>
                    ) : isProcessed ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                      </svg>
                    )}
                  </div>
                  <div className="local-pdf-details">
                    <div className="local-pdf-name">{pdf.name}</div>
                    <div className="local-pdf-meta">
                      {(pdf.size / 1024 / 1024).toFixed(2)} MB
                      {isProcessing ? (
                        <span className="processing-text">Processing...</span>
                      ) : isProcessed ? (
                        <span className="processed-text">Ready</span>
                      ) : null}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {showLocalPDFs && localPDFs.length === 0 && (
        <div className="local-pdfs-empty">
          <p>No PDF files found in <code>local-pdfs</code> directory.</p>
          <p className="local-pdfs-hint">Place PDF files in: <code>backend/local-pdfs/</code></p>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
      />

      {error && (
        <div className="error-message">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <div className="error-content">
            <span className="error-title">Error</span>
            <span className="error-text">{error}</span>
          </div>
        </div>
      )}

      {loading ? (
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Loading documents...</p>
        </div>
      ) : documents.length === 0 && !showLocalPDFs && !processing ? (
        <div className="empty-state">
          <div className="empty-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </div>
          <p className="empty-title">No documents uploaded yet</p>
          <p className="empty-description">Upload a PDF to start asking questions about your documents</p>
          <button
            className="empty-upload-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            Choose PDF File
          </button>
        </div>
      ) : documents.length > 0 ? (
        <div className="documents-list">
          {documents.map(doc => (
            <div
              key={doc.id}
              className={`document-item ${selectedDocuments.includes(doc.id) ? 'selected' : ''}`}
              onClick={() => handleDocumentToggle(doc.id)}
            >
              <div className="document-checkbox">
                <input
                  type="checkbox"
                  checked={selectedDocuments.includes(doc.id)}
                  onChange={() => handleDocumentToggle(doc.id)}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <div className="document-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14 2 14 8 20 8"></polyline>
                </svg>
              </div>
              <div className="document-info">
                <div className="document-name">
                  <span className="document-title">{doc.name}</span>
                  {doc.isHRDocument && (
                    <span className="hr-badge">HR</span>
                  )}
                </div>
                <div className="document-meta">
                  <span className="meta-item">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                    </svg>
                    {doc.totalPages} pages
                  </span>
                  <span className="meta-item">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="4 7 4 4 20 4 20 7"></polyline>
                      <line x1="9" y1="20" x2="15" y2="20"></line>
                      <line x1="12" y1="4" x2="12" y2="20"></line>
                    </svg>
                    {doc.chunksCount} chunks
                  </span>
                </div>
              </div>
              <button
                className="delete-button"
                onClick={(e) => handleDelete(doc.id, e)}
                title="Delete document"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default PDFUpload
