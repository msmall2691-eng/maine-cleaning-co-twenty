#!/usr/bin/env node
/**
 * Mint the refresh token that lets the CRM send email as the office mailbox.
 *
 * Run this on your own machine, signed in as the mailbox you want replies to
 * come from. It opens Google's consent screen, catches the redirect on
 * localhost, and prints one value to paste into Railway. Nothing is uploaded
 * anywhere and nothing is written to disk.
 *
 *   node scripts/mint-gmail-token.mjs --client-id <id> --client-secret <secret>
 *
 * The client id and secret are the ones the CRM already uses for Google
 * sign-in (AUTH_GOOGLE_CLIENT_ID / AUTH_GOOGLE_CLIENT_SECRET in Railway). In
 * the Google Cloud console, that OAuth client needs
 *
 *     http://localhost:8977/callback
 *
 * added under "Authorised redirect URIs" before this will work.
 */

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

const PORT = 8977;
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const arg = (flag) => {
  const index = process.argv.indexOf(flag);

  return index >= 0 ? process.argv[index + 1] : undefined;
};

const clientId = arg('--client-id');
const clientSecret = arg('--client-secret');

if (!clientId || !clientSecret) {
  console.error(
    'Usage: node scripts/mint-gmail-token.mjs --client-id <id> --client-secret <secret>',
  );
  process.exit(1);
}

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
    // Both are required to get a refresh token back: offline asks for one, and
    // consent forces a fresh one even if this account has approved before.
    access_type: 'offline',
    prompt: 'consent',
  }).toString();

const exchange = async (code) => {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
    }).toString(),
  });

  return response.json();
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname !== '/callback') {
    res.writeHead(404).end();

    return;
  }

  const error = url.searchParams.get('error');
  const code = url.searchParams.get('code');

  if (error || !code) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end(`Authorisation failed: ${error ?? 'no code returned'}`);
    console.error(`\nAuthorisation failed: ${error ?? 'no code returned'}`);
    server.close();
    process.exit(1);
  }

  const payload = await exchange(code);

  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(
    '<h2>Done — you can close this tab.</h2><p>The refresh token is printed in your terminal.</p>',
  );

  if (!payload.refresh_token) {
    console.error(
      `\nGoogle did not return a refresh token. Response: ${JSON.stringify(payload).slice(0, 400)}`,
    );
    server.close();
    process.exit(1);
  }

  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('Set these two variables on BOTH Railway services (twenty and the worker):\n');
  console.log(`GMAIL_REFRESH_TOKEN = ${payload.refresh_token}`);
  console.log('GMAIL_SENDER        = office@mainecleaningco.com');
  console.log('\nTreat the refresh token like a password. It does not expire on');
  console.log('its own — revoke it at myaccount.google.com/permissions if needed.');
  console.log('─────────────────────────────────────────────────────────────\n');

  server.close();
  process.exit(0);
});

server.listen(PORT, () => {
  console.log('Opening Google to ask for permission to send mail as this account…');
  console.log(`If nothing opens, paste this into your browser:\n\n${authUrl}\n`);

  const opener =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', authUrl]]
    : process.platform === 'darwin' ? ['open', [authUrl]]
    : ['xdg-open', [authUrl]];

  spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).unref();
});
