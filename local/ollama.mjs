// Dev-only adapter. All source and lesson data stays on this machine.
export function localAI(signal) {
  return {
    async run(_model, { messages, temperature, max_tokens }) {
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gemma4:e4b',
          messages,
          stream: false,
          think: false,
          options: { num_ctx: 6144, num_predict: max_tokens, temperature },
        }),
      })
      if (!response.ok) throw new Error('Local language model unavailable. Start Ollama with gemma4:e4b.')
      return response.json()
    },
  }
}
