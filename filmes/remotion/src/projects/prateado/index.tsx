import React from "react";
import { Composition, Folder } from "remotion";
import { FILM_FRAMES, PrateadoFilm } from "./Film";
// Projeto "prateado": a história do Prateado, looksmaxxing e bone smashing, ~3 min, 16:9 (skill stick-figure-shorts).
// Mundo 2560x1440; renderize com --scale=0.75 para 1920x1080. A mixagem (narração + trilha + ambiências + efeitos) está na composição.

export const PrateadoRoot: React.FC = () => (
  <Folder name="prateado">
    <Composition id="prateado-FILM" component={PrateadoFilm} width={2560} height={1440} fps={30} durationInFrames={FILM_FRAMES} />
  </Folder>
);
