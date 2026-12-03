import { aiConfigured } from './ai/client.js';
import { checkSkill } from './ai/skill.js';
import { createApp } from './app.js';
import { config } from './config.js';
import { get } from './db.js';
import { ensureDaily } from './routes/daily.js';
import { seed } from './seed.js';

checkSkill(); // fail fast if the prompt skill folder is missing

// First run: seed the database automatically so the app is never empty.
if (!get('SELECT id FROM corporate_phrases LIMIT 1')) {
  console.log('[startup] Empty database detected — seeding demo data…');
  await seed();
}

createApp().listen(config.port, () => {
  console.log(`\n  Corporate Translator API → http://localhost:${config.port}`);
  console.log(`  AI provider: ${aiConfigured() ? `OpenCode Go (${config.ai.model}; translations: ${config.ensemble.models.length > 1 ? `best of ${config.ensemble.models.join(', ')}, judged by ${config.ensemble.judgeModel}` : config.ensemble.models[0] ?? config.ai.model})` : 'NOT CONFIGURED — set OPENCODE_API_KEY in server/.env'}\n`);
});

// Make sure there is a Phrase of the Day, and check hourly so a new one appears after midnight.
const tick = () => ensureDaily().catch((e) => console.error('[daily]', e));
tick();
setInterval(tick, 60 * 60 * 1000).unref();
