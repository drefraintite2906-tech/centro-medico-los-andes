import { AbsoluteFill, Img, staticFile } from 'remotion';
import { brand } from '../../config/brand';

export interface ProfilePhotoProps {
  [key: string]: unknown;
  logoSrc: string;
}

/**
 * Foto de perfil 1080×1080 con el logo oficial completo, sin recortar ni alterar,
 * centrado dentro del círculo que muestra Instagram (rectángulo 2:1 inscrito con margen).
 */
export const ProfilePhoto: React.FC<ProfilePhotoProps> = ({ logoSrc }) => {
  const w = 880;
  return (
    <AbsoluteFill style={{ background: brand.colors.white, alignItems: 'center', justifyContent: 'center' }}>
      <Img src={staticFile(logoSrc)} style={{ width: w, height: (w * brand.logo.height) / brand.logo.width }} />
    </AbsoluteFill>
  );
};
