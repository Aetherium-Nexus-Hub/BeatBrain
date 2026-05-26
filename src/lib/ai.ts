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

export const generateArrangement = async (
  genre: string, 
  tracks: { id: string; type: string }[],
  options: { targetDuration?: number; preferences?: string } = {}
): Promise<{
  sections: { name: string; start: number; duration: number }[];
  clips: { trackId: string; startTime: number; duration: number; notes?: MusicalPattern['notes'] }[];
}> => {
  const { targetDuration = 60, preferences = "" } = options;
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Arrange a ${genre} song using these tracks: ${JSON.stringify(tracks)}. 
    Define sections (Intro, Verse, Chorus, Outro) and place clips on these tracks. 
    Target song duration: ${targetDuration} seconds.
    Additional structural preferences: ${preferences}
    Return a JSON with 'sections' (name, start in seconds, duration) and 'clips' (trackId, startTime, duration, and optionally 'notes' for MIDI tracks).`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                start: { type: Type.NUMBER },
                duration: { type: Type.NUMBER }
              },
              required: ["name", "start", "duration"]
            }
          },
          clips: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                trackId: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                duration: { type: Type.NUMBER },
                notes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      note: { type: Type.STRING },
                      time: { type: Type.STRING },
                      duration: { type: Type.STRING }
                    }
                  }
                }
              },
              required: ["trackId", "startTime", "duration"]
            }
          }
        },
        required: ["sections", "clips"]
      }
    }
  });

  return JSON.parse(response.text || '{"sections":[], "clips":[]}');
};

export const generateEQSettings = async (trackName: string, trackType: string): Promise<{ low: number; mid: number; high: number }> => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Suggest EQ settings (gain in dB, range -12 to 6) for a ${trackType} track named "${trackName}" to make it sound professionally mixed. Provide values for 'low', 'mid', and 'high'. Return a JSON object.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          low: { type: Type.NUMBER },
          mid: { type: Type.NUMBER },
          high: { type: Type.NUMBER }
        },
        required: ["low", "mid", "high"]
      }
    }
  });

  return JSON.parse(response.text || '{"low":0, "mid":0, "high":0}');
};

export const generateDrumPattern = async (
  genre: string,
  complexity: 'simple' | 'moderate' | 'complex',
  tempo: number,
  type: 'loop' | 'fill' | 'variation'
): Promise<MusicalPattern> => {
  const response = await ai.models.generateContent({
    model: "gemini-flash-lite-latest",
    contents: `Generate a drum pattern for a ${genre} track.
    Complexity: ${complexity}.
    Type: ${type}.
    Target tempo: ${tempo} BPM.
    Return only a JSON object with a 'notes' array of drum hits (e.g., 'Kick', 'Snare', 'Hi-hat').
    Use Tone.js format for time (e.g., "0:0:0") and duration (e.g., "16n").`,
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

export interface ContinuationSuggestion {
  id: string;
  name: string;
  description: string;
  notes: { note: string; time: string; duration: string }[];
}

export interface ContinuationResponse {
  suggestions: ContinuationSuggestion[];
}

export const generateContinuation = async (
  snippetNotes: { note: string; time: string; duration: string }[],
  style: string,
  complexity: 'simple' | 'moderate' | 'complex',
  bpm: number,
  type: 'melody' | 'chords' | 'mixed',
  customPrompt?: string
): Promise<ContinuationResponse> => {
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: `You are a world-class AI music co-producer and MIDI assistant. 
Given a user-provided musical snippet (a list of MIDI notes/chords in Tone.js/MIDI format) and target parameters, generate exactly 3 unique, harmonically and rhythmically relevant continuation options.

These suggest different directions of how the music could carry on.
Each suggestion must start at time "0:0:0" relative to its own clip boundary (it will be placed on the timeline directly after the original clip) and should generally be 1 or 2 bars long (Tone.js format like "0:0:0" through "1:3:0", or up to "2:0:0" max).

Input parameters:
- User-provided Snippet Notes: ${JSON.stringify(snippetNotes)}
- Musical Style/Genre: ${style}
- Complexity: ${complexity} (Simple means sparse, pentatonic, solid rhythm. Moderate means standard hooks and counterpoint. Complex means rich syncopation, jazz/chromatic extensions, virtuosic pacing).
- Continuation Type: ${type} (Melody, Chords, or a mixed arrangement).
- BPM: ${bpm}
- Custom user request/vibe: ${customPrompt || "None. Resolve or continue the musical movement logically and creatively."}

Return a JSON object with a single 'suggestions' array containing exactly 3 distinct continuation alternatives (labeled with ids "A", "B", and "C"). 
Each suggestion must include:
- 'id': "A", "B", or "C"
- 'name': An elegant, descriptive title characterizing the continuation style.
- 'description': A short explanation of the harmonic/rhythmic relationship and direction this suggestion takes (e.g., "Resolves to the tonic C4 with high syncopation", "Rhythmic arpeggio building tension toward V chord").
- 'notes': An array of MIDI notes, each having:
  - 'note': e.g., "C4", "G4", "E4", "Bb4" (use appropriate chords like "C4","E4","G4" for chords type, or single pitches for melody)
  - 'time': Tone.js measure:beat:sixteenth note format (e.g., "0:0:0", "0:1:0", "0:2:0", "0:3:0n", "1:0:0"). Ensure the timing is precise and spans within 1-2 measures.
  - 'duration': Tone.js duration format (e.g., "4n", "8n", "16n", "2n", "1m").

Return ONLY JSON matching the requested structure.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                description: { type: Type.STRING },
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
              required: ["id", "name", "description", "notes"]
            }
          }
        },
        required: ["suggestions"]
      }
    }
  });

  try {
    return JSON.parse(response.text || '{"suggestions":[]}');
  } catch (error) {
    console.error("Failed to parse continuation suggestions:", error);
    return { suggestions: [] };
  }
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
