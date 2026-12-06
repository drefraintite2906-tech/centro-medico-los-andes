import { Composition, Still } from 'remotion';
import { COMPOSITION_ID } from '../config/composition';
import type { VideoProps } from '../core/plan';
import { CmlaVideo } from './CmlaVideo';
import { HighlightCover } from './stills/HighlightCover';
import { ProfilePhoto } from './stills/ProfilePhoto';
import { StoryCard } from './stills/StoryCard';

// Props de ejemplo solo para `npm run remotion:studio`. El render real recibe las props del brief.
const sample: VideoProps = {
  title: 'Vista previa',
  draft: true,
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 150,
  logoSrc: null,
  slogan: 'Tu Salud es Primero',
  cta: 'Agenda tu cita',
  contactLines: ['[Datos de contacto desde el brief aprobado]'],
  scenes: [
    { id: 's1', type: 'logo', from: 0, durationInFrames: 60, mediaSrc: null },
    { id: 's2', type: 'cta', from: 60, durationInFrames: 90, heading: 'Agenda tu cita', mediaSrc: null },
  ],
};

export const Root: React.FC = () => (
  <>
  <Still id="IgHighlightCover" component={HighlightCover} width={1080} height={1920} defaultProps={{ icon: 'servicios' as const }} />
  <Still id="IgProfilePhoto" component={ProfilePhoto} width={1080} height={1080} defaultProps={{ logoSrc: 'brand/logo.jpg' }} />
  <Still id="IgStory" component={StoryCard} width={1080} height={1920} defaultProps={{ logoSrc: 'brand/logo.jpg', icon: 'servicios' as const, heading: 'Servicios', footer: 'WhatsApp' }} />
  <Composition
    id={COMPOSITION_ID}
    component={CmlaVideo}
    defaultProps={sample}
    width={sample.width}
    height={sample.height}
    fps={sample.fps}
    durationInFrames={sample.durationInFrames}
    calculateMetadata={({ props }) => ({
      width: props.width,
      height: props.height,
      fps: props.fps,
      durationInFrames: props.durationInFrames,
    })}
  />
  </>
);
