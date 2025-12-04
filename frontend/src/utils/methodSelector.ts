// Smart method selection based on prompt content
// Only uses streaming methods: streamText or streamObject
export const selectMethod = (prompt: string): 'streamText' | 'streamObject' => {
  const lowerPrompt = prompt.toLowerCase()
  
  // Check if user wants structured data (recipe, list, JSON, etc.)
  const structuredKeywords = [
    'recipe', 'ingredients', 'steps', 'list', 'json', 'object', 
    'format', 'structure', 'schema', 'table', 'data', 'array'
  ]
  
  const wantsStructured = structuredKeywords.some(keyword => lowerPrompt.includes(keyword))
  
  // Decision logic - only streaming methods
  if (wantsStructured) {
    return 'streamObject' // Structured data with streaming
  } else {
    return 'streamText' // Default: streaming text
  }
}

