import { defineSkill } from 'twenty-sdk/define';

import { SKILL_ONBOARD_CLIENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/** The order the records have to be created in, and why it is that order. */
export default defineSkill({
  universalIdentifier: SKILL_ONBOARD_CLIENT_UNIVERSAL_IDENTIFIER,
  name: 'onboard-a-client',
  label: 'Set up a new client',
  icon: 'IconUserPlus',
  description: 'Turn an agreed job into a client, a property and a standing schedule.',
  content: `Use this when a new client has agreed to regular cleaning, or an existing one adds a property.

## The order matters

1. **Person** — the client. Check for them first: an enquiry through the website or a text will already have created one, and a second record splits their history in half. Match on email, then phone, then name.
2. **Service Location** — the property. Address, entry method and code, pets, parking, anything the crew needs to get in. A client with two houses gets two of these.
3. **Service Plan** — the standing agreement on that property: frequency, weekday, start time, how long it takes, how many cleaners. Set **First Service Date** to the first real visit; every future one is counted from there.
4. **Generate the visits.** The nightly scheduler will pick the plan up on its own, but running it immediately means the board is right now rather than tomorrow.

Creating a plan before the property, or a property before the client, leaves records with nothing attached — and nothing on the dispatch board will show a name.

## Getting the plan right

- **Frequency** — weekly, every 2 / 3 / 4 weeks, monthly, quarterly, one time. Every 4 weeks and monthly are different: four-weekly holds the weekday and gives 13 visits a year, monthly holds the date and gives 12. Ask which they agreed if it is not obvious.
- **Day of week** must match the first service date, or the first visit will land somewhere nobody expects.
- **Cleaners needed** drives the crew capacity warnings later. Guessing low here shows up as an over-booked day months from now.
- **Price per visit** — set it if it is known. Without it the CRM cannot say what a week is worth.

## Short-term rentals

If the property is a vacation rental, ask for the booking calendar (.ics) link from Airbnb, VRBO or their channel manager, and put it on the Service Location with the turnover start time and length. Turnovers then appear from the bookings themselves and need no plan at all.

## Before you finish

Read the plan back in plain language — "every other Thursday at 9am, 3 hours, two cleaners, starting the 20th" — and wait for confirmation. It is much cheaper to correct now than after two months of visits exist.`,
});
