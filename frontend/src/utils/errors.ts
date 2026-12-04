// Turns axios/fetch/Error values into a short, user-facing sentence.
export const getErrorMessage = (err: unknown, fallback = 'Something went wrong. Please try again.'): string => {
  const e = err as any
  const status: number | undefined = e?.response?.status
  const server: string | undefined = e?.response?.data?.error
  const raw: string = server || e?.message || ''

  if (e?.code === 'ERR_NETWORK' || /Network Error|Failed to fetch|NetworkError|ERR_CONNECTION_REFUSED|No response from server/i.test(raw)) {
    return "Can't reach the server. Check that the backend is running."
  }
  if (e?.code === 'ECONNABORTED') return 'The request timed out. Please try again.'
  if (/API_KEY/i.test(raw)) return 'The server is missing its OpenAI API key. Check backend/.env.'
  if (status === 413) return 'That file is too large.'
  if (status === 429) return 'Too many requests. Please wait a moment and retry.'
  if (status && status >= 500) return server || 'The server hit an error. Please try again.'
  return raw || fallback
}
