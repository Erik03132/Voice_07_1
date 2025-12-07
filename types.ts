export enum NoteType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
  FILE = 'FILE',
}

export interface Note {
  id: string;
  type: NoteType;
  title: string;
  content: string; // Text content or description
  fileUrl?: string; // For images/audio/files
  createdAt: number;
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface DialogSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  lastUpdated: number;
}

export interface GeminiConfig {
  temperature?: number;
  topK?: number;
  topP?: number;
  maxOutputTokens?: number;
}

export enum View {
  ASSISTANT = 'ASSISTANT',
  REGISTRY = 'REGISTRY',
  HISTORY = 'HISTORY',
}
