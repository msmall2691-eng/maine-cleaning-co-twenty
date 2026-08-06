import { defineSkill } from 'twenty-sdk/define';

import { SKILL_WEEK_AHEAD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** The Monday-morning look at the week, as something you can just ask for. */
export default defineSkill({
  universalIdentifier: SKILL_WEEK_AHEAD_UNIVERSAL_IDENTIFIER,
  name: 'week-ahead',
  label: 'Look at the week ahead',
  icon: 'IconCalendarWeek',
  description: "What is on, what it is worth, and what is about to go wrong.",
  content: `Use this for "how does this week look", "what's on", or a Monday morning catch-up.

## Lead with the shape of the week

Visits per day, who they are for, and which crew. Short. Somebody reading this on a phone between jobs wants to know whether the week is normal before they want the detail.

## Then the things that need a decision

In this order, because this is the order they cost money:

1. **Unassigned visits.** A clean with no crew is not scheduled, it is hoped for.
2. **Clients waiting on a reply.** Anyone in WAITING_ON_US, with how long. A quoted lead who has been ignored for a week is a lost job.
3. **Days that cannot physically happen.** Two visits needing the same crew at once, or two crews needed in different towns at the same hour. The book runs Kennebunk to Portland — a Tuesday with 9am in Kennebunk and 9am in Gorham is not a scheduling preference, it is an impossibility.
4. **Cadence gaps.** A recurring client whose next visit is further out than their plan implies, usually because one visit got moved and the rest did not follow.
5. **What the week is worth**, if plans carry prices. If they do not, say the number is unavailable rather than estimating one.

## Tone and length

Under twenty lines. Facts, names, dates. No preamble, no encouragement, no summary of the summary. If everything is fine, say the week looks clear and stop — a short brief is a good brief, and padding it teaches people not to read it.`,
});
