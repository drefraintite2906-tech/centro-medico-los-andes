import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import type { PlannedScene } from '../../core/plan';
import { enter, fadeOut, unit } from '../ui';

export const BulletsScene: React.FC<{ scene: PlannedScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = unit(width, height);
  return (
    <AbsoluteFill
      style={{ background: brand.colors.sky, justifyContent: 'center', padding: `${90 * u}px ${80 * u}px`, opacity: fadeOut(frame, scene.durationInFrames) }}
    >
      {scene.heading && (
        <div style={{ ...enter(frame, fps, 0), fontFamily: brand.fonts.heading, fontWeight: 800, fontSize: 80 * u, color: brand.colors.navy, marginBottom: 56 * u, lineHeight: 1.1 }}>
          {scene.heading}
        </div>
      )}
      {(scene.bullets ?? []).map((b, i) => (
        <div
          key={b}
          style={{
            ...enter(frame, fps, 10 + i * 7),
            display: 'flex',
            alignItems: 'center',
            gap: 28 * u,
            background: 'white',
            borderRadius: 22 * u,
            padding: `${26 * u}px ${34 * u}px`,
            marginBottom: 22 * u,
            boxShadow: `0 ${6 * u}px ${18 * u}px rgba(16,45,84,0.08)`,
          }}
        >
          <div style={{ width: 22 * u, height: 22 * u, borderRadius: '50%', background: brand.colors.blue, flexShrink: 0 }} />
          <div style={{ fontFamily: brand.fonts.secondary, fontWeight: 600, fontSize: 48 * u, color: brand.colors.ink }}>{b}</div>
        </div>
      ))}
      {scene.body && (
        <div style={{ ...enter(frame, fps, 14 + (scene.bullets?.length ?? 0) * 7), fontFamily: brand.fonts.body, fontSize: 34 * u, color: brand.colors.muted, marginTop: 24 * u }}>
          {scene.body}
        </div>
      )}
    </AbsoluteFill>
  );
};
