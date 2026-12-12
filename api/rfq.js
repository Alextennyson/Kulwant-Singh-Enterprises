const { createHash, createHmac } = require('node:crypto');

const limit = 2 * 1024 * 1024;
const requiredEnv = ['KS_RFQ_GOOGLE_URL', 'KS_RFQ_SHARED_SECRET'];
const fieldNames = [
  'Name', 'Company', 'Email', 'Product', 'Quantity', 'Destination', 'Grade reference',
  'Application', 'Pipe standard', 'Steel grade', 'Outside diameter', 'Wall thickness or schedule',
  'Pipe length', 'End finish', 'Specification'
];
const productNames = ['Film', 'Injection Moulding', 'Blow Moulding', 'Raffia', 'Extrusion', 'Filler & Masterbatch', 'Steel Pipes', 'Other'];
const alwaysRequired = ['Name', 'Company', 'Email', 'Product', 'Quantity', 'Destination'];
const pipeRequired = ['Pipe standard', 'Steel grade', 'Outside diameter', 'Wall thickness or schedule', 'Pipe length'];

function validAttachment(file) {
  if (!file || typeof file.name !== 'string' || typeof file.data !== 'string' ||
    file.name.length > 120 || /[\x00-\x1f/\\]/.test(file.name) ||
    file.data.length > Math.ceil(limit / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.data)) return false;
  const bytes = Buffer.from(file.data, 'base64');
  if (!bytes.length || bytes.length > limit) return false;
  if (file.type === 'application/pdf') return /\.pdf$/i.test(file.name) && bytes.subarray(0, 5).toString() === '%PDF-';
  if (file.type === 'image/png') return /\.png$/i.test(file.name) && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  return file.type === 'image/jpeg' && /\.jpe?g$/i.test(file.name) && bytes.subarray(0, 3).toString('hex') === 'ffd8ff';
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const enabled = process.env.RFQ_ENABLED === 'true' && requiredEnv.every(key => process.env[key]);
  if (req.method === 'GET') return res.status(200).json({ enabled });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!enabled) return res.status(503).json({ error: 'Online submission is temporarily unavailable. Please use WhatsApp.' });
  if (req.headers.origin !== 'https://ks-global-website.vercel.app') return res.status(403).json({ error: 'Submit from the KS Global website.' });

  const { id, fields, attachment } = req.body || {};
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id) || !fields || typeof fields !== 'object' || fields.website) {
    return res.status(400).json({ error: 'The enquiry could not be validated.' });
  }
  const input = Object.fromEntries(fieldNames.map(key => [key, typeof fields[key] === 'string' ? fields[key].trim() : '']));
  const missing = alwaysRequired.some(key => !input[key]) || (input.Product === 'Steel Pipes'
    ? pipeRequired.some(key => !input[key])
    : !input['Grade reference'] && !input.Specification);
  if (missing || !productNames.includes(input.Product) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.Email) ||
    Object.entries(input).some(([key, value]) => value.length > (key === 'Specification' ? 4000 : 250))) {
    return res.status(400).json({ error: 'Check the required fields and email address.' });
  }
  if (attachment && !validAttachment(attachment)) {
    return res.status(400).json({ error: 'Attach a PDF, PNG or JPEG up to 2 MB.' });
  }

  const reference = 'KS-RFQ-' + createHash('sha256').update(id).digest('hex').slice(0, 16).toUpperCase();
  const endpoint = process.env.KS_RFQ_GOOGLE_URL;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint)) {
    return res.status(503).json({ error: 'Online submission is temporarily unavailable. Please use WhatsApp.' });
  }
  const payload = JSON.stringify({ reference, input, attachment });
  const time = Date.now();
  const signature = createHmac('sha256', process.env.KS_RFQ_SHARED_SECRET).update(time + '.' + payload).digest('base64url');
  try {
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ time, payload, signature }), signal: AbortSignal.timeout(26000)
    });
    const result = response.ok ? await response.json() : null;
    if (!result?.ok) throw new Error('Google storage did not confirm the write');
    return res.status(201).json({ reference, notified: result.notified === true });
  } catch (error) {
    console.error('KS RFQ submission failed', reference, error.message);
    return res.status(502).json({ error: 'We could not confirm the save. Please retry or use WhatsApp.' });
  }
};