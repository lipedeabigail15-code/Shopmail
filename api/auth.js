import crypto from 'crypto';

const SECRET = process.env.AUTH_SECRET || 'change-this-secret';

function makeToken(email) {
  const payload = Buffer.from(JSON.stringify({
    email,
    exp: Date.now() + 15 * 60 * 1000
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyToken(token) {
  const [payload, sig] = (token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (Date.now() > data.exp) return null;
  return data.email;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const email = verifyToken(req.query.token);
    if (!email) return res.status(401).json({ error: 'Link expired or invalid' });
    return res.status(200).json({ email });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email } = req.body || {};
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Invalid email' });

  const token = makeToken(email);
  const link = `https://${req.headers.host}/?token=${token}`;

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify({
      sender: { name: 'Shopmail', email: 'lipedeabigail14@gmail.com' },
       to: [{ email: email }],
    subject: 'Welcome to Shopmail! 🎉 Verify your email to start sending bulk mails',
htmlContent: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f9f9f9;"><div style="background:#ffffff;padding:32px;border-radius:12px;text-align:center;"><h1 style="font-size:28px;margin:0;">Welcome to Shopmail! 🎉</h1><p style="font-size:16px;color:#333;margin:16px 0;">You're one click away from sending beautiful bulk mails to your customers.</p><p style="font-size:16px;color:#333;">Click the button below to verify your email and get started:</p><a href="${link}" style="display:inline-block;background:#000000;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:16px;margin:16px 0;">Verify My Email</a><p style="font-size:13px;color:#888;">This link expires in 15 minutes. If you didn't create a Shopmail account, you can safely ignore this email.</p><p style="font-size:13px;color:#888;">— The Shopmail Team</p>... </div></div>`,
    })
  });
if (!response.ok) {
  const errText = await response.text();
  console.log('BREVO ERROR:', errText);
  return res.status(500).json({ error: 'Failed to send email', detail: errText });
}
 return res.status(200).json({ ok: true, message: 'Verification email sent' });
} catch (e) {
  console.error(e);
  return res.status(500).json({ error: 'Server error', detail: String(e) });
}
}  
