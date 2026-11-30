import { BoundingBox, AnalysisResponse, MediaType } from "../types";

export async function analyzeMedia(
  mediaType: MediaType,
  base64Data: string,
  mimeType: string,
  prompt?: string
): Promise<AnalysisResponse> {
  try {
    const response = await fetch("/api/analyze-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType, base64Data, mimeType, prompt }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server synchronization failure (${response.status})`);
    }

    return await response.json();
  } catch (error: any) {
    console.error("Neural Mapping Request Failure:", error);
    throw new Error(error.message || "Establishing neural pipeline fail.");
  }
}

export async function simulateIdealState(description: string): Promise<string> {
  try {
    const response = await fetch("/api/simulate-ideal-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Simulation request failed (${response.status})`);
    }

    const data = await response.json();
    return data.imageUrl;
  } catch (error: any) {
    console.error("Simulation client error:", error);
    throw new Error(error.message || "Simulation failed.");
  }
}

export async function generateBriefingAudio(text: string): Promise<string> {
  try {
    const response = await fetch("/api/generate-briefing-audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Audio request failed (${response.status})`);
    }

    const data = await response.json();
    return data.audioData;
  } catch (error: any) {
    console.error("Audio generation client error:", error);
    throw new Error(error.message || "Audio briefing failed.");
  }
}
