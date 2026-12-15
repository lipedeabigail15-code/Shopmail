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
      to: [{ email }],
      subject: 'Your Shopmail login link',
      htmlContent: `<p>Click to log in to Shopmail:</p><p><a href="${link}">Log in to Shopmail</a></p><p>This link expires in 15 minutes.</p>`
    })
  });

  if (!response.ok) return res.status(500).json({ error: 'Failed to send email' });
  return res.status(200).json({ ok: true });
}
