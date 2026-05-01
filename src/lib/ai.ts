import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export interface MusicalPattern {
  notes: { note: string; time: string; duration: string }[];
}

export const generatePattern = async (genre: string, mood: string): Promise<MusicalPattern> => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Generate a short MIDI pattern for a ${genre} track with a ${mood} mood. Return only a JSON object with a 'notes' array. Each note should have 'note' (e.g. "C4"), 'time' (Tone.js time format like "0:0:0"), and 'duration' (like "8n").`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          notes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                note: { type: Type.STRING },
                time: { type: Type.STRING },
                duration: { type: Type.STRING }
              },
              required: ["note", "time", "duration"]
            }
          }
        },
        required: ["notes"]
      }
    }
  });

  return JSON.parse(response.text || '{"notes":[]}');
};

export const generateClip = async (prompt: string): Promise<{ audioUrl: string; lyrics?: string }> => {
  // Use Lyria for full music generation
  const response = await ai.models.generateContentStream({
    model: "lyria-3-clip-preview",
    contents: prompt,
  });

  let audioBase64 = "";
  let lyrics = "";
  let mimeType = "audio/wav";

  for await (const chunk of response) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (!audioBase64 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioBase64 += part.inlineData.data;
      }
      if (part.text && !lyrics) {
        lyrics = part.text;
      }
    }
  }

  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  const audioUrl = URL.createObjectURL(blob);

  return { audioUrl, lyrics };
};
