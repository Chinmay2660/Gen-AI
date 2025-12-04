export const AVAILABLE_MODELS = [
  'gpt-4o',
  'gpt-4-turbo',
  'gpt-3.5-turbo',
  'gpt-4',
  'gpt-4o-mini'
] as const;

export const GENERATION_METHODS = {
  GENERATE: ['generateText', 'generateObject'] as const,
  STREAM: ['streamText', 'streamObject'] as const,
  ALL: ['generateText', 'generateObject', 'streamText', 'streamObject'] as const,
} as const;

export const DEFAULT_PORT = 8000;
export const DEFAULT_NODE_ENV = 'development';

