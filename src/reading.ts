import { stripMarks } from './marks.ts'

const latin: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  ђ: 'đ',
  е: 'e',
  ж: 'ž',
  з: 'z',
  и: 'i',
  ј: 'j',
  к: 'k',
  л: 'l',
  љ: 'lj',
  м: 'm',
  н: 'n',
  њ: 'nj',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  ћ: 'ć',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'č',
  џ: 'dž',
  ш: 'š',
}
function serbianLatin(text: string) {
  return text.replace(/\p{Script=Cyrillic}+/gu, (word) => {
    const caps = word.length > 1 && word.toUpperCase() === word
    return Array.from(word, (letter) => {
      const key = letter.toLowerCase()
      const value = latin[key]
      if (!value) return letter
      if (letter === key) return value
      return caps ? value.toUpperCase() : value[0].toUpperCase() + value.slice(1)
    }).join('')
  })
}

let traditional: ((s: string) => string) | undefined
// Keep OpenCC's dictionaries out of the initial bundle.
export async function loadTraditional() {
  if (!traditional) {
    const { Converter } = await import('opencc-js/cn2t')
    traditional ??= Converter({ from: 'cn', to: 'tw' })
  }
}

export function displayText(text: string, code: string, script?: string) {
  if (code === 'sr' && script === 'latin') return serbianLatin(text)
  if (code === 'zh' && script === 'traditional' && traditional) return traditional(text)
  if (script === 'vowels' || script === 'stress') return text
  return stripMarks(text, code)
}
