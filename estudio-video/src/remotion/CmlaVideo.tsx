import { AbsoluteFill, Sequence, useVideoConfig } from 'remotion';
import { brand } from '../config/brand';
import type { VideoProps } from '../core/plan';
import { ensureFonts } from './fonts';
import { BulletsScene } from './scenes/BulletsScene';
import { Caption } from './scenes/Caption';
import { CtaScene } from './scenes/CtaScene';
import { LogoScene } from './scenes/LogoScene';
import { MediaScene } from './scenes/MediaScene';
import { TitleScene } from './scenes/TitleScene';
import { unit } from './ui';

ensureFonts();

export const CmlaVideo: React.FC<VideoProps> = (props) => {
  const { width, height } = useVideoConfig();
  const u = unit(width, height);
  return (
    <AbsoluteFill style={{ backgroundColor: brand.colors.white, fontFamily: brand.fonts.body }}>
      {props.scenes.map((scene) => (
        <Sequence key={scene.id} from={scene.from} durationInFrames={scene.durationInFrames} name={scene.id}>
          {scene.type === 'logo' && <LogoScene scene={scene} logoSrc={props.logoSrc} slogan={props.slogan} />}
          {scene.type === 'title' && <TitleScene scene={scene} />}
          {scene.type === 'bullets' && <BulletsScene scene={scene} />}
          {scene.type === 'media' && <MediaScene scene={scene} />}
          {scene.type === 'cta' && (
            <CtaScene scene={scene} logoSrc={props.logoSrc} slogan={props.slogan} cta={props.cta} contactLines={props.contactLines} />
          )}
          {scene.caption && <Caption text={scene.caption} />}
        </Sequence>
      ))}
      {props.draft && (
        <div
          style={{
            position: 'absolute',
            top: 24 * u,
            right: 24 * u,
            padding: `${8 * u}px ${18 * u}px`,
            background: brand.colors.draft,
            color: 'white',
            fontFamily: brand.fonts.heading,
            fontWeight: 800,
            fontSize: 26 * u,
            letterSpacing: 2 * u,
            borderRadius: 8 * u,
            opacity: 0.9,
          }}
        >
          BORRADOR · NO PUBLICAR
        </div>
      )}
    </AbsoluteFill>
  );
};
