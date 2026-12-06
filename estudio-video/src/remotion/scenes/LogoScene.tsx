import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import type { PlannedScene } from '../../core/plan';
import { enter, fadeOut, unit } from '../ui';
import { Logo } from './Logo';

export const LogoScene: React.FC<{ scene: PlannedScene; logoSrc: string | null; slogan: string }> = ({ scene, logoSrc, slogan }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = unit(width, height);
  return (
    <AbsoluteFill
      style={{ background: brand.colors.white, alignItems: 'center', justifyContent: 'center', opacity: fadeOut(frame, scene.durationInFrames) }}
    >
      <div style={enter(frame, fps, 0)}>
        <Logo src={logoSrc} width={Math.min(width * 0.82, 860 * u)} />
      </div>
      <div
        style={{
          ...enter(frame, fps, 18),
          marginTop: 60 * u,
          fontFamily: brand.fonts.heading,
          fontWeight: 700,
          fontSize: 64 * u,
          color: brand.colors.navy,
        }}
      >
        {scene.heading ?? slogan}
      </div>
      <div style={{ width: 160 * u, height: 8 * u, borderRadius: 4 * u, background: brand.colors.blue, marginTop: 28 * u, ...enter(frame, fps, 26) }} />
    </AbsoluteFill>
  );
};
