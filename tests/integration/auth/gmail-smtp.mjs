import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:tls';
import nodemailer from 'nodemailer';
import { localCertificate } from '../../../scripts/dev/certificate-local.mjs';
import { gmailTransport } from '../../../src/shared/mail/gmail-smtp.mjs';
import { verifyGmail } from '../../../scripts/dev/gmail-setup.mjs';
import { supportMailer } from '../../../src/shared/mail/mail-relay.mjs';
import { recoveryMailer } from '../../../src/modules/identity/recovery.service.mjs';

// A loopback-only SMTP fixture. It never reads .env or contacts a mail provider.
const dir = await mkdtemp(path.join(tmpdir(), 'momevia-smtp-'));
const config = { gmailUser: 'mailbox@example.test', gmailAppPassword: 'abcd efgh ijkl mnop' };
const original = nodemailer.createTransport;
const letters = [];
const sockets = new Set();
let server, logins = 0;
try {
  const files = localCertificate(dir);
  const cert = await readFile(files.certFile);
  server = createServer({ cert, key: await readFile(files.keyFile) }, socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    const write = message => socket.write(message + '\r\n');
    write('220 localhost ESMTP');
    let input = '', data = null, signedIn = false, recipient;
    socket.on('data', chunk => {
      input += chunk;
      while (input.includes('\r\n')) {
        const line = input.slice(0, input.indexOf('\r\n'));
        input = input.slice(line.length + 2);
        if (data !== null) {
          if (line !== '.') { data.push(line); continue; }
          letters.push({ recipient, body: data.join('\r\n') });
          data = null;
          write('250 accepted');
        } else if (line.startsWith('EHLO ')) write('250-localhost\r\n250 AUTH PLAIN');
        else if (line.startsWith('AUTH PLAIN ')) {
          const auth = Buffer.from(line.slice(11), 'base64').toString().split('\0');
          signedIn = auth[1] === config.gmailUser && auth[2] === 'abcdefghijklmnop';
          if (signedIn) logins++;
          write(signedIn ? '235 authenticated' : '535 auth failed');
        } else if (line === 'QUIT') socket.end('221 bye\r\n');
        else if (!signedIn) write('530 login required');
        else if (line === 'MAIL FROM:<mailbox@example.test>') write('250 OK');
        else if (line.startsWith('RCPT TO:')) { recipient = line; write('250 OK'); }
        else if (line === 'DATA') { data = []; write('354 send data'); }
        else write('500 unexpected command');
      }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  nodemailer.createTransport = options => {
    assert.equal(options.host, 'smtp.gmail.com');
    assert.equal(options.secure, true);
    return original({ ...options, host: '127.0.0.1', port: server.address().port,
      tls: { ...options.tls, ca: cert, servername: 'localhost' } });
  };
  await verifyGmail(config);
  assert.equal(letters.length, 0);
  await assert.rejects(gmailTransport({ ...config, gmailAppPassword: 'wrongwrongwrongx' }).verify(), { code: 'EAUTH' });
  for (const send of [supportMailer(config), recoveryMailer(config)]) {
    await send({ to: 'reader@example.test', subject: 'Thông báo Momevia', text: 'QA-test-code-12345678' });
  }
  assert.equal(logins, 3);
  assert.equal(letters.length, 2);
  for (const { recipient, body } of letters) {
    assert.equal(recipient, 'RCPT TO:<reader@example.test>');
    assert.match(body, /From: Momevia <mailbox@example\.test>/);
    assert.match(body, /QA-test-code-12345678/);
    assert.doesNotMatch(body, /abcdefghijklmnop/);
  }
  console.log('PASS local TLS SMTP, verify without sending, reject bad login, support and recovery delivery');
} finally {
  nodemailer.createTransport = original;
  for (const socket of sockets) socket.destroy();
  server?.close();
  await rm(dir, { recursive: true, force: true });
}
