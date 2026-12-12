(() => {
  const form = document.querySelector('#rfq');
  const submit = document.querySelector('#rfq-submit');
  const file = document.querySelector('#rfq-file');
  const message = document.querySelector('#rfq-status');
  const online = document.querySelector('#rfq-online');
  const whatsapp = document.querySelector('#rfq-whatsapp');
  const email = form.elements.Email;
  const limit = 2 * 1024 * 1024;
  let configured = false;
  let pending = false;
  let submissionId;

  function openWhatsApp(fields, reference) {
    const summary = Object.entries(fields)
      .filter(([key, value]) => key !== 'website' && value)
      .map(([key, value]) => key + ': ' + value);
    return 'https://wa.me/919971720547?text=' + encodeURIComponent(
      ['Hello KS Global Enterprises, I’d like to request a quote.', reference ? 'Reference: ' + reference : '', ...summary].filter(Boolean).join('\n')
    );
  }

  function encodeFile(attachment) {
    if (!attachment) return Promise.resolve(null);
    if (attachment.size > limit || !['application/pdf', 'image/png', 'image/jpeg'].includes(attachment.type)) {
      return Promise.reject(new Error('Choose a PDF, PNG or JPEG up to 2 MB.'));
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Your attachment could not be read.'));
      reader.onload = () => resolve({ name: attachment.name, type: attachment.type, data: String(reader.result).split(',')[1] });
      reader.readAsDataURL(attachment);
    });
  }

  fetch('/api/rfq', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(result => {
      if (result?.enabled !== true || !globalThis.crypto?.randomUUID) return;
      configured = true;
      email.required = true;
      online.hidden = false;
      submit.textContent = 'Submit RFQ';
      document.querySelector('#rfq-intro').textContent = 'Submit your requirements to receive an on-screen reference number. You can continue on WhatsApp after submission.';
      document.querySelector('#rfq-file-help').textContent = 'Attach a technical datasheet or drawing as a PDF, PNG or JPEG up to 2 MB.';
    }).catch(() => {});

  form.addEventListener('submit', async event => {
    if (!configured) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending) return;
    pending = true;
    submit.disabled = true;
    whatsapp.hidden = true;
    message.textContent = 'Saving your enquiry…';
    const fields = Object.fromEntries(Array.from(new FormData(form)).filter(([, value]) => typeof value === 'string'));
    try {
      submissionId ||= crypto.randomUUID();
      const attachment = await encodeFile(file.files[0]);
      const response = await fetch('/api/rfq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: submissionId, fields, attachment }),
        signal: AbortSignal.timeout(35000)
      });
      const result = await response.json();
      if (!response.ok || !result.reference) throw new Error(result.error || 'Please try again.');
      message.textContent = 'Enquiry saved. Your reference is ' + result.reference + '.';
      whatsapp.href = openWhatsApp(fields, result.reference);
      whatsapp.textContent = 'Continue on WhatsApp →';
      whatsapp.hidden = false;
      form.reset();
      submissionId = undefined;
    } catch (error) {
      message.textContent = error.name === 'TimeoutError' ? 'We could not confirm the save. Retry or continue on WhatsApp.' : error.message;
      whatsapp.href = openWhatsApp(fields);
      whatsapp.textContent = 'Continue on WhatsApp →';
      whatsapp.hidden = false;
    } finally {
      pending = false;
      submit.disabled = false;
    }
  }, true);
})();