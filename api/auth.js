import crypto from 'crypto';
import { sql } from '@vercel/postgres';
const SECRET = process.env.JWT_SECRET || process.env.AUTH_SECRET || 'dev-secret-change-me';

function b64url(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function makeToken(email) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
  return payload + '.' + sig;
}

function verifyToken(token) {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  const expected = b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
  if (sig !== expected) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (data.exp < Date.now()) return null;
  return data.email;
}

export default async function handler(req, res) {
 if (req.method === 'GET') {
  const email = verifyToken(req.query.token);
  if (!email) return res.status(400).json({ error: 'Invalid or expired token' });

  await sql`UPDATE users SET verified = true, verification_token = NULL WHERE email = ${email}`;

  // Welcome email AFTER verification
  try {
    const users = await sql`SELECT name FROM users WHERE email = ${email}`;
    const name = users.length ? users[0].name : '';

    const welcomeHtml = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px"><h1>Welcome to Shopmail!</h1><p>Hi ' + (name || '') + ',</p><p>Your email is verified and your account is ready.</p><p>You can now log in to Shopmail and start sending <b>bulk emails</b> to your contacts - fast, easy, and all in one place.</p><a href="https://shopmail-murex.vercel.app/" style="display:inline-block;background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:8px;margin-top:16px;">Start Sending Bulk Mail</a><p style="margin-top:20px;color:#666;font-size:13px;">Happy sending!<br>- The Shopmail Team</p></div>';

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Shopmail', email: 'hello.shopmailsupport@gmail.com' },
        to: [{ email: email }],
        subject: 'Welcome to Shopmail 🎉',
        htmlContent: welcomeHtml
      })
    });
  } catch (e) {
    console.log('Welcome email failed:', e.message);
  }

  return res.status(200).json({ ok: true, email: email });
}
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { email, name } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email required' });

   // Check if email already exists
try {
 const { rows: existing } = await sql`SELECT email, verified FROM users WHERE email = ${email}`;
  if (existing.length > 0 && existing[0].verified) {
    return res.status(409).json({ error: 'Email already exists. Please log in instead.' });
  }
  if (existing.length === 0) {
    await sql`INSERT INTO users (email, name, verified) VALUES (${email}, ${name || ''}, false)`;
  }
} catch (e) {
  console.log('DB check failed:', e.message);
}

    const token = makeToken(email);
   const link = 'https://shopmail-murex.vercel.app/api/auth?token=' + token;
    const htmlContent = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px"><h1>Verify your email</h1><p>Click the button below to verify your email:</p><a href="' + link + '" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none">Verify my account</a></div>';

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
       sender: { name: 'Shopmail', email: 'hello.shopmailsupport@gmail.com' },
        to: [{ email }],
        subject: 'Verify your Shopmail account',
        htmlContent
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.log('Brevo error:', errText);
      return res.status(500).json({ error: 'Failed to send verification email', detail: errText });
    }

    return res.status(200).json({ ok: true, message: 'Verification email sent' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error', detail: String(e) });
  }
}
