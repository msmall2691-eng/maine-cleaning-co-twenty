import { defineSkill } from 'twenty-sdk/define';

import { SKILL_TRIAGE_INBOX_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** Working the inbox down to zero without sending anything unasked. */
export default defineSkill({
  universalIdentifier: SKILL_TRIAGE_INBOX_UNIVERSAL_IDENTIFIER,
  name: 'triage-inbox',
  label: 'Triage the inbox',
  icon: 'IconInbox',
  description: 'Work through threads waiting on a reply and draft the answers.',
  content: `Use this when asked to catch up on the inbox, see who is waiting, or draft replies.

## Order of work

1. Find conversations with status WAITING_ON_US, oldest first. Time waiting is the ranking, not channel or name — the person who has been ignored longest is the one at risk of leaving.
2. For each, read the last few messages in the thread. Answer what was actually asked, not what the subject line implies.
3. Check the client's record before drafting: their next scheduled visit, their property, whether they are on a standing plan. Half the questions in this inbox are answered by the schedule.

## Drafting

Write as the owner of a small local company would: plain, warm, specific, no marketing voice and no apology theatre. Two or three sentences. Give the concrete fact — the date, the time, the answer — rather than a promise to look into it.

Where a visit is involved, name it: "we've got you down for Thursday the 20th at 9:10."

## Sending

Show every draft and wait. Send only when told to, one at a time unless explicitly told to send a batch. If a client has opted out of texts, say so and suggest email instead — do not try another route to the same person.

## Worth flagging

- A thread waiting more than a day or two, especially one asking whether a crew is coming.
- Someone asking about a visit that is not on the schedule at all — that is usually a booking that never got created, not a confused client.
- The same question from several clients in a week. That is a signal about the business, not about the inbox.`,
});
