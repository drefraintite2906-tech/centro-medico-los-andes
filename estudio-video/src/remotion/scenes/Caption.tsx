import { useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import { unit } from '../ui';

/** Subtítulo en pantalla, dentro del área segura (evita la interfaz de Reels/TikTok). */
export const Caption: React.FC<{ text: string }> = ({ text }) => {
  const { width, height } = useVideoConfig();
  const u = unit(width, height);
  const bottom = height > width ? height * 0.2 : 60 * u;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom, display: 'flex', justifyContent: 'center', padding: `0 ${70 * u}px` }}>
      <div style={{ background: 'rgba(11,33,64,0.82)', color: 'white', fontFamily: brand.fonts.body, fontWeight: 600, fontSize: 38 * u, lineHeight: 1.3, padding: `${14 * u}px ${28 * u}px`, borderRadius: 14 * u, textAlign: 'center', maxWidth: 900 * u }}>
        {text}
      </div>
    </div>
  );
};
