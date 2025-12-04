import { useState, useRef, useEffect } from 'react'
import { Model } from '../types'
import './ModelSelector.css'

interface ModelSelectorProps {
  selectedModel: Model
  availableModels: Model[]
  onModelChange: (model: Model) => void
}

const ModelSelector = ({ selectedModel, availableModels, onModelChange }: ModelSelectorProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  return (
    <div className="model-selector" ref={dropdownRef}>
      <button
        className="model-selector-button"
        onClick={() => setIsOpen(!isOpen)}
        title="Select AI Model"
      >
        <span className="model-selector-icon">🤖</span>
        <span className="model-selector-label">{selectedModel}</span>
        <span className="model-selector-arrow">{isOpen ? '▲' : '▼'}</span>
      </button>
      {isOpen && (
        <div className="model-selector-menu">
          {availableModels.map((model) => (
            <button
              key={model}
              className={`model-selector-item ${selectedModel === model ? 'active' : ''}`}
              onClick={() => {
                onModelChange(model)
                setIsOpen(false)
              }}
            >
              <span className="model-item-name">{model}</span>
              {selectedModel === model && <span className="model-item-check">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default ModelSelector

