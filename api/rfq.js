const { createHash } = require('node:crypto');

const limit = 2 * 1024 * 1024;
const requiredEnv = ['AIRTABLE_TOKEN', 'AIRTABLE_BASE_ID', 'AIRTABLE_RFQ_TABLE', 'RESEND_API_KEY', 'RFQ_FROM', 'RFQ_TO'];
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

async function postJson(url, method, token, body, extraHeaders) {
  const response = await fetch(url, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(new URL(url).hostname + ' returned ' + response.status);
  return response.json();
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
  const details = Object.entries(input).filter(([, value]) => value).map(([key, value]) => key + ': ' + value).join('\n');
  const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID, AIRTABLE_RFQ_TABLE, RESEND_API_KEY, RFQ_FROM, RFQ_TO } = process.env;
  const table = 'https://api.airtable.com/v0/' + encodeURIComponent(AIRTABLE_BASE_ID) + '/' + encodeURIComponent(AIRTABLE_RFQ_TABLE);
  let record;
  try {
    const saved = await postJson(table, 'PATCH', AIRTABLE_TOKEN, {
      performUpsert: { fieldsToMergeOn: ['Reference'] },
      records: [{ fields: { Reference: reference, Name: input.Name, Company: input.Company, Email: input.Email, Product: input.Product, Quantity: input.Quantity, Destination: input.Destination, Details: details } }]
    });
    record = saved.records[0];
    if (!record.fields.Status) await postJson(table + '/' + record.id, 'PATCH', AIRTABLE_TOKEN, { fields: { Status: 'New' } });
    if (attachment && !record.fields.Attachment?.length) {
      const upload = 'https://content.airtable.com/v0/' + encodeURIComponent(AIRTABLE_BASE_ID) + '/' + record.id + '/Attachment/uploadAttachment';
      await postJson(upload, 'POST', AIRTABLE_TOKEN, { contentType: attachment.type, filename: attachment.name, file: attachment.data });
    }
  } catch (error) {
    console.error('RFQ tracker operation failed', reference, error.message);
    return res.status(502).json({ error: 'We could not confirm the enquiry and its attachment. Please retry or use WhatsApp.' });
  }

  try {
    if (record.fields.Notification !== 'Sent') {
      await postJson('https://api.resend.com/emails', 'POST', RESEND_API_KEY, {
        from: RFQ_FROM, to: [RFQ_TO], reply_to: input.Email, subject: reference + ' · Website enquiry',
        text: reference + '\n\n' + details,
        ...(attachment ? { attachments: [{ filename: attachment.name, content: attachment.data }] } : {})
      }, { 'Idempotency-Key': reference });
      await postJson(table + '/' + record.id, 'PATCH', AIRTABLE_TOKEN, { fields: { Notification: 'Sent' } });
    }
  } catch (error) {
    console.error('RFQ notification failed', reference, error.message);
    return res.status(201).json({ reference, notified: false });
  }
  return res.status(201).json({ reference, notified: true });
};