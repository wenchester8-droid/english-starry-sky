/** 只分流小学公开教材。账号、同步及原有教材始终使用主站。 */
export function bookBase(book: string, base = import.meta.env?.BASE_URL ?? "./") {
  if (/^[34][ab]$/.test(book)) return "https://primary1.gjenglish.com/";
  if (/^[56][ab]$/.test(book)) return "https://primary56.gjenglish.com/";
  return base;
}
