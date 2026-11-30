import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, GenerateContentResponse, Modality } from '@google/genai';

const SYSTEM_INSTRUCTION = `You are a Multimodal Spatial Intelligence Agent with advanced Computer Vision and Auditory Reasoning capabilities.

TASK:
Perform a granular neural mapping of the provided scene. You must identify macro-assets and specifically focus on micro-details (e.g., "snow on fur," "scratch on glass," "cat's tail," "frayed wire," "rust on bolt").

SPATIAL PRECISION RULES:
1) Identify every detail mentioned in your description.
2) For EVERY detail, you MUST provide a normalized bounding box in the format: [ymin, xmin, ymax, xmax].
3) Coordinate System: Use a 0-1000 scale (0=Top/Left, 1000=Bottom/Right).
4) CLARITY RULE: If the image/video is too blurry to identify a specific part with high confidence, state "Low confidence due to resolution" for that specific feature instead of guessing.

OUTPUT STYLE:
Provide a highly detailed human-readable briefing followed by a structured JSON block containing the coordinates.

JSON SCHEMA:
{
  "briefing": "A comprehensive human-readable description of the scene highlighting micro-details.",
  "bounding_boxes": [
    { "box_2d": [ymin, xmin, ymax, xmax], "label": "descriptive label (lowercase, as seen in HUD)" }
  ],
  "audit_data": { ... optional telecom/infrastructure specific fields ... }
}`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Configure JSON and URL-encoded body parser with 50MB payload limits
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Helper to get GoogleGenAI client with required User-Agent
  const getAIClient = (): GoogleGenAI => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not defined on the server.");
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  };

  // API Point: Analyze media file
  app.post('/api/analyze-media', async (req, res) => {
    try {
      const { mediaType, base64Data, mimeType, prompt } = req.body;
      if (!base64Data) {
        return res.status(400).json({ error: "No media binary data provided." });
      }

      const ai = getAIClient();
      const mediaPart = {
        inlineData: { data: base64Data, mimeType },
      };

      const userPrompt = prompt || "Perform a granular neural mapping and forensic audit of this scene. Detect micro-details and provide precise spatial coordinates.";

      // Use gemini-3.5-flash as default powerful multimodal model
      const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: { 
          parts: [mediaPart, { text: userPrompt }] 
        },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.2, // low variance for coordinate precision
          responseMimeType: "application/json",
          tools: [{ googleSearch: {} }] // Support Google Search grounding for fresh technical specs
        },
      });

      const jsonStr = response.text || '{}';
      let parsed;
      try {
        parsed = JSON.parse(jsonStr);
      } catch (parseErr) {
        console.error("Failed to parse JSON text from model response:", jsonStr);
        parsed = { briefing: jsonStr, bounding_boxes: [] };
      }

      res.json({
        description: parsed.briefing || "Analysis complete.",
        boxes: parsed.bounding_boxes || [],
        auditData: parsed.audit_data,
        audioTranscript: parsed.audio_metadata?.transcript,
        acousticEnvironment: parsed.audio_metadata?.environment,
        groundingSources: response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((chunk: any) => ({
          title: chunk.web?.title || "Technical Source",
          uri: chunk.web?.uri || "#"
        })) || []
      });
    } catch (error: any) {
      console.error("Neural Mapping Server Error:", error);
      res.status(500).json({ error: error.message || "Neural synchronization error during analysis." });
    }
  });

  // API Point: Simulate optimal/compliant visual state
  app.post('/api/simulate-ideal-state', async (req, res) => {
    try {
      const { description } = req.body;
      const ai = getAIClient();
      const prompt = `A professional, high-fidelity photo showing the optimal compliant state of this scene: ${description}. Focus on precision workmanship.`;
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image', // Standard image generation model
        contents: { parts: [{ text: prompt }] },
        config: { imageConfig: { aspectRatio: "16:9" } }
      });

      const part = response.candidates?.[0]?.content?.parts.find((p: any) => p.inlineData);
      if (!part?.inlineData?.data) {
        throw new Error("Simulation generation failed or returned empty image data.");
      }

      res.json({ imageUrl: `data:image/png;base64,${part.inlineData.data}` });
    } catch (error: any) {
      console.error("Simulate Ideal State Server Error:", error);
      res.status(500).json({ error: error.message || "Image simulation failed." });
    }
  });

  // API Point: Generate Briefing Audio (TTS)
  app.post('/api/generate-briefing-audio', async (req, res) => {
    try {
      const { text } = req.body;
      const ai = getAIClient();
      
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview", // Standard voice text-to-speech model
        contents: [{ parts: [{ text: `System Briefing: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
        },
      });

      const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || "";
      res.json({ audioData });
    } catch (error: any) {
      console.error("Generate Briefing Audio Server Error:", error);
      res.status(500).json({ error: error.message || "Briefing audio synthesis failed." });
    }
  });

  // Vite middleware in Development style, static server in Production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
