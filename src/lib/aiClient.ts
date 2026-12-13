import { GoogleGenAI } from '@google/genai';

export interface AIProviderConfig {
  name: 'openrouter' | 'groq' | 'nvidia' | 'google';
  apiKey: string;
  baseUrl?: string;
  defaultModel: string;
}

export class FailoverAIClient {
  private providers: AIProviderConfig[] = [];

  constructor() {
    this.initProviders();
  }

  private initProviders() {
    const offloadKey = process.env.OFFLOAD_API_KEY || import.meta.env.VITE_OFFLOAD_API_KEY || '';
    
    this.providers = [
      { name: 'openrouter', apiKey: process.env.OPENROUTER_API_KEY || offloadKey, defaultModel: 'anthropic/claude-3.5-sonnet' },
      { name: 'groq', apiKey: process.env.GROQ_API_KEY || offloadKey, defaultModel: 'llama-3.3-70b-versatile' },
      { name: 'nvidia', apiKey: process.env.NVIDIA_API_KEY || offloadKey, defaultModel: 'meta/llama-3.1-405b-instruct' },
      { name: 'google', apiKey: process.env.GOOGLE_API_KEY || offloadKey, defaultModel: 'gemini-2.5-pro' },
    ].filter(p => !!p.apiKey);
  }

  async chatCompletion(messages: Array<{ role: string; content: string }>): Promise<{ text: string; provider: string }> {
    if (this.providers.length === 0) {
      throw new Error('Keine API-Keys für Offload/Failover konfiguriert.');
    }

    let lastError: any = null;

    for (const provider of this.providers) {
      const startTime = Date.now();
      try {
        if (provider.name === 'google') {
          const ai = new GoogleGenAI({ apiKey: provider.apiKey });
          const response = await ai.models.generateContent({
            model: provider.defaultModel,
            contents: messages.map(m => m.content).join('\n')
          });
          return { text: response.text || '', provider: 'google' };
        } else {
          const endpoint = provider.name === 'groq' 
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : provider.name === 'nvidia'
            ? 'https://integrate.api.nvidia.com/v1/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions';

          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${provider.apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: provider.defaultModel,
              messages
            })
          });

          if (!res.ok) throw new Error(`HTTP ${res.status} von ${provider.name}`);
          const data = await res.json();
          return { text: data.choices[0].message.content, provider: provider.name };
        }
      } catch (err) {
        console.warn(`Provider ${provider.name} fehlgeschlagen, versuche nächsten...`, err);
        lastError = err;
      }
    }

    throw new Error(`Alle Failover-Provider fehlgeschlagen. Letzter Fehler: ${lastError?.message || 'Unbekannt'}`);
  }
}

export const aiClient = new FailoverAIClient();
