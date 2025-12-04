export interface CodeBlock {
  language: string
  code: string
  startIndex: number
  endIndex: number
}

export interface ParsedContent {
  parts: Array<{ type: 'text' | 'code'; content: string; language?: string }>
}

// Helper function to detect if a string is valid JSON
const isValidJSON = (str: string): boolean => {
  try {
    const parsed = JSON.parse(str.trim())
    return typeof parsed === 'object' && parsed !== null
  } catch {
    return false
  }
}

// Helper function to find JSON blocks in text (handles multi-line)
const findJSONBlocks = (text: string): Array<{ start: number; end: number; content: string }> => {
  const blocks: Array<{ start: number; end: number; content: string }> = []
  
  // Look for JSON objects/arrays that span multiple lines
  // Pattern: starts with { or [ and ends with } or ]
  const jsonPattern = /(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\[[^\[\]]*(?:\[[^\[\]]*\][^\[\]]*)*\])/gs
  
  let match
  while ((match = jsonPattern.exec(text)) !== null) {
    const content = match[0]
    // Try to parse it - if it's valid JSON, add it
    if (isValidJSON(content)) {
      blocks.push({
        start: match.index,
        end: match.index + match[0].length,
        content: content.trim()
      })
    }
  }
  
  // Also check for well-formatted multi-line JSON (starts with { or [ on its own line)
  const lines = text.split('\n')
  let jsonStart = -1
  let jsonLines: string[] = []
  let braceCount = 0
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    
    // Check if line starts a JSON object/array
    if ((trimmed.startsWith('{') || trimmed.startsWith('[')) && jsonStart === -1) {
      jsonStart = i
      jsonLines = [line]
      braceCount = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length
      braceCount += (line.match(/\[/g) || []).length - (line.match(/\]/g) || []).length
    } else if (jsonStart !== -1) {
      jsonLines.push(line)
      braceCount += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length
      braceCount += (line.match(/\[/g) || []).length - (line.match(/\]/g) || []).length
      
      // If braces are balanced, we have a complete JSON block
      if (braceCount === 0) {
        const jsonContent = jsonLines.join('\n')
        if (isValidJSON(jsonContent)) {
          // Calculate actual start/end positions in original text
          const startPos = lines.slice(0, jsonStart).join('\n').length + (jsonStart > 0 ? 1 : 0)
          const endPos = startPos + jsonContent.length
          
          // Check if this block doesn't overlap with existing blocks
          const overlaps = blocks.some(b => 
            (startPos >= b.start && startPos < b.end) || 
            (endPos > b.start && endPos <= b.end) ||
            (startPos <= b.start && endPos >= b.end)
          )
          
          if (!overlaps) {
            blocks.push({ start: startPos, end: endPos, content: jsonContent.trim() })
          }
        }
        jsonStart = -1
        jsonLines = []
        braceCount = 0
      }
    }
  }
  
  // Sort blocks by start position
  blocks.sort((a, b) => a.start - b.start)
  
  return blocks
}

export const parseCodeBlocks = (content: string): ParsedContent => {
  const parts: Array<{ type: 'text' | 'code'; content: string; language?: string }> = []
  
  // First, parse markdown-style code blocks (```)
  const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g
  let lastIndex = 0
  let match
  const markdownBlocks: Array<{ start: number; end: number }> = []

  while ((match = codeBlockRegex.exec(content)) !== null) {
    markdownBlocks.push({ start: match.index, end: match.index + match[0].length })
    
    // Add text before code block
    if (match.index > lastIndex) {
      const textContent = content.substring(lastIndex, match.index)
      if (textContent.trim()) {
        parts.push({ type: 'text', content: textContent })
      }
    }

    // Add code block
    const language = match[1] || 'text'
    const code = match[2].trim()
    parts.push({ type: 'code', content: code, language })

    lastIndex = match.index + match[0].length
  }

  // Process remaining text for JSON blocks
  let remainingText = lastIndex < content.length ? content.substring(lastIndex) : ''
  
  // If no markdown blocks found, check if entire content is JSON
  if (parts.length === 0) {
    const trimmed = content.trim()
    if ((trimmed.startsWith('{') || trimmed.startsWith('[')) && isValidJSON(trimmed)) {
      parts.push({ type: 'code', content: trimmed, language: 'json' })
      return { parts }
    }
  }
  
  // Find JSON blocks in remaining text
  if (remainingText.trim()) {
    const jsonBlocks = findJSONBlocks(remainingText)
    let textIndex = 0
    
    for (const block of jsonBlocks) {
      // Add text before JSON block
      if (block.start > textIndex) {
        const textBefore = remainingText.substring(textIndex, block.start)
        if (textBefore.trim()) {
          parts.push({ type: 'text', content: textBefore })
        }
      }
      
      // Add JSON block as code
      parts.push({ type: 'code', content: block.content.trim(), language: 'json' })
      textIndex = block.end
    }
    
    // Add remaining text after last JSON block
    if (textIndex < remainingText.length) {
      const textAfter = remainingText.substring(textIndex)
      if (textAfter.trim()) {
        parts.push({ type: 'text', content: textAfter })
      }
    }
    
    // If no JSON blocks found, add all remaining text
    if (jsonBlocks.length === 0 && remainingText.trim()) {
      parts.push({ type: 'text', content: remainingText })
    }
  }

  // If still no parts, return entire content as text
  if (parts.length === 0) {
    parts.push({ type: 'text', content })
  }

  // Deduplicate parts - remove consecutive duplicate text parts
  const deduplicatedParts: Array<{ type: 'text' | 'code'; content: string; language?: string }> = []
  for (let i = 0; i < parts.length; i++) {
    const current = parts[i]
    const previous = deduplicatedParts[deduplicatedParts.length - 1]
    
    // If current is text and previous is also text with same content, skip it
    if (current.type === 'text' && previous && previous.type === 'text' && previous.content === current.content) {
      continue
    }
    
    deduplicatedParts.push(current)
  }

  return { parts: deduplicatedParts }
}

