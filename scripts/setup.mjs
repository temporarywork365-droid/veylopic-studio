import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
if (!fs.existsSync('.env')) {
  fs.writeFileSync(
    '.env',
    fs
      .readFileSync('.env.example', 'utf8')
      .replace(
        'OPENAGENT_ENCRYPTION_KEY=""',
        'OPENAGENT_ENCRYPTION_KEY="' + randomBytes(32).toString('hex') + '"',
      ),
    { flag: 'wx', mode: 0o600 },
  );
  console.log('Created .env. Back up this file privately.');
} else console.log('Keeping existing .env unchanged.');
