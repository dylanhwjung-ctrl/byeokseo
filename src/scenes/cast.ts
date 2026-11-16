import type { CharacterSlot } from '../render/types';
import yunPortraitUrl from '../assets/portraits/placeholder_yun.svg?url';
import jeongPortraitUrl from '../assets/portraits/placeholder_jeong.svg?url';

/**
 * Who stands on stage for each background (`# bg:` id), renderer-agnostic: the renderer host hands
 * this cast to whichever renderer is active (diorama or flat), so portraits survive `?renderer=flat`
 * and the WebGL fallback. Slot positions are the renderer's business (diorama: SceneModule.slots).
 */
export const SCENE_CAST: Readonly<Record<string, readonly CharacterSlot[]>> = {
  // 의금부 회랑 (4-6 ~ 4-10): 윤서하 screen-left, 정언각 screen-right, facing each other.
  corridor_night: [
    { id: 'yun', portrait: yunPortraitUrl, slot: 'left' },
    { id: 'jeong', portrait: jeongPortraitUrl, slot: 'right' },
  ],
};

/** The cast for a background id; empty for no / an unknown background. Returns a fresh array. */
export function castFor(bg: string | undefined): CharacterSlot[] {
  if (bg === undefined || !Object.prototype.hasOwnProperty.call(SCENE_CAST, bg)) return [];
  return SCENE_CAST[bg].map((c) => ({ ...c }));
}
