import { Session, Message, RAGContext } from '../types/rag';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import path from 'path';
import OpenAI from 'openai';
import { env } from '../config/env';

const openai = new OpenAI({
  apiKey: env.API_KEY,
});

const SESSIONS_DIR = path.join(process.cwd(), 'sessions');

// Ensure sessions directory exists
async function ensureSessionsDir() {
  try {
    await fs.access(SESSIONS_DIR);
  } catch {
    await fs.mkdir(SESSIONS_DIR, { recursive: true });
  }
}

export class MemoryService {
  /**
   * Create a new session
   */
  async createSession(title?: string, documentIds: string[] = []): Promise<Session> {
    await ensureSessionsDir();
    
    const session: Session = {
      id: uuidv4(),
      title: title || 'New Session',
      messages: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      documentIds,
    };

    await this.saveSession(session);
    return session;
  }

  /**
   * Get a session by ID
   */
  async getSession(sessionId: string): Promise<Session | null> {
    try {
      await ensureSessionsDir();
      const sessionPath = path.join(SESSIONS_DIR, `${sessionId}.json`);
      const data = await fs.readFile(sessionPath, 'utf-8');
      const session = JSON.parse(data);
      
      // Convert date strings back to Date objects
      session.createdAt = new Date(session.createdAt);
      session.updatedAt = new Date(session.updatedAt);
      session.messages = session.messages.map((msg: any) => ({
        ...msg,
        timestamp: new Date(msg.timestamp),
      }));
      
      return session;
    } catch (error) {
      console.error(`Error loading session ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * Save a session
   */
  async saveSession(session: Session): Promise<void> {
    await ensureSessionsDir();
    const sessionPath = path.join(SESSIONS_DIR, `${session.id}.json`);
    await fs.writeFile(sessionPath, JSON.stringify(session, null, 2));
  }

  /**
   * Add a message to a session
   */
  async addMessage(sessionId: string, message: Message): Promise<Session> {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    session.messages.push(message);
    session.updatedAt = new Date();
    
    // Generate summary if conversation is getting long
    if (session.messages.length > 10 && !session.summary) {
      session.summary = await this.generateSummary(session);
    }

    await this.saveSession(session);
    return session;
  }

  /**
   * Get conversation history for context
   */
  async getConversationHistory(sessionId: string, maxMessages: number = 5): Promise<Message[]> {
    const session = await this.getSession(sessionId);
    if (!session) return [];

    // Get last N messages
    return session.messages.slice(-maxMessages);
  }

  /**
   * Generate a summary of the conversation
   */
  async generateSummary(session: Session): Promise<string> {
    if (session.messages.length === 0) return '';

    try {
      const conversationText = session.messages
        .map(msg => `${msg.role}: ${msg.content}`)
        .join('\n');

      const prompt = `Summarize the following conversation in 2-3 sentences, focusing on key topics and questions discussed:

${conversationText}

Summary:`;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are a conversation summarizer. Provide concise summaries.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 150,
      });

      return response.choices[0]?.message?.content || '';
    } catch (error) {
      console.error('Error generating summary:', error);
      return '';
    }
  }

  /**
   * List all sessions
   */
  async listSessions(): Promise<Session[]> {
    try {
      await ensureSessionsDir();
      const files = await fs.readdir(SESSIONS_DIR);
      const jsonFiles = files.filter(f => f.endsWith('.json'));

      const sessions: Session[] = [];
      for (const file of jsonFiles) {
        const sessionId = file.replace('.json', '');
        const session = await this.getSession(sessionId);
        if (session) {
          sessions.push(session);
        }
      }

      // Sort by updatedAt, most recent first
      return sessions.sort((a, b) => 
        b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    } catch (error) {
      console.error('Error listing sessions:', error);
      return [];
    }
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId: string): Promise<boolean> {
    try {
      const sessionPath = path.join(SESSIONS_DIR, `${sessionId}.json`);
      await fs.unlink(sessionPath);
      return true;
    } catch (error) {
      console.error(`Error deleting session ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Build context from previous sessions (memory retrieval)
   */
  async buildContextFromMemory(
    currentQuery: string,
    currentSessionId: string,
    documentIds: string[]
  ): Promise<string> {
    try {
      const allSessions = await this.listSessions();
      
      // Filter sessions that use the same documents
      const relevantSessions = allSessions.filter(session =>
        session.id !== currentSessionId &&
        session.documentIds.some(id => documentIds.includes(id)) &&
        session.messages.length > 0
      );

      if (relevantSessions.length === 0) return '';

      // Extract relevant information from previous sessions
      const contextParts: string[] = [];
      
      for (const session of relevantSessions.slice(0, 5)) { // Limit to 5 previous sessions
        if (session.summary) {
          contextParts.push(`Previous session: ${session.summary}`);
        } else {
          // Use last few messages as context
          const recentMessages = session.messages.slice(-3);
          const context = recentMessages
            .map(msg => `${msg.role}: ${msg.content.substring(0, 200)}`)
            .join('\n');
          contextParts.push(`Previous session context:\n${context}`);
        }
      }

      return contextParts.join('\n\n');
    } catch (error) {
      console.error('Error building context from memory:', error);
      return '';
    }
  }
}

export const memoryService = new MemoryService();
