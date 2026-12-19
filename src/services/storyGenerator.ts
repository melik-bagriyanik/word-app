import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

import { logError } from '@/lib/logger';
import { ensureSession } from '@/services/auth';
import {
  type GenerateStoryInput,
  type GenerateStoryResult,
  type InvokeOutcome,
  parseQuota,
  runStoryGeneration,
  type StoryBackend,
  type StoryQuota,
} from '@/services/storyCore';
import { isBackendConfigured, supabase } from '@/services/supabase';

/**
 * Story generation — the app's only call to a language model, made by the
 * `generate-story` Edge Function (supabase/functions/generate-story). The
 * Claude key lives in that function's secrets; the app sends the learner's
 * own session token, which is what the daily quota counts.
 *
 * Without a backend (no EXPO_PUBLIC_SUPABASE_URL) every story is a sample
 * written on the device, and the screens say so.
 *
 * The flow itself is in storyCore.ts, free of I/O, so it is unit-tested.
 */

export {
  composeMockStory,
  countMarkedTargets,
  parseDraft,
  STORY_ERROR_MESSAGES,
  StoryGenerationError,
  type GenerateStoryInput,
  type GenerateStoryResult,
  type StoryErrorKind,
  type StoryQuota,
} from '@/services/storyCore';

/** True when stories come from the model rather than the built-in sample writer. */
export const isStoryBackendConfigured = isBackendConfigured;

/** The Edge Function's failures, turned into plain data the flow can reason about. */
async function toOutcome(error: unknown): Promise<InvokeOutcome> {
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // A proxy's HTML error page, or an empty body: the status still tells.
    }
    return { ok: false, type: 'http', status: response.status, body };
  }
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return { ok: false, type: 'network' };
  }
  logError(error, { where: 'storyGenerator.invoke' });
  return { ok: false, type: 'unknown' };
}

function supabaseBackend(client: NonNullable<typeof supabase>): StoryBackend {
  return {
    ensureSession: async () => (await ensureSession()) !== null,
    invoke: async (body, signal) => {
      const { data, error } = await client.functions.invoke('generate-story', { body, signal });
      return error ? toOutcome(error) : { ok: true, data };
    },
  };
}

const backend: StoryBackend | null = supabase ? supabaseBackend(supabase) : null;

export function generateStory(input: GenerateStoryInput): Promise<GenerateStoryResult> {
  return runStoryGeneration(input, backend);
}

/**
 * "Bugün 2 hikâye kaldı": the same count the server enforces, read with the
 * learner's own token. Null without a backend, offline, or before there is
 * a session to ask as — the screen then simply doesn't show a number.
 */
export async function fetchStoryQuota(): Promise<StoryQuota | null> {
  if (!supabase) {
    return null;
  }
  try {
    if ((await ensureSession()) === null) {
      return null;
    }
    const { data, error } = await supabase.rpc('story_quota');
    if (error) {
      logError(error, { where: 'storyGenerator.quota' });
      return null;
    }
    return parseQuota(data);
  } catch (error) {
    logError(error, { where: 'storyGenerator.quota' });
    return null;
  }
}
