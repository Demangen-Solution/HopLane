/** Removes what could name a person or open something: emails, long numbers, tokens and link details. */
export function clean(text: string, limit: number) {
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/gi, "$1")
    .replace(/\beyJ[\w-]+\.[\w-]+(\.[\w-]*)?/g, "[token]")
    .replace(/\bsb_[\w-]+/g, "[token]")
    .replace(/\b[0-9a-f]{24,}\b/gi, "[token]")
    .replace(/\+?\d{10,}/g, "[number]")
    .slice(0, limit);
}
