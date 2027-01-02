import { normalize } from "./text";

export function practiceAnswer(text: string) {
  return normalize(text)
    .replace(/\bi'm\b/g, "i am")
    .replace(/\b(you|we|they)'re\b/g, "$1 are")
    .replace(/\b(i|you|we|they)'ve\b/g, "$1 have")
    .replace(/\b(i|you|we|they|he|she|it)'ll\b/g, "$1 will")
    .replace(/\bwon't\b/g, "will not")
    .replace(/\b(can't|cannot)\b/g, "can not")
    .replace(/\b(is|are|was|were|do|does|did|has|have|had|could|should|would|must)n't\b/g, "$1 not")
    .replace(/[。.!?,，;；:“”"、]+(?!\d)/g, " ")
    .replace(/(^|\s)-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
