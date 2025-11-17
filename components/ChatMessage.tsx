
import React from 'react';
import type { ChatMessage as Message } from '../types';
import { NexusIcon, UserIcon, BookmarkIcon, SpeakerWaveIcon } from './Icons';

interface ChatMessageProps {
  message: Message;
  onCiteRequest?: (messageId: string) => void;
  onSpeak?: (text: string, id: string) => void;
  speakingMessageId?: string | null;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, onCiteRequest, onSpeak, speakingMessageId }) => {
  const isModel = message.role === 'model';
  const isSpeaking = speakingMessageId === message.id;

  if (isModel && message.text === '...') {
    return (
      <div className="flex items-start space-x-4 max-w-3xl">
        <div className="flex-shrink-0 h-10 w-10 bg-slate-700 rounded-full flex items-center justify-center">
            <NexusIcon className="h-6 w-6 text-blue-400" />
        </div>
        <div className="flex items-center space-x-1 pt-2">
            <div className="h-2 w-2 bg-blue-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
            <div className="h-2 w-2 bg-blue-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
            <div className="h-2 w-2 bg-blue-400 rounded-full animate-bounce"></div>
        </div>
      </div>
    );
  }

  // A simple markdown-like renderer
  const renderText = (text: string) => {
    return text.split('\n').map((line, index, array) => {
      let content = <>{line}</>;
      if (line.startsWith('* ')) {
        return <li key={index} className="ml-6 list-disc">{line.substring(2)}</li>;
      }
      if (line.startsWith('### ')) {
        return <h3 key={index} className="text-lg font-semibold mt-2">{line.substring(4)}</h3>;
      }
      if (line.startsWith('## ')) {
        return <h2 key={index} className="text-xl font-bold mt-3">{line.substring(3)}</h2>;
      }
      if (line.startsWith('# ')) {
        return <h1 key={index} className="text-2xl font-extrabold mt-4">{line.substring(2)}</h1>;
      }
      // Add a line break for empty lines unless it's the last line
      if (line.trim() === '' && index < array.length - 1) {
        return <br key={index} />;
      }
      return <p key={index}>{content}</p>;
    });
  };

  return (
    <div className={`flex items-start space-x-4 max-w-3xl ${!isModel && 'ml-auto flex-row-reverse space-x-reverse'}`}>
      <div className={`flex-shrink-0 h-10 w-10 rounded-full flex items-center justify-center ${isModel ? 'bg-slate-700' : 'bg-indigo-500'}`}>
        {isModel ? <NexusIcon className="h-6 w-6 text-blue-400" /> : <UserIcon className="h-6 w-6 text-white" />}
      </div>
      <div className="flex items-center group min-w-0">
        <div className={`p-4 rounded-lg prose prose-invert prose-p:my-1 prose-li:my-0.5 max-w-full ${isModel ? 'bg-slate-800' : 'bg-indigo-600 text-white'}`}>
            <div>{renderText(message.text)}</div>

            {message.isCiting && (
                <div className="mt-4 pt-3 border-t border-slate-600">
                    <p className="text-sm text-slate-400 italic">Finding citation...</p>
                </div>
            )}
            {message.citation && (
                <div className="mt-4 pt-3 border-t border-slate-600">
                     <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Source Citation</h4>
                     <div className="text-sm text-slate-300 prose prose-invert prose-sm max-w-none">
                        {renderText(message.citation)}
                     </div>
                </div>
            )}

            {message.sources && message.sources.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-700">
                    <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Sources</h4>
                    <div className="space-y-2">
                        {message.sources.map((source, index) => (
                            <a 
                                key={index} 
                                href={source.uri} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="block text-sm text-blue-400 hover:underline truncate"
                            >
                                {index + 1}. {source.title}
                            </a>
                        ))}
                    </div>
                </div>
            )}
        </div>
        {isModel && message.text !== '...' && (
            <div className="flex-shrink-0 self-start ml-2 flex flex-col space-y-1">
                {onCiteRequest && !message.citation && !message.isCiting && (
                    <button
                        onClick={() => onCiteRequest(message.id)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-slate-600/70 transition-opacity"
                        title="Cite sources for this statement"
                    >
                        <BookmarkIcon className="h-4 w-4 text-slate-400" />
                    </button>
                )}
                {onSpeak && (
                     <button
                        onClick={() => onSpeak(message.text, message.id)}
                        className={`p-1.5 rounded-md hover:bg-slate-600/70 transition-opacity ${isSpeaking ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                        title={isSpeaking ? "Stop speaking" : "Read this aloud"}
                     >
                         <SpeakerWaveIcon className={`h-4 w-4 ${isSpeaking ? 'text-blue-400 animate-pulse' : 'text-slate-400'}`} />
                     </button>
                )}
            </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;