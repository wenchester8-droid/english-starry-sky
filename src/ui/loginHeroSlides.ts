/** The existing illustration remains slide one and is never replaced. */
export const LOGIN_HERO_SLIDES = [
  "./brand/hero.webp",
  "./brand/hero-carousel-01.webp",
  "./brand/hero-carousel-02.webp",
  "./brand/hero-carousel-03.webp",
  "./brand/hero-carousel-04.webp",
  "./brand/hero-carousel-05.webp",
] as const;
export const LOGIN_HERO_DELAY = 6200;

/** An unavailable image is skipped automatically, but may be retried manually. */
export function nextLoginHeroSlide(current: number, unavailable: ReadonlySet<number>) {
  for (let step = 1; step < LOGIN_HERO_SLIDES.length; step++) {
    const candidate = (current + step) % LOGIN_HERO_SLIDES.length;
    if (!unavailable.has(candidate)) return candidate;
  }
  return current;
}
