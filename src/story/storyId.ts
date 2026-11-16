import storyJson from './story.json';

/** FNV-1a (32 bit) of a string, as 8 hex digits. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** A fingerprint of a compiled story: any change to the ink gives another one. */
export function storyFingerprint(json: object): string {
  return fnv1a(JSON.stringify(json));
}

/**
 * The fingerprint of the story this build plays. A save made with another story (the placeholder
 * lines replaced, a knot renamed) is not loaded: its ink state and saved line would not match.
 */
export const STORY_ID = storyFingerprint(storyJson);
