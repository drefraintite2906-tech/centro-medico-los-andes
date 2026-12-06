import { interpolate, spring } from 'remotion';

/** Unidad relativa: 1u = 1px en un lienzo cuyo lado corto mide 1080. */
export const unit = (width: number, height: number) => Math.min(width, height) / 1080;

export function enter(frame: number, fps: number, delay = 0) {
  const s = spring({ frame: frame - delay, fps, config: { damping: 200 } });
  return { opacity: s, transform: `translateY(${interpolate(s, [0, 1], [40, 0])}px)` };
}

export function fadeOut(frame: number, duration: number, len = 10) {
  return interpolate(frame, [duration - len, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}
