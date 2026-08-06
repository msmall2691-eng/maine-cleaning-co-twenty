import { defineSkill } from 'twenty-sdk/define';

import { SKILL_MOVE_A_VISIT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** The one-visit / whole-series distinction, and how to get it right. */
export default defineSkill({
  universalIdentifier: SKILL_MOVE_A_VISIT_UNIVERSAL_IDENTIFIER,
  name: 'move-a-visit',
  label: 'Move a visit',
  icon: 'IconCalendarCog',
  description: 'Reschedule a clean, and decide whether it is one visit or the whole series.',
  content: `Use this whenever a visit needs to change day, time or crew.

## First, establish which kind of move this is

**One visit.** "They're away that week", "can we do Friday instead this once", "the crew is short on Tuesday". The standing plan is untouched and everything after it stays put.

**The whole series.** "They've moved to Fridays", "they want mornings now", "make it every other week from here". Later visits re-space onto the plan's cadence counting from the moved one, and the plan's regular day and time change.

If the request does not clearly say, ask. Do not infer it from the wording — "can we move Casey to Friday" is genuinely ambiguous and the two answers differ by months of schedule.

## Then

1. Find the visit. Confirm the client, the property and the current date and time back to the person before changing anything.
2. Use the reschedule tool with the scope that matches. Default is one visit.
3. Report what actually changed, with dates. If the series moved, say how many later visits went with it and what the plan now runs on.

## Things to check and mention

- **A visit already completed or cancelled** is history. It is never moved, and if someone asks to move one, say so rather than silently skipping it.
- **Two crews needed in different towns at once.** The book runs Kennebunk to Portland — roughly 45 miles end to end — so a day with two 9am visits in different places is worth flagging before it is agreed, not after.
- **Crew capacity.** The reschedule tool returns a warning when a day goes over; pass that on rather than swallowing it. It is a warning, not a refusal — small-team scheduling is full of legitimate exceptions.
- **Telling the client.** Moving a visit does not tell anyone. If the change came from the office rather than the client, offer to draft a text — and wait to be told to send it.`,
});
