import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

/**
 * One voice for the whole app.
 *
 * Every speaker button and the story reader go through this module, which
 * guarantees two things expo-speech alone does not:
 *   1. Only one thing speaks at a time. A new request stops the current one
 *      instead of queuing behind it (expo-speech's default is to queue).
 *   2. The UI can tell *what* is speaking — the `key` — so the right speaker
 *      icon lights up and the reader can highlight the current paragraph.
 *
 * Callbacks from a stopped utterance can arrive after the next one has
 * started. Every request therefore takes a fresh `run` number, and callbacks
 * from any older run are ignored.
 *
 * iOS note: on a physical device expo-speech is silent while the ring/silent
 * switch is on silent. That is platform behaviour, not a bug here.
 */

const VOICE: Speech.SpeechOptions = {
  language: 'en-US',
  // Slightly under normal speed: these are learners, but much slower sounds unnatural.
  rate: 0.92,
};

export type SpeechState = {
  /** What is speaking, or null when silent. */
  key: string | null;
  /** Index of the part being read, for multi-part requests (story paragraphs). */
  index: number;
};

const IDLE: SpeechState = { key: null, index: 0 };

let state: SpeechState = IDLE;
let run = 0;
const listeners = new Set<() => void>();

function emit(next: SpeechState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reads `parts` one after another under a single key. */
export function speakSequence(parts: readonly string[], key: string): void {
  const current = ++run;
  const queue = parts.map((p) => p.trim()).filter((p) => p.length > 0);

  if (queue.length === 0) {
    emit(IDLE);
    return;
  }

  const finish = () => {
    if (current === run) {
      emit(IDLE);
    }
  };

  const step = (i: number) => {
    if (current !== run) {
      return;
    }
    const text = queue[i];
    if (text === undefined) {
      finish();
      return;
    }
    emit({ key, index: i });
    Speech.speak(text, {
      ...VOICE,
      onDone: () => step(i + 1),
      onStopped: finish,
      onError: finish,
    });
  };

  // Light the icon immediately; the stop round-trip can take a frame or two.
  emit({ key, index: 0 });

  // Wait for stop to settle before speaking. Otherwise a late native stop can
  // flush the queue *after* the new utterance was added and silence it.
  Speech.stop().then(
    () => step(0),
    () => step(0),
  );
}

export function speak(text: string, key: string): void {
  speakSequence([text], key);
}

export function stopSpeaking(): void {
  run++;
  emit(IDLE);
  void Speech.stop();
}

/** The speaker-button behaviour: tap to play, tap again to stop. */
export function toggleSpeech(parts: string | readonly string[], key: string): void {
  if (state.key === key) {
    stopSpeaking();
    return;
  }
  speakSequence(typeof parts === 'string' ? [parts] : parts, key);
}

export function useSpeechState(): SpeechState {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}

/** Narrow subscription: re-renders only when this key starts or stops. */
export function useIsSpeaking(key: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.key === key,
    () => false,
  );
}
