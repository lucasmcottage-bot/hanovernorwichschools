export type ThemeMode = 'light' | 'dark' | 'christmas' | 'halloween';
export type Complexity = 'simple' | 'normal' | 'detailed';

export interface Attachment {
  name: string;
  type: string;
  size: number;
  kind: 'image' | 'video' | 'pdf' | 'text' | 'csv' | 'docx' | 'other';
  data: string; // base64 (no prefix) for images/pdf; raw text for text/csv
  url?: string; // object URL for preview/playback (not persisted)
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: Attachment[];
  error?: string;
  model?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  theme: ThemeMode;
  complexity: Complexity;
}

export type AngleMode = 'deg' | 'rad';
