import { describe, expect, it } from 'vitest';
import type { RoutePayload } from 'twenty-sdk/logic-function';

import { isAuthorised } from 'src/logic-functions/web-form-intake.logic-function';

const SECRET = 'a-long-shared-secret-value';

/** Minimal RoutePayload — only `headers` is read by `isAuthorised`. */
const withHeaders = (headers: Record<string, string | undefined>) =>
  ({ headers }) as unknown as RoutePayload;

describe('isAuthorised', () => {
  it('accepts the Authorization: Bearer form the website sends', () => {
    expect(isAuthorised(withHeaders({ authorization: `Bearer ${SECRET}` }), SECRET)).toBe(true);
  });

  it('is case-insensitive on the Bearer keyword and tolerates extra whitespace', () => {
    expect(isAuthorised(withHeaders({ authorization: `bearer ${SECRET}` }), SECRET)).toBe(true);
    expect(isAuthorised(withHeaders({ authorization: `  Bearer   ${SECRET}  ` }), SECRET)).toBe(true);
  });

  it('accepts the X-Form-Secret header for anything else posting here', () => {
    expect(isAuthorised(withHeaders({ 'x-form-secret': SECRET }), SECRET)).toBe(true);
  });

  it('rejects a wrong secret on either header', () => {
    expect(isAuthorised(withHeaders({ authorization: 'Bearer nope' }), SECRET)).toBe(false);
    expect(isAuthorised(withHeaders({ 'x-form-secret': 'nope' }), SECRET)).toBe(false);
  });

  it('rejects the bare secret without the Bearer prefix', () => {
    // Guards against a lax regex that would accept any Authorization value.
    expect(isAuthorised(withHeaders({ authorization: SECRET }), SECRET)).toBe(false);
  });

  it('rejects a different scheme carrying the right secret', () => {
    expect(isAuthorised(withHeaders({ authorization: `Basic ${SECRET}` }), SECRET)).toBe(false);
  });

  it('rejects when no auth header is present at all', () => {
    expect(isAuthorised(withHeaders({}), SECRET)).toBe(false);
  });

  it('never authorises against an empty configured secret', () => {
    // Without an explicit guard, `constantTimeEquals('', '')` is true — so a
    // request carrying no auth header at all would be let through the moment
    // the secret went unset. The handler 503s before reaching here, but this
    // must not depend on that.
    expect(isAuthorised(withHeaders({}), '')).toBe(false);
    expect(isAuthorised(withHeaders({ 'x-form-secret': '' }), '')).toBe(false);
    expect(isAuthorised(withHeaders({ authorization: 'Bearer ' }), '')).toBe(false);
  });
});
