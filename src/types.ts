export type ThemeMode = 'auto' | 'light' | 'dark' | 'christmas' | 'halloween' | 'ocean' | 'rose' | 'midnight' | 'forest' | 'sunset' | 'aurora' | 'alpine' | 'sakura' | 'desert' | 'rain' | 'autumn' | 'deepsea' | 'volcano' | 'galaxy' | 'saturn' | 'lunar' | 'nebula' | 'cyberpunk' | 'matrix' | 'blueprint' | 'retro' | 'paper' | 'coffee' | 'glass' | 'obsidian' | 'thunderstorm' | 'eclipse';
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
  aiTitle?: boolean;
  aiTitleMessageCount?: number;
  titlePending?: boolean;
  pinned?: boolean;
  folder?: string;
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  layout?: 'auto' | 'phone' | 'laptop';
  folders?: string[];
  theme: ThemeMode;
  complexity: Complexity;
  fontFamily: 'system' | 'inter' | 'mono';
  fontSize: 'small' | 'medium' | 'large';
  boldText: boolean;
  textColor: string;
  accentColor: string;
  animations: boolean;
  vibration: boolean;
}

export type AngleMode = 'deg' | 'rad';
