// Fails (exit 1) if the committed font subset misses characters used by the game.
import { missingChars } from './fontChars.ts';

const miss = missingChars();
if (miss.length) {
  const list = miss.map((c) => `${String.fromCodePoint(c)} (U+${c.toString(16).toUpperCase()})`).join(' ');
  console.error(`Font subset is stale: ${miss.length} character(s) not covered: ${list}\nRun \`npm run fonts\` and commit src/assets/fonts/.`);
  process.exit(1);
}
console.log('font subset covers all used characters');
