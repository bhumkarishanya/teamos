// Sends one tiny question to Groq and explains the result. Never prints the key.
import { env } from '../config/env.js';
import { groqReady, complete, explainGroqError } from '../services/groqClient.js';

if (!groqReady()) { console.log('\nGROQ_API_KEY is empty. Add it to server/.env, save the file, and run this again.\n'); process.exit(1); }
console.log(`\nModel: ${env.groqModel}\nKey:   ${env.groqKey.length} characters${env.groqKey.startsWith('gsk_') ? '' : ', but Groq keys normally start with gsk_'}\nAsking Groq...`);
try {
  const r = await complete([{ role: 'user', content: 'Reply with the single word: working' }], { max_completion_tokens: 200 });
  console.log(`\nSUCCESS. ${r.model || 'Groq'} answered: ${r.choices[0].message.content}\n`);
} catch (err) {
  console.log(`\nFAILED. ${explainGroqError(err)}\nDetails: ${err.status || 'no response'} ${err.error?.error?.message || err.message}${err.cause?.code ? ` [${err.cause.code}]` : ''}\n`);
  process.exitCode = 1;
}
