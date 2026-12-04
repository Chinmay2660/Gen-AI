import Modal from './Modal'
import { Document } from '../types/rag'

interface Props { doc: Document; selected: boolean; onToggle: () => void; onDelete: () => void; onClose: () => void }

const DocumentInfoModal = ({ doc, selected, onToggle, onDelete, onClose }: Props) => (
  <Modal
    title="Document details" onClose={onClose}
    footer={<>
      <button className="btn btn-danger" onClick={onDelete}>Delete</button>
      <button className="btn" onClick={onToggle}>{selected ? 'Stop using in chat' : 'Use in chat'}</button>
    </>}
  >
    <div className="docinfo">
      <div className="docinfo-name">{doc.name}</div>
      <dl>
        <dt>Pages</dt><dd>{doc.totalPages}</dd>
        <dt>Chunks</dt><dd>{doc.chunksCount}</dd>
        <dt>Uploaded</dt><dd>{new Date(doc.uploadedAt).toLocaleString()}</dd>
        <dt>Status</dt><dd>{selected ? 'Active in current chat' : 'Not in use'}</dd>
        <dt>ID</dt><dd className="docinfo-id">{doc.id}</dd>
      </dl>
    </div>
  </Modal>
)
export default DocumentInfoModal
