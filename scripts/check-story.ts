// Fails (exit 1) if the committed story (story/*.ink, src/story/story.json) is stale against the
// scenario markdown, so `npm run build:single` cannot ship an old story. Same comparison as the
// corpus freshness test. Skips with a warning when the scenario folder is not available.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildStory, DEFAULT_SCRIPT_DIR, staleOutputs } from '../tools/convert/build.ts';

const root = new URL('..', import.meta.url).pathname;
const scriptDir = process.env.BYEOKSEO_SCRIPT_DIR ?? DEFAULT_SCRIPT_DIR;

if (!existsSync(scriptDir)) {
  console.warn(`check-story: scenario folder not found (${scriptDir}); story freshness NOT checked`);
  process.exit(0);
}
const storyDir = join(root, 'story');
const stale = staleOutputs(buildStory({ scriptDir, storyDir }), storyDir, join(root, 'src/story/story.json'));
if (stale.length) {
  console.error(`Story is stale against the scenario: ${stale.join(', ')}\nRun \`npm run convert\` and commit.`);
  process.exit(1);
}
console.log('story is fresh against the scenario');
