
export interface UploadedFile {
  id: string;
  file: File;
}

export interface ChatMessage {
  id:string;
  role: 'user' | 'model';
  text: string;
  suggestions?: string[];
  sources?: { title: string; uri: string }[];
  citation?: string;
  isCiting?: boolean;
}

export type NexusMode = 'standard' | 'fast' | 'deep' | 'web';