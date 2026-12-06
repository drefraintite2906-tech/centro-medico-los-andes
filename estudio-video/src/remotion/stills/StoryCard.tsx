import { AbsoluteFill, Img, staticFile } from 'remotion';
import { brand } from '../../config/brand';
import { ICONS, type IconName } from './icons';

export interface StoryCardProps {
  [key: string]: unknown;
  logoSrc: string;
  icon: IconName;
  heading: string;
  intro?: string;
  bullets?: string[];
  note?: string;
  footer: string;
  headingSize?: number;
}

/**
 * Historia 1080×1920. Respeta las zonas seguras de Instagram:
 * nada importante en los 230 px superiores ni en los 260 px inferiores.
 */
export const StoryCard: React.FC<StoryCardProps> = ({ logoSrc, icon, heading, intro, bullets, note, footer, headingSize = 80 }) => {
  const Icon = ICONS[icon];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(170deg, ${brand.colors.navy700} 0%, ${brand.colors.navy} 55%, ${brand.colors.navy900} 100%)`, fontFamily: brand.fonts.body }}>
      <div style={{ position: 'absolute', top: 230, left: 80, right: 80, background: 'white', borderRadius: 36, padding: '24px 0', display: 'flex', justifyContent: 'center' }}>
        <Img src={staticFile(logoSrc)} style={{ width: 440, height: (440 * brand.logo.height) / brand.logo.width }} />
      </div>
      <div style={{ position: 'absolute', top: 560, left: 80, right: 80, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ width: 130, height: 130, borderRadius: '50%', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={78} color={brand.colors.navy} strokeWidth={1.8} />
        </div>
        <div style={{ fontFamily: brand.fonts.heading, fontWeight: 800, fontSize: headingSize, color: 'white', lineHeight: 1.08, marginTop: 26 }}>{heading}</div>
        <div style={{ width: 130, height: 8, background: brand.colors.blue, borderRadius: 4, margin: '24px 0' }} />
        {intro && <div style={{ fontFamily: brand.fonts.secondary, fontWeight: 500, fontSize: 40, color: brand.colors.sky, lineHeight: 1.35 }}>{intro}</div>}
        {bullets && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', marginTop: intro ? 26 : 0 }}>
            {bullets.map((b) => (
              <div key={b} style={{ background: 'rgba(255,255,255,0.1)', border: '2px solid rgba(255,255,255,0.18)', borderRadius: 22, padding: '16px 26px', display: 'flex', alignItems: 'center', gap: 22, textAlign: 'left' }}>
                <div style={{ width: 18, height: 18, borderRadius: '50%', background: '#7FB3E0', flexShrink: 0 }} />
                <div style={{ fontFamily: brand.fonts.secondary, fontWeight: 600, fontSize: 38, color: 'white', lineHeight: 1.25 }}>{b}</div>
              </div>
            ))}
          </div>
        )}
        {note && <div style={{ fontFamily: brand.fonts.body, fontSize: 31, color: '#C9D8E8', marginTop: 22, lineHeight: 1.35 }}>{note}</div>}
      </div>
      <div style={{ position: 'absolute', bottom: 270, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
        <div style={{ background: brand.colors.whatsapp, color: 'white', fontFamily: brand.fonts.secondary, fontWeight: 600, fontSize: 42, padding: '18px 44px', borderRadius: 60 }}>{footer}</div>
        <div style={{ fontFamily: brand.fonts.heading, fontWeight: 700, fontSize: 40, color: 'white' }}>{brand.slogan}</div>
      </div>
    </AbsoluteFill>
  );
};
