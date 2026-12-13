import React from "react";
import { Composition, Folder } from "remotion";
import { FILM_FRAMES, NeymarFilm } from "./Film";
// Projeto "neymar": a vida do Neymar Jr. em ~70 s, 16:9 (skill stick-figure-shorts).
// Mundo 2560x1440; renderize com --scale=0.75 para 1920x1080. A mixagem (narração + trilha + ambiências + efeitos) está na composição.

export const NeymarRoot: React.FC = () => (
  <Folder name="neymar">
    <Composition id="neymar-FILM" component={NeymarFilm} width={2560} height={1440} fps={30} durationInFrames={FILM_FRAMES} />
  </Folder>
);
