import { createContext, useContext } from 'react'
import { copy } from './words.ts'
export type Word = keyof typeof copy
export type Translate = (key: Word, ...values: (string | number)[]) => string
export function translator(lang: 'en' | 'de'): Translate {
  return (key, ...values) =>
    copy[key][lang === 'de' ? 1 : 0].replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)]))
}
export const Text = createContext(translator('en'))
export const useText = () => useContext(Text)
