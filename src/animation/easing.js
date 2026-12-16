// Small, dependency-free easing and math helpers shared by the animation system.

export const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
export const lerp = (a, b, u) => a + (b - a) * u;

export const easings = {
  linear: (u) => u,
  easeIn: (u) => u * u,
  easeOut: (u) => 1 - (1 - u) * (1 - u),
  easeInOut: (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2),
  smoothstep: (u) => u * u * (3 - 2 * u),
};

/** Resolve an easing by name, or pass a custom (u) => u function straight through. */
export function getEasing(ease) {
  if (typeof ease === 'function') return ease;
  const fn = easings[ease ?? 'linear'];
  if (!fn) throw new Error(`Unknown easing "${ease}". Known: ${Object.keys(easings).join(', ')}`);
  return fn;
}
