import { AbsoluteFill } from 'remotion';
import { brand } from '../../config/brand';
import { ICONS, type IconName } from './icons';

export interface HighlightCoverProps {
  [key: string]: unknown;
  icon: IconName;
}

/**
 * Portada de historia destacada 1080×1920. Instagram la muestra recortada en un círculo
 * centrado, por eso todo el diseño vive en el centro. El nombre lo escribe Instagram debajo.
 */
export const HighlightCover: React.FC<HighlightCoverProps> = ({ icon }) => {
  const Icon = ICONS[icon];
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 50%, ${brand.colors.blue} 0%, ${brand.colors.navy} 70%)`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: 760,
          height: 760,
          borderRadius: '50%',
          background: brand.colors.white,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        }}
      >
        <Icon size={430} color={brand.colors.navy} strokeWidth={1.6} />
      </div>
    </AbsoluteFill>
  );
};
