import { Img, staticFile } from 'remotion';
import { brand } from '../../config/brand';

/** Logo oficial sin alterar. Si no existe, texto provisional y aviso visible (nunca se recrea el logo). */
export const Logo: React.FC<{ src: string | null; width: number }> = ({ src, width }) => {
  if (src) {
    return <Img src={staticFile(src)} style={{ width, height: (width * brand.logo.height) / brand.logo.width }} />;
  }
  return (
    <div style={{ width, textAlign: 'center', border: `${width / 200}px dashed ${brand.colors.blue}`, padding: width / 20 }}>
      <div style={{ fontFamily: brand.fonts.heading, fontWeight: 700, color: brand.colors.navy, fontSize: width / 12 }}>
        {brand.organization}
      </div>
      <div style={{ fontFamily: brand.fonts.body, color: brand.colors.draft, fontSize: width / 28, marginTop: width / 40 }}>
        [Logo oficial pendiente]
      </div>
    </div>
  );
};
