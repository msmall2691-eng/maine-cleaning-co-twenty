import type { RoutePayload } from 'twenty-sdk/logic-function';

/**
 * Read a logic function's arguments regardless of which trigger fired it.
 *
 * A function with only an HTTP route is handed a `RoutePayload` and reads
 * `event.body`. A function with only a tool or workflow trigger is handed its
 * schema fields directly. A function with *both* — send-message,
 * reschedule-job, update-job-status — gets whichever shape matches the caller,
 * and code written for one shape silently misreads the other.
 *
 * That is not theoretical. `send-message` declared its handler as
 * `{ conversationId, body }` and called `params.body.trim()`. Over the tool
 * trigger `body` was the message text and it worked. Over the HTTP route
 * `body` was the RoutePayload's body *object*, `.trim()` was not a function,
 * and every reply from the inbox died as a 500 with nothing useful in it.
 *
 * The two shapes are told apart by `headers`, which every route payload has and
 * no tool schema in this app declares.
 */
const isRoutePayload = (value: unknown): value is RoutePayload =>
  typeof value === 'object' && value !== null && 'headers' in value;

export const triggerParams = <T extends object>(payload: unknown): Partial<T> => {
  if (isRoutePayload(payload)) {
    return (payload.body ?? {}) as Partial<T>;
  }

  return (payload ?? {}) as Partial<T>;
};
