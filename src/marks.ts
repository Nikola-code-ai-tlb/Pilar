import { profiles } from './languages.ts'

// Only remove optional pronunciation aids. Keep ё, й, ї, hamza and letters with madda.
export function stripMarks(text: string, code: string) {
  const reading = profiles[code]?.reading
  if (reading === 'stress') return text.replace(/\u0301/g, '')
  if (reading === 'vowels') return text.replace(/[\u064b-\u0652\u0670]/g, '')
  return text
}
