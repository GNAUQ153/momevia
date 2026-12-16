import nodemailer from 'nodemailer';

const address = value => typeof value === 'string' && value.length <= 254 &&
  /^[a-z0-9_+%.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value) && !/[\r\n]/.test(value);

export function gmailCredentials({ gmailUser, gmailAppPassword }) {
  const user = gmailUser?.trim().toLowerCase();
  // Google displays the app password in groups of four characters.
  const pass = gmailAppPassword?.replace(/ /g, '');
  if (!address(user) || !/^[a-z0-9]{16}$/i.test(pass || '')) return null;
  return { user, pass };
}

export function gmailTransport(config, createTransport = nodemailer.createTransport) {
  const auth = gmailCredentials(config);
  if (!auth) return null;
  const transport = createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth,
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000, dnsTimeout: 5000,
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
  });
  return {
    verify: () => transport.verify(),
    async send({ to, subject, text }) {
      if (!address(to) || typeof subject !== 'string' || /[\r\n]/.test(subject) || typeof text !== 'string')
        throw new Error('Invalid outgoing email.');
      const message = {
        from: { name: 'Momevia', address: auth.user },
        to: { address: to }, envelope: { from: auth.user, to: [to] }, subject, text,
      };
      try {
        const result = await transport.sendMail(message);
        if (result.accepted?.length !== 1 || result.rejected?.length) throw new Error();
      } catch {
        // SMTP error objects can contain addresses and provider response text.
        throw new Error('Gmail did not confirm acceptance.');
      }
    },
  };
}
