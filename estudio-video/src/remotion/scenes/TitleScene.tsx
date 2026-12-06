import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import type { PlannedScene } from '../../core/plan';
import { enter, fadeOut, unit } from '../ui';

export const TitleScene: React.FC<{ scene: PlannedScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = unit(width, height);
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(160deg, ${brand.colors.navy700} 0%, ${brand.colors.navy} 55%, ${brand.colors.navy900} 100%)`,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 90 * u,
        textAlign: 'center',
        opacity: fadeOut(frame, scene.durationInFrames),
      }}
    >
      <div style={{ ...enter(frame, fps, 0), fontFamily: brand.fonts.heading, fontWeight: 800, fontSize: 96 * u, lineHeight: 1.1, color: 'white' }}>
        {scene.heading}
      </div>
      <div style={{ ...enter(frame, fps, 10), width: 140 * u, height: 8 * u, background: brand.colors.blue, borderRadius: 4 * u, margin: `${40 * u}px 0` }} />
      {scene.body && (
        <div style={{ ...enter(frame, fps, 18), fontFamily: brand.fonts.secondary, fontWeight: 500, fontSize: 46 * u, lineHeight: 1.35, color: brand.colors.sky, maxWidth: 900 * u }}>
          {scene.body}
        </div>
      )}
    </AbsoluteFill>
  );
};
