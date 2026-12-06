import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import type { RenderPlan } from './plan';

export interface QcResult {
  passed: boolean;
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  frames: string[];
  probe?: Record<string, unknown>;
}

function hasBinary(bin: string) {
  try {
    execFileSync(bin, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Inspección técnica del MP4 con ffprobe y extracción de un cuadro por escena para revisión visual. */
export function runQc(plan: RenderPlan, framesDir: string): QcResult {
  const checks: QcResult['checks'] = [];
  const add = (name: string, passed: boolean, detail: string) => checks.push({ name, passed, detail });
  const file = plan.outputPath;
  const { width, height, fps, durationInFrames } = plan.props;

  const exists = existsSync(file);
  const size = exists ? statSync(file).size : 0;
  add('archivo existe y no está vacío', exists && size > 0, `${size} bytes`);
  if (!exists || size === 0) return { passed: false, checks, frames: [] };

  if (!hasBinary('ffprobe')) {
    add('ffprobe disponible', false, 'Instale FFmpeg para la inspección de medios.');
    return { passed: false, checks, frames: [] };
  }
  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file], { encoding: 'utf8' }),
  );
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  add('pista de video', Boolean(v), v ? v.codec_name : 'sin video');
  if (v) {
    add('resolución', v.width === width && v.height === height, `${v.width}x${v.height} (esperado ${width}x${height})`);
    const [n, d] = String(v.r_frame_rate).split('/').map(Number);
    add('fps', Math.abs(n / d - fps) < 0.01, `${v.r_frame_rate} (esperado ${fps})`);
    add('códec H.264 / yuv420p', v.codec_name === 'h264' && v.pix_fmt === 'yuv420p', `${v.codec_name} ${v.pix_fmt}`);
  }
  const dur = Number(probe.format.duration);
  const expected = durationInFrames / fps;
  add('duración', Math.abs(dur - expected) < 0.2, `${dur.toFixed(2)} s (esperado ${expected.toFixed(2)} s)`);
  // El audio es informativo: un video sin audio puede ser intencional (subtítulos), pero debe revisarse.
  checks.push({ name: 'audio (informativo)', passed: true, detail: a ? `${a.codec_name}` : 'sin pista de audio: confirmar que es intencional' });

  mkdirSync(framesDir, { recursive: true });
  const frames: string[] = [];
  for (const s of plan.props.scenes) {
    const t = (s.from + s.durationInFrames * 0.6) / fps;
    const out = `${framesDir}/${s.id}.png`;
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', out]);
    frames.push(out);
  }
  add('cuadros de revisión extraídos', frames.length === plan.props.scenes.length, `${frames.length} en ${framesDir}`);

  return { passed: checks.every((c) => c.passed), checks, frames, probe };
}
