import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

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
    if (!email) return res.status(401).json({ error: 'Invalid or expired link' });
    return res.status(200).json({ ok: true, email });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { email, name } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email required' });

    const token = makeToken(email);
    const link = 'https://shopmail-rho.vercel.app/?token=' + token;
    const htmlContent = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px"><h1>Verify your email</h1><p>Click the button below to verify your email:</p><a href="' + link + '" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none">Verify my account</a></div>';

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'Shopmail', email: 'shopmailservices@gmail.com' },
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
