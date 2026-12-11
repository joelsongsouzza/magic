import type { HomeLook } from "./homeLook";
import { Particles } from "./Particles";
import { useArt } from "./useArt";
import scene from "./SceneBackdrop.module.css";

/**
 * Behind the Início: a land (the art of one card, slowly panning), graded with the land's palette, with light rays, three banks of mist and
 * drifting particles. Without the art the palette alone paints the place.
 */
export function SceneBackdrop({ look, animated }: { look: HomeLook; animated: boolean }) {
  const url = useArt(look.art);
  return (
    <div className={`${scene.backdrop} ${animated ? scene.animated : ""}`} aria-hidden="true" data-testid="campaign-backdrop">
      <div className={scene.paint} />
      <div className={`${scene.art} ${url ? scene.artLoaded : ""}`} style={url ? { backgroundImage: `url("${url}")` } : undefined} />
      <div className={scene.tint} />
      <div className={scene.rays} />
      <div className={`${scene.fog} ${scene.fogA}`} />
      <div className={`${scene.fog} ${scene.fogB}`} />
      <Particles className={scene.particles} kind={look.particles} accent={look.accent} animated={animated} />
      <div className={`${scene.fog} ${scene.fogC}`} />
      <div className={scene.grade} />
      <div className={scene.vignette} />
    </div>
  );
}
