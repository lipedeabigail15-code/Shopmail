export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { shop, replyEmail, title, message, emails } = req.body;

    if (!emails || emails.length === 0) {
      return res.status(400).json({ error: 'No emails provided' });
    }

    if (emails.length > 1000) {
      return res.status(400).json({ error: 'Maximum is 1000 emails per send' });
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        sender: {
          name: shop || 'Shopmail',
          email: 'lipedeabigail14@gmail.com'
        },
        to: [{ email: 'lipedeabigail14@gmail.com' }],
        bcc: emails.map(e => ({ email: e.trim() })),
        replyTo: replyEmail ? { email: replyEmail } : undefined,
        subject: title || 'New Promo From Your Shop',
        htmlContent: `
          <div style="font-family: Arial; padding: 20px; max-width: 600px;">
            <h2>${title || ''}</h2>
            <p style="font-size: 16px; line-height: 1.6;">${message || ''}</p>
            <hr />
            <p>From: <b>${shop || ''}</b></p>
            <p>Reply to: ${replyEmail || ''}</p>
          </div>
        `
      })
    });

    if (!response.ok) {
      const error = await response.text();
      return res.status(500).json({ error: 'Brevo error: ' + error });
    }

    return res.status(200).json({ message: 'Sent successfully' });

  } catch (error) {
    return res.status(500).json({ error: 'Server error: ' + error.message });
  }
}
