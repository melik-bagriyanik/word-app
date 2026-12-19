/**
 * Error reporting, behind one function so the app never imports a vendor SDK
 * directly. Today it logs in development and stays silent in production;
 * wiring Sentry (plan §2) means filling in `report` below — nothing else in
 * the app changes.
 *
 * Never pass user-entered text or anything personal in `context`.
 */

type Reporter = (error: unknown, context?: Record<string, string | number | boolean>) => void;

let report: Reporter = (error, context) => {
  if (__DEV__) {
    console.warn('[lexio]', context ?? '', error);
  }
};

export function logError(error: unknown, context?: Record<string, string | number | boolean>): void {
  try {
    report(error, context);
  } catch {
    // Reporting must never be the thing that crashes the app.
  }
}

/** Swap the reporter, e.g. `setReporter((e, ctx) => Sentry.captureException(e, { extra: ctx }))`. */
export function setReporter(next: Reporter): void {
  report = next;
}
