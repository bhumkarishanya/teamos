import Groq from 'groq-sdk';
import { env } from '../config/env.js';

let client = null;
export const groqReady = () => !!env.groqKey;
const get = () => { client ??= new Groq({ apiKey: env.groqKey, baseURL: env.groqBaseUrl, timeout: 40_000, maxRetries: 0 }); return client; };

const call = (model, messages, extra) => get().chat.completions.create({
  model, temperature: 0.2, max_completion_tokens: 1200, messages,
  ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }), ...extra,
});

/** Uses GROQ_MODEL. Each Groq model has its own limits, so a second model is tried before giving up. */
export async function complete(messages, extra = {}) {
  try { return await call(env.groqModel, messages, extra); } catch (err) {
    // A bad key, a blocked account or no connection would fail the same way again.
    if (!err.status || [401, 403].includes(err.status) || !env.groqFallbackModel || env.groqFallbackModel === env.groqModel) throw err;
    console.warn(`Groq model ${env.groqModel} failed (${err.status}). Trying ${env.groqFallbackModel}.`);
    try { return await call(env.groqFallbackModel, messages, extra); } catch (second) {
      console.warn(`Groq model ${env.groqFallbackModel} failed (${second.status || second.message}).`);
      throw err;
    }
  }
}

export async function completeJson(system, user) {
  const r = await complete([{ role: 'system', content: system }, { role: 'user', content: user }], { response_format: { type: 'json_object' } });
  return JSON.parse(r.choices[0].message.content);
}

/** Says in plain words why a request failed. Never includes the key. */
export function explainGroqError(err) {
  const detail = err.error?.error?.message || err.message || '';
  if (err.status === 401) return 'Groq rejected the API key. Check GROQ_API_KEY in server/.env, then restart the app.';
  if (err.status === 403) return 'Groq refused access. A VPN, a network or your Groq account settings may be blocking it.';
  if (err.status === 404) return `Groq does not offer the model "${env.groqModel}". Change GROQ_MODEL in server/.env, then restart the app.`;
  if (err.status === 413) return 'That question needed more data than your Groq plan allows in one request.';
  if (err.status === 429) return /per day|TPD|RPD/i.test(detail) ? 'Your Groq daily limit is used up. It frees up again over the next day.' : 'Your Groq limit for this minute is used up. Wait a minute and ask again.';
  if (err.status === 400) return 'Groq could not process that question. Try asking it another way.';
  if (err.status >= 500) return 'Groq is having a problem on its side. Try again in a few minutes.';
  return 'The server could not connect to Groq. Check the internet connection, VPN, firewall or antivirus.';
}
