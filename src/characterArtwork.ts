import lightZhongli from './assets/ultimate.png';
import darkZhongli from './assets/ultimate-dark.png';
import type { Theme } from './theme';
import { CHARACTER_VISIBLE_LEFT_RATIO } from './workspaceScale';

export type CharacterArtwork = {
  src: string;
  alt: string;
  visibleLeftRatio: number;
  scheduleOverlap: number;
};

export const CHARACTER_ARTWORK: Record<Theme, CharacterArtwork> = {
  light: {
    src: lightZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
    scheduleOverlap: 0,
  },
  dark: {
    src: darkZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
    scheduleOverlap: 60,
  },
};
