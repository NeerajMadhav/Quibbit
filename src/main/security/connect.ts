/** OpenRouter browser sign-in (OAuth with PKCE). The user approves in their own browser; no key is copied by hand. */
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const page = (t: string, b: string) => `<!doctype html><meta charset="utf-8"><title>Quibbit</title><body style="font:18px system-ui;display:grid;place-items:center;height:90vh;background:#e8f3f1;color:#12302f"><main><h1>${t}</h1><p>${b}</p></main>`;

export async function connectOpenRouter(open: (url: string) => Promise<void>, signal: AbortSignal, origin = 'https://openrouter.ai'): Promise<string> {
  const verifier = randomBytes(48).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url'), state = randomBytes(16).toString('hex');
  const server = createServer();
  try {
    await new Promise<void>((ok, bad) => { server.once('error', bad); server.listen(0, '127.0.0.1', ok); });
    const callback = `http://localhost:${(server.address() as AddressInfo).port}/connected`;
    const code = new Promise<string>((ok, bad) => {
      signal.addEventListener('abort', () => bad(new Error('Sign-in was not finished. Press Connect to try again.')), { once: true });
      server.on('request', (req, res) => {
        const url = URL.parse(req.url ?? '/', 'http://localhost'); res.setHeader('content-type', 'text/html; charset=utf-8'); res.setHeader('connection', 'close');
        // Only the page this app opened knows the state value.
        if (url?.pathname !== '/connected' || url.searchParams.get('state') !== state || !url.searchParams.get('code')) { res.statusCode = 400; res.end(page('Not connected', 'Please press Connect in Quibbit again.')); return; }
        res.end(page('Connected!', 'You can close this tab and go back to Quibbit.')); ok(url.searchParams.get('code')!);
      });
    });
    code.catch(() => {});
    await open(`${origin}/auth?${new URLSearchParams({ callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256', key_label: 'Quibbit', state })}`);
    const proof = await code, r = await fetch(`${origin}/api/v1/auth/keys`, { method: 'POST', signal, redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: proof, code_verifier: verifier, code_challenge_method: 'S256' }) }).catch(() => { throw new Error(signal.aborted ? 'Sign-in was not finished. Press Connect to try again.' : 'I can’t reach OpenRouter. Check your internet, then try again.'); });
    const { key } = (r.ok ? await r.json().catch(() => null) : null) as { key?: unknown } | null ?? {}; if (typeof key !== 'string' || !/^[\x21-\x7E]{8,400}$/.test(key)) throw new Error('OpenRouter did not finish the sign-in. Please try again.');
    return key;
  } finally { server.closeAllConnections(); server.close(); }
}
