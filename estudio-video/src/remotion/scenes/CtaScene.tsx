import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import type { PlannedScene } from '../../core/plan';
import { enter, unit } from '../ui';
import { Logo } from './Logo';

export const CtaScene: React.FC<{
  scene: PlannedScene;
  logoSrc: string | null;
  slogan: string;
  cta: string;
  contactLines: string[];
}> = ({ scene, logoSrc, slogan, cta, contactLines }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = unit(width, height);
  const portrait = height > width;
  return (
    <AbsoluteFill style={{ background: brand.colors.white, alignItems: 'center', justifyContent: 'space-between', padding: `${(portrait ? 140 : 60) * u}px ${70 * u}px 0` }}>
      <div style={enter(frame, fps, 0)}>
        <Logo src={logoSrc} width={Math.min(width * 0.62, 620 * u)} />
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ ...enter(frame, fps, 8), fontFamily: brand.fonts.heading, fontWeight: 800, fontSize: 88 * u, color: brand.colors.navy, lineHeight: 1.1 }}>
          {scene.heading ?? cta}
        </div>
        {scene.body && (
          <div style={{ ...enter(frame, fps, 14), fontFamily: brand.fonts.secondary, fontWeight: 500, fontSize: 40 * u, color: brand.colors.muted, marginTop: 20 * u }}>
            {scene.body}
          </div>
        )}
        <div style={{ marginTop: 50 * u, display: 'flex', flexDirection: 'column', gap: 18 * u, alignItems: 'center' }}>
          {contactLines.map((line, i) => (
            <div
              key={line}
              style={{
                ...enter(frame, fps, 20 + i * 6),
                fontFamily: brand.fonts.secondary,
                fontWeight: 600,
                fontSize: (i === 0 ? 50 : 38) * u,
                color: i === 0 ? 'white' : brand.colors.ink,
                background: i === 0 ? brand.colors.whatsapp : 'transparent',
                padding: i === 0 ? `${14 * u}px ${40 * u}px` : 0,
                borderRadius: 60 * u,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          ...enter(frame, fps, 30),
          width: width,
          background: brand.colors.navy,
          color: 'white',
          textAlign: 'center',
          fontFamily: brand.fonts.heading,
          fontWeight: 700,
          fontSize: 58 * u,
          padding: `${(portrait ? 70 : 34) * u}px 0`,
        }}
      >
        {slogan}
      </div>
    </AbsoluteFill>
  );
};
