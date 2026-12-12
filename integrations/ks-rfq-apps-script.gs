const SHEET_ID = '1yby-awL6ipBm5fohkD_ybII3UBUBs_KIv8Ar3RV1pkw';
const TAB = 'Website Data';
const INBOX = 'enterpriseskulwantsingh@gmail.com';

function doPost(event) {
  const props = PropertiesService.getScriptProperties();
  let lock;
  let locked = false;
  try {
    const envelope = JSON.parse(event.postData.contents);
    const secret = props.getProperty('KS_RFQ_SHARED_SECRET');
    if (!secret || !Number.isFinite(envelope.time) || Math.abs(Date.now() - envelope.time) > 300000 ||
        typeof envelope.payload !== 'string' || envelope.payload.length > 2900000) return reply_({ ok: false });
    const signature = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(
      envelope.time + '.' + envelope.payload, secret, Utilities.Charset.UTF_8)).replace(/=+$/, '');
    if (!equal_(signature, envelope.signature)) return reply_({ ok: false });
    const { reference, input, attachment } = JSON.parse(envelope.payload);
    if (!/^KS-RFQ-[0-9A-F]{16}$/.test(reference) || !input || !input.Email) return reply_({ ok: false });

    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB);
    lock = LockService.getScriptLock();
    lock.waitLock(12000);
    locked = true;
    const last = sheet.getLastRow();
    let row = last > 1 ? sheet.getRange(2, 1, last - 1, 1).createTextFinder(reference).matchEntireCell(true).findNext() : null;
    const notesColumn = 30;
    let notes = row ? String(sheet.getRange(row.getRow(), notesColumn).getValue()) : '';
    if (notes.includes('Notification: sent')) return reply_({ ok: true, notified: true });

    let file = null;
    if (attachment) {
      const folder = DriveApp.getFolderById(props.getProperty('KS_RFQ_ATTACHMENT_FOLDER_ID'));
      const filename = reference + ' - ' + attachment.name;
      const existing = folder.getFilesByName(filename);
      file = existing.hasNext() ? existing.next() : folder.createFile(
        Utilities.newBlob(Utilities.base64Decode(attachment.data), attachment.type, filename));
    }
    if (!row) {
      notes = [input.Specification, file ? 'Attachment: ' + file.getUrl() : '', 'Notification: pending'].filter(Boolean).join('\n');
      const pipe = input.Product === 'Steel Pipes';
      const values = [reference, new Date(), 'RFQ', input.Company, input.Name, '', input.Email, '', '',
        pipe ? 'Steel Pipes' : 'Polymers', input.Product, pipe ? input['Steel grade'] : input['Grade reference'],
        input.Application, '', '', input['Pipe standard'], input['Outside diameter'], input['Wall thickness or schedule'],
        input['Pipe length'], input['End finish'], '', input.Quantity, '', input.Destination, '', 'Buyer',
        'KS Global website', 'New', '', notes, '', '', ''];
      sheet.appendRow(values.map(safeCell_));
      SpreadsheetApp.flush();
      row = sheet.getRange(sheet.getLastRow(), 1);
    }

    try {
      const body = Object.entries(input).filter(([, value]) => value).map(([key, value]) => key + ': ' + value).join('\n');
      const options = { to: INBOX, replyTo: input.Email, subject: reference + ' · Website enquiry', body: reference + '\n\n' + body };
      if (file) options.attachments = [file.getBlob()];
      MailApp.sendEmail(options);
      sheet.getRange(row.getRow(), notesColumn).setValue(safeCell_(notes.replace(/Notification: pending$/, 'Notification: sent')));
      SpreadsheetApp.flush();
      return reply_({ ok: true, notified: true });
    } catch (_) {
      return reply_({ ok: true, notified: false });
    }
  } catch (_) {
    return reply_({ ok: false });
  } finally {
    if (locked) lock.releaseLock();
  }
}

function safeCell_(value) {
  return typeof value === 'string' && /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
}

function equal_(left, right) {
  if (typeof right !== 'string' || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
