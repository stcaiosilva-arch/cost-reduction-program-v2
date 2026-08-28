export interface AiIdeaAssistant {
  translateMbiContent(input: { title: string; currentSituation: string; proposedSituation: string }): Promise<string>
}

export class DisabledAiAssistant implements AiIdeaAssistant {
  async translateMbiContent(_input: { title: string; currentSituation: string; proposedSituation: string }): Promise<string> {
    void _input
    throw new Error('A assistência de IA é opcional e ainda não foi habilitada.')
  }
}

// @google/genai is installed for a future server-side/Edge Function implementation.
// Never expose a production Gemini key directly from the browser.
export const aiAssistant: AiIdeaAssistant = new DisabledAiAssistant()
