import { GoogleGenAI, Modality, Type, LiveServerMessage } from '@google/genai';
import { Note, NoteType } from '../types';

// NOTE: This uses the API Key from the environment.
const apiKey = process.env.API_KEY || ''; 
const ai = new GoogleGenAI({ apiKey });

// --- Audio Helper Functions (Encoding/Decoding) ---

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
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

function createBlob(data: Float32Array): { data: string; mimeType: string } {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

// --- Live API Class ---

export class LiveClient {
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private inputNode: ScriptProcessorNode | null = null;
  private outputNode: GainNode | null = null;
  private stream: MediaStream | null = null;
  private nextStartTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private session: any = null; 
  
  // Transcription State
  private currentInputText = "";
  private currentOutputText = "";

  // Callbacks
  public onMessageUpdate: ((role: 'user' | 'model', text: string, isFinal: boolean) => void) | null = null;
  public onResponsePlaying: ((isPlaying: boolean) => void) | null = null;
  public onVolumeUpdate: ((level: number) => void) | null = null;

  async connect() {
    this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    this.outputNode = this.outputAudioContext.createGain();
    this.outputNode.connect(this.outputAudioContext.destination);

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const sessionPromise = ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-09-2025',
      callbacks: {
        onopen: () => {
          console.log('Live Session Opened');
          this.startAudioInput(sessionPromise);
        },
        onmessage: async (message: LiveServerMessage) => {
          this.handleMessage(message);
        },
        onclose: () => {
          console.log('Live Session Closed');
        },
        onerror: (err) => {
          console.error('Live Session Error', err);
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }, 
        },
        systemInstruction: "You are Nova, a helpful, concise, and soft-spoken AI assistant. Keep your responses short and friendly.",
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      }
    });

    this.session = await sessionPromise;
  }

  private startAudioInput(sessionPromise: Promise<any>) {
    if (!this.inputAudioContext || !this.stream) return;

    const source = this.inputAudioContext.createMediaStreamSource(this.stream);
    this.inputNode = this.inputAudioContext.createScriptProcessor(4096, 1, 1);
    
    this.inputNode.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Calculate Volume (RMS)
      if (this.onVolumeUpdate) {
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
            sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / inputData.length);
        this.onVolumeUpdate(rms);
      }

      const pcmBlob = createBlob(inputData);
      sessionPromise.then(session => {
         session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    source.connect(this.inputNode);
    this.inputNode.connect(this.inputAudioContext.destination);
  }

  private async handleMessage(message: LiveServerMessage) {
    // 1. Handle Audio Output
    const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
    if (base64Audio && this.outputAudioContext && this.outputNode) {
        if (this.onResponsePlaying) this.onResponsePlaying(true);
        
        this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
        const audioBuffer = await decodeAudioData(
            decode(base64Audio),
            this.outputAudioContext,
            24000,
            1
        );
        
        const source = this.outputAudioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.outputNode);
        source.addEventListener('ended', () => {
            this.sources.delete(source);
            if (this.sources.size === 0 && this.onResponsePlaying) {
                this.onResponsePlaying(false);
            }
        });
        
        source.start(this.nextStartTime);
        this.nextStartTime += audioBuffer.duration;
        this.sources.add(source);
    }

    // 2. Handle Interruption
    if (message.serverContent?.interrupted) {
        this.sources.forEach(s => s.stop());
        this.sources.clear();
        this.nextStartTime = 0;
        if (this.onResponsePlaying) this.onResponsePlaying(false);
        this.currentOutputText = ""; // Clear buffer on interrupt
    }

    // 3. Handle Input Transcription (User)
    if (message.serverContent?.inputTranscription?.text) {
        this.currentInputText += message.serverContent.inputTranscription.text;
        // If user is speaking, reset model buffer if needed, though usually handled by interruption
        if (this.onMessageUpdate) {
            this.onMessageUpdate('user', this.currentInputText, false);
        }
    }

    // 4. Handle Output Transcription (Model)
    if (message.serverContent?.outputTranscription?.text) {
        // If model starts speaking, assume user turn is complete
        if (this.currentInputText.length > 0 && this.onMessageUpdate) {
            this.onMessageUpdate('user', this.currentInputText, true);
            this.currentInputText = "";
        }

        this.currentOutputText += message.serverContent.outputTranscription.text;
        if (this.onMessageUpdate) {
            this.onMessageUpdate('model', this.currentOutputText, false);
        }
    }

    // 5. Handle Turn Complete (Model)
    if (message.serverContent?.turnComplete) {
         if (this.currentOutputText.length > 0 && this.onMessageUpdate) {
             this.onMessageUpdate('model', this.currentOutputText, true);
             this.currentOutputText = "";
         }
         // Ensure user text is flushed if pending
         if (this.currentInputText.length > 0 && this.onMessageUpdate) {
             this.onMessageUpdate('user', this.currentInputText, true);
             this.currentInputText = "";
         }
    }
  }

  async disconnect() {
    this.sources.forEach(s => s.stop());
    this.inputNode?.disconnect();
    this.inputAudioContext?.close();
    this.outputAudioContext?.close();
    this.stream?.getTracks().forEach(t => t.stop());
    if (this.onVolumeUpdate) this.onVolumeUpdate(0);
    
    // Flush any remaining text as final
    if (this.currentInputText && this.onMessageUpdate) this.onMessageUpdate('user', this.currentInputText, true);
    if (this.currentOutputText && this.onMessageUpdate) this.onMessageUpdate('model', this.currentOutputText, true);
  }
}

// --- Transcription Service (Gemini Flash) ---

export const transcribeAudio = async (audioBase64: string, mimeType: string = 'audio/mp3'): Promise<string> => {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
        parts: [
            { inlineData: { mimeType: mimeType, data: audioBase64 } },
            { text: "Transcribe this audio exactly as spoken." }
        ]
    }
  });
  return response.text || "Transcription failed.";
};

// --- Search Grounding Service (Gemini Flash) ---

export const searchGrounding = async (query: string): Promise<{text: string, sources: any[]}> => {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: query,
    config: {
        tools: [{ googleSearch: {} }]
    }
  });
  
  const text = response.text || "No results found.";
  const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  
  return { text, sources };
};

// --- Note Generation/Summary ---

export const generateNoteTitle = async (content: string): Promise<string> => {
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Generate a very short (3-5 words) title for this note: ${content}`
    });
    return response.text.trim().replace(/"/g, '');
}

// --- Text Analysis (For Voice Notes & Text Notes) ---

export const analyzeText = async (text: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Analyze this note. Summarize the main points and extract any action items or key dates. Output in a clear format. Text: "${text}"`
    });
    return response.text;
  } catch (e) {
    console.error("Text analysis failed", e);
    return "Unable to analyze text.";
  }
};

// --- File Analysis (Read/Summarize) ---

export const analyzeFile = async (fileDataUrl: string): Promise<string> => {
  try {
    const matches = fileDataUrl.match(/^data:(.+);base64,(.+)$/);
    if (!matches) throw new Error("Invalid file format");
    const mimeType = matches[1];
    const base64Data = matches[2];

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          { inlineData: { mimeType, data: base64Data } },
          { text: "Analyze this file. If it's text, provide a summary and key takeaways. If it's an image, describe it in detail. Format the output clearly with bullet points if possible." }
        ]
      }
    });
    return response.text;
  } catch (e) {
    console.error("Analysis failed", e);
    return "Unable to analyze this file type with AI. Please try downloading it to view.";
  }
};