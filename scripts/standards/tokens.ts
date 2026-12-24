/**
 * Counts o200k tokens, the tokenizer the project memory caps use (`bun run tokens:count`).
 */
import { Tiktoken } from 'js-tiktoken/lite'
import o200kBase from 'js-tiktoken/ranks/o200k_base'

let encoder: Tiktoken | undefined

function o200kEncoder() {
  encoder ??= new Tiktoken(o200kBase)
  return encoder
}

export function countO200kTokens(text: string) {
  return o200kEncoder().encode(text, 'all').length
}
