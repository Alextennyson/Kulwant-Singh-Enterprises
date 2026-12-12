# KS Global website RFQ setup

The destination is the existing [Website Data tab of the KS Master CRM](https://docs.google.com/spreadsheets/d/1yby-awL6ipBm5fohkD_ybII3UBUBs_KIv8Ar3RV1pkw/edit#gid=1900001047). The script appends to its existing columns and sets new enquiries to New. Email alerts go to enterpriseskulwantsingh@gmail.com through Google MailApp.

1. In the KS Google account, create a private Drive folder for website RFQ attachments and a standalone Apps Script project. Paste integrations/ks-rfq-apps-script.gs into its script editor.
2. In script properties set KS_RFQ_ATTACHMENT_FOLDER_ID to the private folder ID, and KS_RFQ_SHARED_SECRET to a random secret of at least 32 bytes. Keep the secret out of this repository and chat.
3. Deploy as a web app, executing as the KS account, with anonymous access for the signed requests from Vercel. The shared secret protects writes and the CRM and attachments stay private. Authorize the script to write the Sheet, create attachments in Drive, and send mail.
4. In Vercel production settings, set KS_RFQ_GOOGLE_URL to the deployment /exec URL, KS_RFQ_SHARED_SECRET to the same secret and RFQ_ENABLED to true. Redeploy after changing the settings.
5. Submit a test RFQ and verify the website reference, the Website Data row, any attachment, and receipt in the KS mailbox. Until activation the website continues to use WhatsApp.
