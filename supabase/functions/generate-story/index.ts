/**
 * generate-story: a Supabase Edge Function (Deno).
 *
 *   POST { level, length, genre?, words: [{ id, word, partOfSpeech, meaningTr }] }
 *   Authorization: Bearer <the learner's access token>   (anonymous sign-ins count)
 *
 *   200 { id, title, titleTr, paragraphs, cached, remaining }
 *   400 { error: 'invalid_request', message }
 *   401 { error: 'unauthorized' }
 *   429 { error: 'quota', remaining: 0, resetsAt }
 *   502 { error: 'refusal' | 'incomplete' | 'invalid_output' | 'upstream' }
 *   500 { error: 'server' }
 *
 * The Claude API key exists only in this function's secrets. Order of work,
 * cheapest first: validate → shared cache → quota → model → store.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1';

import { sha256Hex } from '../_shared/hash.ts';
import { corsHeaders, json } from '../_shared/http.ts';
import {
  buildUserPrompt,
  cacheKeyInput,
  CLAUDE_MODEL,
  costUsd,
  countMarkedTargets,
  LENGTH_SPECS,
  parseStoryOutput,
  requiredMarkedTargets,
  STORY_OUTPUT_SCHEMA,
  SYSTEM_PROMPT,
  validateStoryRequest,
} from '../_shared/story.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const anthropic = new Anthropic({
  apiKey: Deno.env.get('ANTHROPIC_API_KEY'),
  // The platform stops a function after 150 s on the free plan: give up first.
  timeout: 110_000,
  maxRetries: 1,
});

type Quota = { limit: number; used: number; remaining: number; resets_at: number };

type UsageRow = {
  user_id: string;
  kind: 'story';
  cache_hit: boolean;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
};

/** The same rule the app shows ("Bugün 2 hikâye kaldı"), read with the learner's own token. */
async function readQuota(asUser: SupabaseClient): Promise<Quota | null> {
  const { data, error } = await asUser.rpc('story_quota');
  if (error || data === null || typeof data !== 'object') {
    console.error('story_quota failed', error?.code, error?.message);
    return null;
  }
  return data as Quota;
}

async function recordUsage(admin: SupabaseClient, row: UsageRow): Promise<void> {
  const { error } = await admin.from('ai_usage').insert(row);
  if (error) {
    console.error('ai_usage insert failed', error.code, error.message);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  // 1. Who is asking. An anonymous sign-in is a real user id, which is what the quota counts.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (token === '') {
    return json(401, { error: 'unauthorized' });
  }
  const asUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await asUser.auth.getUser(token);
  if (authError || !auth.user) {
    return json(401, { error: 'unauthorized' });
  }
  const userId = auth.user.id;

  // 2. What they ask for.
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid_request', message: 'The body must be JSON.' });
  }
  const parsed = validateStoryRequest(body);
  if (!parsed.ok) {
    return json(400, { error: 'invalid_request', message: parsed.message });
  }
  const request = parsed.value;

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const cacheKey = await sha256Hex(cacheKeyInput(request));

  // 3. Someone may have asked for exactly this before: free, instant, shared across users.
  const { data: cached, error: cacheError } = await admin
    .from('stories')
    .select('id, title, title_tr, paragraphs')
    .eq('cache_key', cacheKey)
    .maybeSingle();
  if (cacheError) {
    console.error('cache lookup failed', cacheError.code, cacheError.message);
    return json(500, { error: 'server' });
  }
  if (cached) {
    await recordUsage(admin, {
      user_id: userId,
      kind: 'story',
      cache_hit: true,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    const quota = await readQuota(asUser);
    return json(200, {
      id: cached.id,
      title: cached.title,
      titleTr: cached.title_tr,
      paragraphs: cached.paragraphs,
      cached: true,
      remaining: quota?.remaining ?? null,
    });
  }

  // 4. The quota is enforced here, never in the app.
  const quota = await readQuota(asUser);
  if (!quota) {
    return json(500, { error: 'server' });
  }
  if (quota.remaining <= 0) {
    return json(429, { error: 'quota', remaining: 0, resetsAt: quota.resets_at });
  }

  // 5. Claude. Thinking is always on for this model; effort sets its depth.
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await anthropic.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: LENGTH_SPECS[request.length].maxTokens,
      // If a safety classifier declines, the API reruns the request on a fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: STORY_OUTPUT_SCHEMA },
      },
      // Identical for every request, so cached; the words and settings follow it.
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: buildUserPrompt(request) }],
    });
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error('claude request failed', status ?? String(error));
    return json(502, { error: 'upstream' });
  }

  // 6. Read the stop reason before the content: a refusal is still HTTP 200.
  //    Failed calls are logged but not counted, so our failure never costs
  //    the learner one of their stories.
  const { usage } = message;
  if (message.stop_reason === 'refusal') {
    console.warn('story declined', message.stop_details?.category ?? 'no category', usage.output_tokens);
    return json(502, { error: 'refusal' });
  }
  if (message.stop_reason === 'max_tokens') {
    console.warn('story cut off at max_tokens', usage.output_tokens);
    return json(502, { error: 'incomplete' });
  }
  const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  const story = parseStoryOutput(text);
  if (!story || countMarkedTargets(story, request.words) < requiredMarkedTargets(request.words.length)) {
    console.warn('story failed validation', usage.output_tokens);
    return json(502, { error: 'invalid_output' });
  }
  console.log('story generated', {
    model: message.model,
    cache_read: usage.cache_read_input_tokens,
    output: usage.output_tokens,
  });

  // 7. Count it, then keep it for the next person who asks for the same words.
  await recordUsage(admin, {
    user_id: userId,
    kind: 'story',
    cache_hit: false,
    input_tokens:
      usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
    output_tokens: usage.output_tokens,
    cost_usd: costUsd(message.model, usage),
  });

  const { data: inserted, error: insertError } = await admin
    .from('stories')
    .insert({
      user_id: userId,
      cache_key: cacheKey,
      level: request.level,
      length: request.length,
      genre: request.genre,
      word_ids: request.words.map((w) => w.id),
      title: story.title,
      title_tr: story.titleTr,
      paragraphs: story.paragraphs,
      model: message.model,
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
    })
    .select('id')
    .single();

  let id: string | undefined = inserted?.id;
  if (insertError) {
    // 23505: an identical request finished first; its row is the cached copy now.
    if (insertError.code !== '23505') {
      console.error('story insert failed', insertError.code, insertError.message);
    }
    const { data: existing } = await admin.from('stories').select('id').eq('cache_key', cacheKey).maybeSingle();
    id = existing?.id;
  }

  // The learner gets the story even if it couldn't be cached.
  return json(200, {
    id: id ?? crypto.randomUUID(),
    title: story.title,
    titleTr: story.titleTr,
    paragraphs: story.paragraphs,
    cached: false,
    remaining: Math.max(quota.remaining - 1, 0),
  });
});
