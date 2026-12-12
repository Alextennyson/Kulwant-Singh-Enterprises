# KS Global website RFQ setup

Online submission defaults to disabled. The website uses the existing WhatsApp form until all production settings are present and RFQ_ENABLED is true.

Create a private Airtable base and a table with the following columns.

| Column | Type |
| --- | --- |
| Reference | Single line text (primary) |
| Name, Company, Product, Quantity, Destination | Single line text for each |
| Email | Email |
| Details | Long text |
| Status | Single select: New, Qualified, Quoted, Won, Lost |
| Notification | Single line text |
| Attachment | Attachment |

Configure an Airtable PAT with data.records:write scoped only to that base. Configure a Resend sending key and verified sender. Add these as production environment variables on the existing Vercel project.

- AIRTABLE_TOKEN
- AIRTABLE_BASE_ID
- AIRTABLE_RFQ_TABLE (the table ID)
- RESEND_API_KEY
- RFQ_FROM (verified sending address)
- RFQ_TO (enterpriseskulwantsingh@gmail.com)
- RFQ_ENABLED (true after setup)

Keep credentials in Vercel settings. Redeploy after changing environment variables. Test with an internal sample: verify the reference on screen, the tracker row with status New, the attachment in Airtable, and the message in the KS mailbox. The Notification column shows Sent after email delivery is accepted by Resend. An enquiry remains saved if the email provider returns an error.
