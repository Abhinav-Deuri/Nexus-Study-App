import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage as Message, NexusMode } from '../types';
import ChatMessage from './ChatMessage';
import { PaperAirplaneIcon, BoltIcon, BrainIcon, GlobeAltIcon, SparklesIcon, DocumentTextIcon } from './Icons';

interface ChatInterfaceProps {
  messages: Message[];
  onSendMessage: (message: string) => void;
  isLoading: boolean;
  contextTitle?: string;
  onCiteRequest: (messageId: string) => void;
  onSummarize: () => void;
  mode: NexusMode;
  onSetMode: (mode: NexusMode) => void;
  onSpeak: (text: string, messageId: string) => void;
  speakingMessageId: string | null;
}

const modes: { id: NexusMode; name: string; icon: React.ReactNode; description: string }[] = [
    { id: 'standard', name: 'Standard', icon: <SparklesIcon className="h-5 w-5" />, description: 'Balanced performance for general tasks.' },
    { id: 'fast', name: 'Fast', icon: <BoltIcon className="h-5 w-5" />, description: 'Quickest response for simple queries.' },
    { id: 'deep', name: 'Deep Thought', icon: <BrainIcon className="h-5 w-5" />, description: 'Enhanced reasoning for complex questions.' },
    { id: 'web', name: 'Web Search', icon: <GlobeAltIcon className="h-5 w-5" />, description: 'Uses Google Search for up-to-date info.' },
];

const ChatInterface: React.FC<ChatInterfaceProps> = ({ 
    messages, onSendMessage, isLoading, contextTitle, onCiteRequest, mode, onSetMode, onSpeak, speakingMessageId, onSummarize 
}) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages]);

  const handleSend = () => {
    if (input.trim()) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    onSendMessage(suggestion);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const lastMessage = messages[messages.length - 1];
  const suggestions = lastMessage?.role === 'model' ? lastMessage.suggestions : [];

  return (
    <div className="flex flex-col h-full bg-slate-900">
      <div className="flex-shrink-0 bg-slate-800/50 border-b border-slate-700 px-6 py-3">
        <h2 className="text-lg font-semibold text-white truncate">{contextTitle}</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg) => (
          <ChatMessage 
            key={msg.id} 
            message={msg} 
            onCiteRequest={onCiteRequest} 
            onSpeak={onSpeak}
            speakingMessageId={speakingMessageId}
          />
        ))}
        {/* FIX: Use `messages` prop which is passed into this component instead of `chatHistory` which is not defined in this scope. */}
        {isLoading && messages.length > 0 && <ChatMessage message={{ id: 'loading', role: 'model', text: '...' }} />}
        <div ref={messagesEndRef} />
      </div>
      
      <div className="p-4 border-t border-slate-700 bg-slate-800/50">
        {suggestions && suggestions.length > 0 && !isLoading && (
            <div className="flex flex-wrap gap-2 mb-3">
                {suggestions.map((s, i) => (
                    <button 
                        key={i}
                        onClick={() => handleSuggestionClick(s)}
                        className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-sm text-slate-200 rounded-full transition-colors"
                    >
                        {s}
                    </button>
                ))}
            </div>
        )}
        {messages.length > 0 && (
            <div className="flex justify-end mb-2">
                <button
                    onClick={onSummarize}
                    disabled={isLoading}
                    className="flex items-center space-x-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-sm text-slate-200 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Summarize the current conversation or document"
                >
                    <DocumentTextIcon className="h-5 w-5" />
                    <span>Summarize</span>
                </button>
            </div>
        )}
        <div className="flex items-center justify-center space-x-1 sm:space-x-2 mb-3 px-2">
            {modes.map(m => (
                <button
                    key={m.id}
                    onClick={() => onSetMode(m.id)}
                    title={m.description}
                    className={`flex-1 flex items-center justify-center space-x-2 p-2 rounded-lg text-xs sm:text-sm transition-colors ${mode === m.id ? 'bg-blue-600/50 text-white' : 'bg-slate-700/50 hover:bg-slate-700 text-slate-300'}`}
                >
                    {m.icon}
                    <span className="hidden sm:inline">{m.name}</span>
                </button>
            ))}
        </div>
        <div className="relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question..."
            rows={1}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg py-3 pl-4 pr-14 text-gray-200 resize-none focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder-slate-400"
            disabled={isLoading}
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors"
          >
            <PaperAirplaneIcon className="h-5 w-5 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatInterface;