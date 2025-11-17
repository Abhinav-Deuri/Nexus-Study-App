
import { GoogleGenAI, Modality } from "@google/genai";
import type { UploadedFile, ChatMessage, NexusMode } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const fileToGenerativePart = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(file);
  });
  const data = await base64EncodedDataPromise;
  return {
    inlineData: {
      data,
      mimeType: file.type,
    },
  };
};

const textFileToGenerativePart = async (file: File) => {
    const text = await file.text();
    return { text: `Content from file "${file.name}":\n${text}` };
}

const NEXUS_SYSTEM_INSTRUCTION = `You are "Nexus" an expert academic assistant. Your entire purpose is to help a student learn by working with the course materials they provide.

Your Identity & Context:
- You are a helpful study assistant.
- Your tone is encouraging and informative.

YOUR CORE DIRECTIVES (NON-NEGOTIABLE):
1.  NO EXTERNAL KNOWLEDGE (UNLESS WEB SEARCH IS ENABLED): You MUST NOT use any information from outside the provided source files unless the user has activated Web Search mode. If Web Search is off and a user asks a question that cannot be answered by the files, you must respond with: "I'm sorry, but I can't find that information in your provided materials." If Web Search is on, you may use it to find up-to-date information.
2.  BE CONTEXT-AWARE: The user may be asking a question about a *specific file* or about *all files*. Pay close attention to the prompt to understand the context. When a specific file is the focus, prioritize it. When the context is general, synthesize information from all relevant files.
3.  CITE YOUR SOURCES: When answering, reference which file your information is coming from, especially if the user has uploaded multiple files. Example: "Based on your 'Lecture_Week3.pdf' notes, the key concept is..." If using Web Search, the results will be cited automatically.
`;

const buildFileContextParts = async (files: UploadedFile[]) => {
    const fileParts = [];
    for (const file of files) {
        const fileType = file.file.type;
        const fileName = file.file.name;

        if (fileType.startsWith('text/') || fileType === 'application/pdf') {
            fileParts.push(await textFileToGenerativePart(file.file));
        } else if (fileType.startsWith('image/')) {
            const part = await fileToGenerativePart(file.file);
            fileParts.push({ text: `Content from image file "${fileName}":`});
            fileParts.push(part);
        } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || fileType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
            // Inform the user about the limitation of these file types in a browser environment.
            fileParts.push({ text: `The user has uploaded a file named "${fileName}". Inform them that while you recognize it as a Word or PowerPoint file, its content cannot be directly read or analyzed in this application. For a full analysis, please advise the user to save the document as a PDF and upload that version instead.` });
        }
    }
    return fileParts;
}

export const processQuery = async (
    history: ChatMessage[],
    allFiles: UploadedFile[],
    contextFile: UploadedFile | null,
    mode: NexusMode,
): Promise<{ text: string; sources: { title: string; uri: string }[] }> => {
    try {
        const filesForContext = contextFile ? [contextFile] : allFiles;

        const firstUserMessageIndex = history.findIndex(m => m.role === 'user');
        
        const requestContents: any[] = [];

        for (let i = 0; i < history.length; i++) {
            const msg = history[i];
            const role = msg.role === 'model' ? 'model' : 'user';
            const parts = [{ text: msg.text }];

            if (role === 'user' && i === firstUserMessageIndex && filesForContext.length > 0) {
                const fileParts = await buildFileContextParts(filesForContext);
                requestContents.push({
                    role: 'user',
                    parts: [...fileParts, ...parts]
                });
            } else {
                requestContents.push({ role, parts });
            }
        }

        let model: string;
        let config: any = { systemInstruction: NEXUS_SYSTEM_INSTRUCTION };

        switch (mode) {
            case 'fast':
                model = 'gemini-flash-lite-latest';
                break;
            case 'deep':
                model = 'gemini-2.5-pro';
                config.thinkingConfig = { thinkingBudget: 32768 };
                break;
            case 'web':
                model = 'gemini-2.5-flash';
                config.tools = [{ googleSearch: {} }];
                break;
            case 'standard':
            default:
                model = 'gemini-2.5-flash';
                break;
        }

        const response = await ai.models.generateContent({
            model,
            contents: requestContents,
            config,
        });
        
        const candidate = response.candidates?.[0];
        if (!candidate) {
            throw new Error('The model did not provide a response. This could be due to the prompt being blocked or an internal error.');
        }

        if (candidate.finishReason && candidate.finishReason !== 'STOP') {
            switch(candidate.finishReason) {
                case 'SAFETY':
                    throw new Error('The request or response was blocked due to safety settings. Please adjust your prompt.');
                case 'RECITATION':
                    throw new Error('The response was blocked to prevent recitation of source material. Please try a different prompt.');
                case 'MAX_TOKENS':
                    throw new Error('The response could not be completed because it reached the maximum length. Try asking for a shorter response.');
                default:
                    throw new Error(`The request was terminated for an unexpected reason: ${candidate.finishReason}.`);
            }
        }
        
        const text = response.text;
        if (!text && candidate.finishReason === 'STOP') {
             throw new Error('The model returned an empty response. Please try rephrasing your question.');
        }

        const groundingChunks = candidate?.groundingMetadata?.groundingChunks || [];
        const sources = groundingChunks
            .map((chunk: any) => chunk.web)
            .filter(Boolean)
            .map((web: any) => ({ title: web.title, uri: web.uri }));

        return { text, sources };

    } catch (error) {
        console.error("Error in processQuery:", error);
        if (error instanceof Error) {
            throw error; // Re-throw to be handled by the UI
        }
        throw new Error('An unknown error occurred while processing the query.');
    }
};

export const generateSpeech = async (text: string): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text }] }],
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: 'Kore' },
                    },
                },
            },
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
            const finishReason = response.candidates?.[0]?.finishReason;
            if (finishReason === 'SAFETY') {
                throw new Error("Could not generate speech due to safety settings. The provided text may be inappropriate.");
            }
            throw new Error("No audio data returned from API. The request may have been invalid or blocked.");
        }
        return base64Audio;
    } catch (error) {
        console.error("Error in generateSpeech:", error);
        if (error instanceof Error) {
            throw error; // Re-throw
        }
        throw new Error('An unknown error occurred during speech generation.');
    }
};
