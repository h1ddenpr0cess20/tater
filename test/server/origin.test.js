import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { allowedHost, fromThisMachine, sameOrigin } from '../../src/server/origin.js';

const here = (remoteAddress, headers) => ({ headers, socket: { remoteAddress } });

describe('origin', () => {
  it('lets a request with no origin through only from this machine', () => {
    for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      assert.equal(sameOrigin(here(address, { host: 'localhost:5173' })), true, address);
    }
    /** A stranger on the wifi with curl: no browser, so no Origin to check. */
    assert.equal(sameOrigin(here('192.168.1.23', { host: '192.168.1.10:5173' })), false);
    assert.equal(sameOrigin({ headers: { host: 'localhost:5173' } }), false, 'no socket, no proof');
  });

  it('still lets this page through from a phone on the wifi', () => {
    const headers = { host: '192.168.1.10:5173', origin: 'https://192.168.1.10:5173' };
    assert.equal(sameOrigin(here('192.168.1.23', headers)), true);
  });

  it('turns away a rebinding page, even though its origin matches its host', () => {
    const headers = { host: 'attacker.example:5173', origin: 'http://attacker.example:5173' };
    assert.equal(sameOrigin(here('127.0.0.1', headers)), false);
    assert.equal(sameOrigin(here('127.0.0.1', headers), { allowedHosts: ['attacker.example'] }), true,
      'unless the name was allowed on purpose');
  });

  it('knows which names are this machine', () => {
    for (const host of ['localhost:5173', 'app.localhost', '127.0.0.1:5173', '[::1]:5173', '192.168.1.10', 'LOCALHOST']) {
      assert.equal(allowedHost(host), true, host);
    }
    for (const host of [undefined, '', 'evil.example', 'localhost.evil.example', '127.0.0.1.nip.io']) {
      assert.equal(allowedHost(host), false, String(host));
    }
    assert.equal(allowedHost('tater.lan:5173', ['tater.lan']), true);
  });

  it('reads the address over HTTP/2 as well', () => {
    assert.equal(fromThisMachine({ stream: { session: { socket: { remoteAddress: '::1' } } } }), true);
    assert.equal(fromThisMachine({ socket: { remoteAddress: '10.0.0.4' } }), false);
  });
});
