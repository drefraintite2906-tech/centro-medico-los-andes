import { AbsoluteFill, Img, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { brand } from '../../config/brand';
import type { PlannedScene } from '../../core/plan';
import { enter, fadeOut, unit } from '../ui';

export const MediaScene: React.FC<{ scene: PlannedScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = unit(width, height);
  const opacity = fadeOut(frame, scene.durationInFrames);

  if (scene.mediaSrc) {
    return (
      <AbsoluteFill style={{ background: brand.colors.navy, opacity }}>
        {scene.mediaKind === 'video' ? (
          <OffthreadVideo src={staticFile(scene.mediaSrc)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <Img src={staticFile(scene.mediaSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}
        {scene.heading && (
          <AbsoluteFill style={{ justifyContent: 'flex-start', padding: 80 * u }}>
            <div style={{ ...enter(frame, fps, 6), alignSelf: 'flex-start', background: 'rgba(16,45,84,0.85)', color: 'white', fontFamily: brand.fonts.heading, fontWeight: 700, fontSize: 64 * u, padding: `${18 * u}px ${30 * u}px`, borderRadius: 16 * u }}>
              {scene.heading}
            </div>
          </AbsoluteFill>
        )}
      </AbsoluteFill>
    );
  }

  // Marcador de posición explícito: el asset aún no existe.
  return (
    <AbsoluteFill style={{ background: brand.colors.gray, alignItems: 'center', justifyContent: 'center', padding: 80 * u, opacity }}>
      <div
        style={{
          ...enter(frame, fps, 0),
          width: '100%',
          height: '70%',
          border: `${6 * u}px dashed ${brand.colors.blue}`,
          borderRadius: 30 * u,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: 60 * u,
          gap: 30 * u,
        }}
      >
        <div style={{ fontFamily: brand.fonts.heading, fontWeight: 800, fontSize: 52 * u, color: brand.colors.draft, letterSpacing: 2 * u }}>
          MARCADOR DE POSICIÓN
        </div>
        <div style={{ fontFamily: brand.fonts.secondary, fontWeight: 600, fontSize: 40 * u, color: brand.colors.navy }}>
          {scene.placeholder?.description}
        </div>
        <div style={{ fontFamily: brand.fonts.body, fontSize: 30 * u, color: brand.colors.muted }}>
          Asset «{scene.placeholder?.id}» · estado: {scene.placeholder?.status === 'prompt' ? 'pendiente de generar' : 'pendiente de grabar/obtener'}
        </div>
        {scene.heading && (
          <div style={{ fontFamily: brand.fonts.heading, fontWeight: 700, fontSize: 56 * u, color: brand.colors.navy, marginTop: 20 * u }}>{scene.heading}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};
