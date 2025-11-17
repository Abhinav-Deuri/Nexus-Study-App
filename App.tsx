
import React, { useState, useRef } from 'react';
import type { UploadedFile, ChatMessage, NexusMode } from './types';
import ChatInterface from './components/ChatInterface';
import { processQuery, generateSpeech } from './services/geminiService';
import { NexusIcon, UploadCloudIcon, DocumentIcon, SparklesIcon, TrashIcon, QuestionMarkCircleIcon, SearchIcon } from './components/Icons';
import FileUploader from './components/FileUploader';

// Audio Decoding Utilities
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const getApiErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    // Prefer specific messages from the service layer
    if (error.message.includes('safety settings')) {
      return error.message; // Use the detailed message from the service
    }
    if (error.message.includes('recitation')) {
      return error.message; // Use the detailed message from the service
    }
    if (error.message.includes('API key not valid')) {
      return 'There is an issue with the API key. Please ensure it is configured correctly.';
    }
    if (error.message.toLowerCase().includes('rate limit')) {
      return 'The service is currently busy. Please wait a moment and try again.';
    }
    // Generic network error
    if (error.message.includes('fetch')) {
      return 'Could not connect to the service. Please check your internet connection.';
    }
    // Return the message from the thrown error if it seems user-friendly enough
    return error.message;
  }
  return 'An unexpected error occurred. Please try again.';
};


function App() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mode, setMode] = useState<NexusMode>('standard');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const handleFileUpload = (files: FileList) => {
    if (files) {
      const newFiles: UploadedFile[] = Array.from(files).map((file: File) => ({
        file,
        id: `${file.name}-${Date.now()}`
      }));

      const hadFilesBefore = uploadedFiles.length > 0;

      setUploadedFiles(prev => [...prev, ...newFiles]);

      if (!hadFilesBefore && newFiles.length > 0) {
        setChatHistory([{
          id: 'nexus-intro',
          role: 'model',
          text: "Your files have been uploaded. Select a file from the sidebar to start working with it, or ask a general question about all your materials.",
          suggestions: ["Summarize all documents", "What are the key themes across my files?"]
        }]);
      }
    }
  };

  const handleFileSelect = (fileId: string | null) => {
      setSelectedFileId(fileId);
      setChatHistory([]); // Clear chat on context change
      if (fileId) {
          const selectedFile = uploadedFiles.find(f => f.id === fileId);
          if (selectedFile) {
            setChatHistory([{
                id: `nexus-context-${fileId}`,
                role: 'model',
                text: `I'm ready to discuss "${selectedFile.file.name}". What would you like to do?`,
                suggestions: [`Summarize this file`, `Create a quiz from this file`, `What are the key points?`]
            }]);
          }
      } else {
        setChatHistory([{
          id: 'nexus-general',
          role: 'model',
          text: "You're now in the general chat. Feel free to ask questions about any of your uploaded materials.",
          suggestions: ["Summarize all documents", "Compare and contrast the main ideas in my files."]
        }])
      }
  }

  const handleSendMessage = async (message: string) => {
    setIsLoading(true);
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', text: message };
    
    const updatedHistory = chatHistory.map(msg => ({ ...msg, suggestions: undefined }));

    const newChatHistory = [...updatedHistory, userMessage];
    setChatHistory(newChatHistory);
    
    try {
        const selectedFile = uploadedFiles.find(f => f.id === selectedFileId) || null;
        const { text, sources } = await processQuery(newChatHistory, uploadedFiles, selectedFile, mode);
        const modelMessage: ChatMessage = { id: `nexus-${Date.now()}`, role: 'model', text, sources };
        setChatHistory(prev => [...prev, modelMessage]);
    } catch (error) {
        console.error("API call failed:", error);
        const friendlyMessage = getApiErrorMessage(error);
        const errorMessage: ChatMessage = { id: `error-${Date.now()}`, role: 'model', text: `Sorry, I ran into an issue. ${friendlyMessage}` };
        setChatHistory(prev => [...prev, errorMessage]);
    } finally {
        setIsLoading(false);
    }
  };

  const handleSummarizeFile = async (fileId: string) => {
    const fileToSummarize = uploadedFiles.find(f => f.id === fileId);
    if (!fileToSummarize) return;

    setSelectedFileId(fileId);
    setChatHistory([]);
    handleSendMessage("Please provide a concise summary of this document.");
  };

  const handleCreateQuiz = async (fileId: string) => {
    const fileToQuiz = uploadedFiles.find(f => f.id === fileId);
    if (!fileToQuiz) return;

    setSelectedFileId(fileId);
    setChatHistory([]);
    handleSendMessage("Please create a quiz from this file.");
  };

  const handleRemoveFile = (fileId: string) => {
    if (selectedFileId === fileId) {
        handleFileSelect(null);
    }
    setUploadedFiles(prev => prev.filter(f => f.id !== fileId));
    if (uploadedFiles.length === 1) {
      setChatHistory([]);
    }
  };

  const handleCiteSource = async (messageId: string) => {
    const messageToCite = chatHistory.find(msg => msg.id === messageId);
    if (!messageToCite) return;

    setChatHistory(prev => prev.map(msg => 
        msg.id === messageId ? { ...msg, isCiting: true } : msg
    ));
    setIsLoading(true);

    const citationPrompt = `Please provide the specific source document and location (e.g., page number or section) for the following statement: "${messageToCite.text}"`;

    const historyForQuery: ChatMessage[] = [
        ...chatHistory.filter(m => m.id !== messageId), // Use history up to the message for context
        { id: `cite-req-${Date.now()}`, role: 'user', text: citationPrompt }
    ];

    try {
        const selectedFile = uploadedFiles.find(f => f.id === selectedFileId) || null;
        const { text: citationText } = await processQuery(historyForQuery, uploadedFiles, selectedFile, 'standard');
        
        setChatHistory(prev => prev.map(msg => 
            msg.id === messageId ? { ...msg, isCiting: false, citation: citationText } : msg
        ));
    } catch (error) {
        console.error("Citation API call failed:", error);
        const friendlyMessage = getApiErrorMessage(error);
        const citationErrorText = `Sorry, I was unable to find a citation due to an error. Details: ${friendlyMessage}`;
        setChatHistory(prev => prev.map(msg => 
            msg.id === messageId ? { ...msg, isCiting: false, citation: citationErrorText } : msg
        ));
    } finally {
        setIsLoading(false);
    }
  };

  const handleSummarizeContext = async () => {
    const prompt = selectedFileId
        ? "Please provide a concise summary of this document."
        : "Please provide a concise summary of our conversation up to this point.";
    await handleSendMessage(prompt);
  };

  const handleSpeak = async (text: string, messageId: string) => {
    if (speakingMessageId === messageId) {
        audioSourceRef.current?.stop();
        setSpeakingMessageId(null);
        return;
    }
    
    if (audioSourceRef.current) {
        audioSourceRef.current.stop();
    }
    
    setSpeakingMessageId(messageId);
    try {
        const base64Audio = await generateSpeech(text);
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        const audioBuffer = await decodeAudioData(decode(base64Audio), audioContextRef.current, 24000, 1);
        const source = audioContextRef.current.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContextRef.current.destination);
        source.onended = () => {
            setSpeakingMessageId(null);
            audioSourceRef.current = null;
        };
        source.start();
        audioSourceRef.current = source;
    } catch (error) {
        console.error("TTS generation failed:", error);
        const friendlyMessage = getApiErrorMessage(error);
        alert(`Could not generate audio: ${friendlyMessage}`);
        setSpeakingMessageId(null);
    }
  };

  const hasFiles = uploadedFiles.length > 0;
  const selectedFile = uploadedFiles.find(f => f.id === selectedFileId);
  
  const filteredFiles = uploadedFiles.filter(f =>
    f.file.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex h-screen bg-slate-900 text-gray-200 antialiased">
      <aside className="w-1/3 max-w-sm flex-shrink-0 bg-slate-800/50 p-6 border-r border-slate-700 flex flex-col">
        <div className="flex items-center space-x-3 mb-6 flex-shrink-0">
          <NexusIcon className="h-8 w-8 text-blue-400" />
          <h1 className="text-2xl font-bold text-white">Course Workspace</h1>
        </div>
        
        <div className="flex-shrink-0 mb-4">
            <FileUploader
              title="Course Materials"
              icon={<DocumentIcon className="h-6 w-6 text-blue-400" />}
              onFileUpload={handleFileUpload}
              uploadedFiles={uploadedFiles.map(f => f.file)}
              multiple={true}
              acceptedFileTypes="application/pdf,text/plain,.txt,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-2 -mr-2 flex flex-col">
            <h2 className="text-xs font-semibold uppercase text-slate-400 tracking-wider px-3 pt-2 mb-2">My Files</h2>
            <div className="relative mb-2 flex-shrink-0">
                <input
                    type="text"
                    placeholder="Search files..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-700/50 border border-slate-600 rounded-md py-2 pl-10 pr-4 text-sm text-gray-200 focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder-slate-400"
                />
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <SearchIcon className="h-5 w-5 text-slate-400" />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1">
                {filteredFiles.map(f => (
                    <div
                        key={f.id}
                        className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${selectedFileId === f.id ? 'bg-blue-600/30' : 'hover:bg-slate-700/50'}`}
                        onClick={() => handleFileSelect(f.id)}
                    >
                        <div className="flex items-center truncate">
                        <DocumentIcon className="h-5 w-5 text-slate-400 mr-3 flex-shrink-0" />
                        <span className="text-sm text-gray-300 truncate" title={f.file.name}>{f.file.name}</span>
                        </div>
                        <div className="flex items-center flex-shrink-0">
                        <button
                            onClick={(e) => { e.stopPropagation(); handleSummarizeFile(f.id); }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-slate-600/70 transition-opacity"
                            title="Summarize this file"
                        >
                            <SparklesIcon className="h-4 w-4 text-yellow-400" />
                        </button>
                        <button
                            onClick={(e) => { e.stopPropagation(); handleCreateQuiz(f.id); }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-slate-600/70 transition-opacity"
                            title="Create a quiz from this file"
                        >
                            <QuestionMarkCircleIcon className="h-4 w-4 text-cyan-400" />
                        </button>
                        <button
                            onClick={(e) => { e.stopPropagation(); handleRemoveFile(f.id); }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-slate-600/70 transition-opacity"
                            title="Remove this file"
                        >
                            <TrashIcon className="h-4 w-4 text-red-400" />
                        </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
        
        {selectedFileId && (
            <div className="flex-shrink-0 pt-4 mt-auto border-t border-slate-700">
                <button
                    onClick={() => handleFileSelect(null)}
                    className="w-full text-center py-2 px-4 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-md transition-colors text-sm"
                >
                    Switch to General Chat
                </button>
            </div>
        )}
      </aside>

      <main className="flex-1 flex flex-col">
        {hasFiles ? (
          <ChatInterface 
            messages={chatHistory} 
            onSendMessage={handleSendMessage}
            isLoading={isLoading}
            contextTitle={selectedFile ? `Chatting about: ${selectedFile.file.name}` : "General Chat"}
            onCiteRequest={handleCiteSource}
            onSummarize={handleSummarizeContext}
            mode={mode}
            onSetMode={setMode}
            onSpeak={handleSpeak}
            speakingMessageId={speakingMessageId}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="bg-slate-800/60 p-10 rounded-full border-2 border-slate-700 border-dashed mb-6">
              <UploadCloudIcon className="h-20 w-20 text-slate-500" />
            </div>
            <h2 className="text-3xl font-bold text-white">Welcome to your Workspace</h2>
            <p className="text-slate-400 mt-2 max-w-md">
              To get started, upload your course materials. You can ask questions, get summaries, and generate quizzes from your documents.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
