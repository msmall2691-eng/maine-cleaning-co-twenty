#!/usr/bin/env node
/**
 * Load The Maine Cleaning Co's live recurring book into Twenty.
 *
 * Reads `scripts/recurring-book.json` and creates the People, Service Locations
 * and Service Plans it describes. Run it as many times as you like: every record
 * is matched before it is written, so a second run reports "exists" instead of
 * creating a duplicate.
 *
 * Credentials come from the Twenty CLI's own config (`~/.twenty/config.json`),
 * the same file `twenty app:install` uses — there is no key to paste and none
 * is printed.
 *
 *   node scripts/import-recurring-book.mjs            # dry run, writes nothing
 *   node scripts/import-recurring-book.mjs --commit   # actually create records
 *
 * Crews are deliberately left off the plans. Assign a default crew in the CRM
 * once your crews exist — the nightly scheduler picks it up from there.
 */

import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMIT = process.argv.includes('--commit');
const HERE = dirname(fileURLToPath(import.meta.url));

/* ── Credentials ───────────────────────────────────────────────────────── */

/**
 * The CLI stores one entry per remote under `remotes`. With a single remote the
 * choice is obvious; with several, `--remote <name>` picks one rather than the
 * script guessing.
 */
const loadRemote = async () => {
  const path = join(homedir(), '.twenty', 'config.json');
  let config;

  try {
    config = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `Could not read ${path} (${error.code ?? error.message}). Run \`yarn twenty login\` first.`,
    );
  }

  const remotes = Object.entries(config.remotes ?? {});

  if (remotes.length === 0) {
    throw new Error(`No remotes in ${path}. Run \`yarn twenty login\` first.`);
  }

  const requested = argValue('--remote');
  const picked = requested
    ? remotes.find(([name]) => name === requested)
    : remotes.length === 1
      ? remotes[0]
      : null;

  if (!picked) {
    const names = remotes.map(([name]) => name).join(', ');

    throw new Error(
      requested
        ? `No remote named "${requested}". Available: ${names}`
        : `Several remotes configured (${names}). Pass --remote <name>.`,
    );
  }

  const [name, remote] = picked;

  if (!remote.apiUrl || !remote.apiKey) {
    throw new Error(`Remote "${name}" is missing apiUrl or apiKey. Run \`yarn twenty login\`.`);
  }

  return { name, apiUrl: remote.apiUrl.replace(/\/+$/, ''), apiKey: remote.apiKey };
};

const argValue = (flag) => {
  const index = process.argv.indexOf(flag);

  return index >= 0 ? process.argv[index + 1] : undefined;
};

/* ── REST client ───────────────────────────────────────────────────────── */

/**
 * Twenty wraps every REST response in `{ data: { <operation>: ... } }`. The
 * operation name varies by object and verb, so unwrap by position rather than
 * hard-coding a key per call.
 */
const unwrap = (json) => {
  const data = json?.data;

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const values = Object.values(data);

    if (values.length === 1) {
      return values[0];
    }
  }

  return data ?? json;
};

const makeClient = ({ apiUrl, apiKey }) => {
  const request = async (method, path, body) => {
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${apiKey}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const text = await response.text();

    if (!response.ok) {
      // The body carries Twenty's actual complaint (unknown field, bad select
      // option). Surfacing it beats a bare status code.
      throw new Error(`${method} ${path} → ${response.status}: ${text.slice(0, 600)}`);
    }

    return text ? unwrap(JSON.parse(text)) : null;
  };

  return {
    list: (plural, limit = 200) => request('GET', `/rest/${plural}?limit=${limit}`),
    create: (plural, record) => request('POST', `/rest/${plural}`, record),
    update: (plural, id, patch) => request('PATCH', `/rest/${plural}/${id}`, patch),
  };
};

/* ── Matching ──────────────────────────────────────────────────────────── */

const normalise = (value) => (value ?? '').trim().toLowerCase();

/** Digits only, so "(207) 576-5825" and "+12075765825" compare equal. */
const digitsOf = (value) => (value ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');

const findPerson = (people, customer) => {
  const email = normalise(customer.email);
  const phone = digitsOf(customer.phone);

  return (
    (email && people.find((p) => normalise(p.emails?.primaryEmail) === email)) ||
    (phone && people.find((p) => digitsOf(p.phones?.primaryPhoneNumber) === phone)) ||
    people.find(
      (p) =>
        normalise(p.name?.firstName) === normalise(customer.firstName) &&
        normalise(p.name?.lastName) === normalise(customer.lastName),
    ) ||
    null
  );
};

const findByName = (records, name) => records.find((r) => normalise(r.name) === normalise(name)) ?? null;

/* ── Record builders ───────────────────────────────────────────────────── */

const buildPerson = (customer) => ({
  name: { firstName: customer.firstName, lastName: customer.lastName },
  ...(customer.email ? { emails: { primaryEmail: customer.email } } : {}),
  ...(customer.phone
    ? {
        phones: {
          primaryPhoneNumber: digitsOf(customer.phone),
          primaryPhoneCallingCode: '+1',
          primaryPhoneCountryCode: 'US',
        },
      }
    : {}),
  // No `city` here on purpose: this workspace's Person object doesn't have one,
  // and the town is already on the Service Location's address, which is where
  // it actually matters for routing.
  //
  // Everyone in this file is an existing recurring client, not a fresh lead.
  leadSource: 'REPEAT_CLIENT',
});

/**
 * What a person already in Twenty is missing that BrightBase can supply.
 *
 * Additive only: a field already filled in Twenty is never rewritten, so the
 * script can't quietly clobber something Meg typed by hand.
 */
const buildEnrichment = (existing, customer) => {
  const patch = {};

  if (customer.phone && !existing.phones?.primaryPhoneNumber) {
    patch.phones = {
      primaryPhoneNumber: digitsOf(customer.phone),
      primaryPhoneCallingCode: '+1',
      primaryPhoneCountryCode: 'US',
    };
  }

  if (customer.email && !existing.emails?.primaryEmail) {
    patch.emails = { primaryEmail: customer.email };
  }

  return patch;
};

const buildLocation = (location, clientId) => ({
  name: location.name,
  serviceAddress: {
    addressStreet1: location.street,
    addressStreet2: '',
    addressCity: location.city,
    addressState: location.state,
    addressPostcode: location.postcode ?? '',
    addressCountry: 'United States',
  },
  propertyType: 'RESIDENTIAL',
  isActive: true,
  ...(location.entryMethod ? { entryMethod: location.entryMethod } : {}),
  ...(location.accessNotes ? { accessNotes: location.accessNotes } : {}),
  ...(clientId ? { clientId } : {}),
});

const buildPlan = (plan, serviceLocationId) => ({
  name: plan.name,
  frequency: plan.frequency,
  dayOfWeek: plan.dayOfWeek,
  startTime: plan.startTime,
  durationMinutes: plan.durationMinutes,
  crewSize: plan.crewSize,
  serviceType: plan.serviceType,
  status: 'ACTIVE',
  firstServiceDate: plan.firstServiceDate,
  autoGenerate: true,
  ...(serviceLocationId ? { serviceLocationId } : {}),
});

/* ── Main ──────────────────────────────────────────────────────────────── */

const main = async () => {
  const remote = await loadRemote();
  const client = makeClient(remote);
  const book = JSON.parse(await readFile(join(HERE, 'recurring-book.json'), 'utf8'));

  console.log(`Twenty:  ${remote.apiUrl}  (remote "${remote.name}")`);
  console.log(COMMIT ? 'Mode:    COMMIT — records will be created\n' : 'Mode:    dry run — nothing will be written\n');

  const [people, locations, plans] = await Promise.all([
    client.list('people'),
    client.list('serviceLocations'),
    client.list('servicePlans'),
  ]);

  const summary = { created: 0, existing: 0, enriched: 0 };
  const MARK = { created: '+', exists: '=', enriched: '~' };
  const note = (verb, label) => {
    if (verb === 'created') summary.created += 1;
    else if (verb === 'enriched') summary.enriched += 1;
    else summary.existing += 1;
    console.log(`  ${MARK[verb]} ${label}`);
  };

  /* People */
  console.log('People');
  const personIdByKey = new Map();

  for (const customer of book.customers) {
    const existing = findPerson(people, customer);
    const label = `${customer.firstName} ${customer.lastName}`;

    if (existing) {
      personIdByKey.set(customer.key, existing.id);

      // Google contacts sync brings the name and email but no phone. BrightBase
      // has the number these customers actually text from, so fill the gap —
      // without it the inbox can't tie their SMS to the right contact. Only
      // empty fields are touched; nothing already in Twenty is overwritten.
      const patch = buildEnrichment(existing, customer);

      if (Object.keys(patch).length > 0) {
        if (COMMIT) {
          Object.assign(existing, await client.update('people', existing.id, patch));
        }
        note('enriched', `${label} — added ${Object.keys(patch).join(', ')}${COMMIT ? '' : ' (would add)'}`);
      } else {
        note('exists', `${label} (already in Twenty)`);
      }

      continue;
    }

    if (!COMMIT) {
      note('created', `${label} (would create)`);
      continue;
    }

    const record = await client.create('people', buildPerson(customer));

    personIdByKey.set(customer.key, record.id);
    people.push(record);
    note('created', label);
  }

  /* Service Locations */
  console.log('\nService Locations');
  const locationIdByKey = new Map();

  for (const location of book.locations) {
    const existing = findByName(locations, location.name);

    if (existing) {
      locationIdByKey.set(location.key, existing.id);
      note('exists', `${location.name} (already in Twenty)`);
      continue;
    }

    if (!COMMIT) {
      note('created', `${location.name} (would create)`);
      continue;
    }

    const record = await client.create(
      'serviceLocations',
      buildLocation(location, personIdByKey.get(location.customerKey)),
    );

    locationIdByKey.set(location.key, record.id);
    locations.push(record);
    note('created', location.name);
  }

  /* Service Plans */
  console.log('\nService Plans');

  for (const plan of book.plans) {
    const existing = findByName(plans, plan.name);
    const cadence = `${plan.frequency.toLowerCase().replace(/_/g, ' ')}, ${plan.dayOfWeek.toLowerCase()} ${plan.startTime}`;

    if (existing) {
      note('exists', `${plan.name} (already in Twenty)`);
      continue;
    }

    if (!COMMIT) {
      note('created', `${plan.name} — ${cadence} (would create)`);
      continue;
    }

    const record = await client.create(
      'servicePlans',
      buildPlan(plan, locationIdByKey.get(plan.locationKey)),
    );

    plans.push(record);
    note('created', `${plan.name} — ${cadence}`);
  }

  console.log(
    `\n${COMMIT ? 'Created' : 'Would create'} ${summary.created} record(s), ` +
      `${COMMIT ? 'filled in' : 'would fill in'} missing details on ${summary.enriched}; ` +
      `${summary.existing} needed nothing.`,
  );

  if (!COMMIT) {
    console.log('Re-run with --commit to write them.');
  } else {
    console.log('Next: open Service Plans in the CRM and set a Default Crew on each one.');
  }
};

main().catch((error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});
