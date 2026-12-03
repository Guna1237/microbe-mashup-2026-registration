# Microbe Mashup ’26 registration

Two forms on one website for the 11–12 December 2026 student summit hosted by the Department of Microbiology at Mamata Academy of Medical Sciences.

- **Basic Registration** is mandatory. Individuals pay ₹800. Groups of four pay ₹720 per person (₹2,880 total). One leader submits the group details and pays once. After verification, every member receives their own `MMSHP-###` ID and private booking link.
- **Events & Workshops** verifies the attendee’s private link and their own Registration ID. Quiz and Microbe Mayhem use three-person teams. In Debate, each partner chooses FOR or AGAINST and enters the other partner’s verified Registration ID. Both sides must be opposite. Quiz and Mayhem team leaders list their teammates’ IDs, and teammates enter the leader’s ID. Each attendee pays for their own booking. Selected activities share one checkout, with duplicate activity bookings prevented.
- **Payments** use organizer-verified UPI by default. Attendees submit a UPI reference and screenshot for review. Organizers approve after matching the settled payment against the receiving account. Razorpay is available as an optional alternative.
- **Email** uses Brevo with a persistent queue. The payment page shows submission, verification and correction status. After verification, each Basic Registration participant gets their own ID and booking link by email. The Events & Workshops confirmation includes the configured WhatsApp invite after activity payment verification. Verified participants can request their link again. `MAIL_NOTICES=all` can send verified activity confirmations without a WhatsApp invite.

Set `BROCHURE_FILE` to the absolute path of the official Summit Brochure on the host. Local setups can place it at `public/summit-brochure.pdf`. The brochure page displays an availability message until a PDF is available.

## Preview

Install Node.js 24 or later. Copy `.env.example` to `.env` and run `npm start`. Open `http://127.0.0.1:8108` and enter a sample UPI reference and upload a sample screenshot. Sign into `http://127.0.0.1:8108/admin` with the username `organizer` and preview passphrase `mashup-local-preview-only`. Demo mail is written to `demo-data/outbox.jsonl`. Demo mode binds to loopback and uses a different database from production. Production requires a separate staff file.

Run `npm test` to exercise 525 synthetic registrations, individual and group pricing, individual ID delivery and booking access, staff permissions, payment verification, check-in, and SQLite backup and restore. Tests use temporary data and either pause email or send it to a local outbox.

## Manual UPI payment and verification

1. Use `PAYMENT_MODE=manual`. Before publishing, set `MANUAL_UPI_ID` and `MANUAL_PAYEE` to the organizer's verified receiving account details. To display the existing QR, set `MANUAL_QR_FILE` to the absolute path of that account's PNG QR image. Preview uses no real payment details.
2. The attendee sees the exact amount, pays by UPI, then submits the UPI reference and payment screenshot (JPG, PNG, or WebP, up to 3 MB). The site blocks duplicate UPI references and exact screenshot reuse across orders. Submitted payments stay pending until an organizer verifies them. Use the recovery link on Basic Registration to email a private payment link to the person who placed the order.
3. Open **Organizer dashboard → Orders & check-in → Needs payment review**. Open the screenshot and match the payment with the settled credit in the bank or merchant app. In **Verify**, confirm the exact amount matches. Choose **Amount differs** or **Request correction** to display the reason on the attendee’s payment page. Basic approval unlocks Events & Workshops for each participant. Review each combined activity checkout the same way.

   The same approval is available on the host if the dashboard is unavailable:

   ```powershell
   npm run verify-payment -- ORDER_REFERENCE EXACT_AMOUNT_IN_RUPEES
   ```

   The command requires the order and exact amount to match and queues the confirmation email once.

## Organizer dashboard

- Search by name, email, attendee ID, order reference or UPI reference. Use **Summit check-in** at the entrance. Check-in is available only to verified summit attendees.
- Pause or reopen Basic Registration and Events & Workshops independently. Existing orders can still be paid.
- Open **Event & workshop roster** to see paid and awaiting-payment counts by activity. **View bookings** opens the filtered order list. Use **Summit check-in** to mark each group member separately.
- **Owners** manage registration, payment reviews, check-in, the email queue, the private Excel roster export and the activity log. In **Order details**, owners can send individual payment reminders and remove Basic Registrations by confirming the order owner’s Registration ID. Removing a group registration removes the entire group and its orders. **Payment reviewers** can review, approve and request corrections. **Check-in staff** see only paid summit attendees' names, IDs and check-in status. The log identifies the staff account behind each dashboard change.
- Owners can retry recent failed mail sends. The queue shows when Brevo pauses sends because of its rate or credit limits. For older, ambiguous sends, check the provider's delivery log before sending again.
- To add or rotate a staff account, run `npm run staff:create -- USER ROLE ABSOLUTE_STAFF_FILE`. To revoke an account, run `npm run staff:remove -- USER ABSOLUTE_STAFF_FILE`. Restart the service to apply changes and revoke existing sessions.

## Optional Razorpay checkout

1. In the [Razorpay Dashboard](https://dashboard.razorpay.com/), select **Test Mode**, then **Account & Settings → API Keys → Generate Key**. Keep the key secret in your local `.env`.
2. Set `DEMO=0`, `PAYMENT_MODE=razorpay`, `RAZORPAY_TEST=1`, `RAZORPAY_KEY_ID=rzp_test_…` and `RAZORPAY_KEY_SECRET` to the corresponding secret. Save the file.
3. Run `npm run check-razorpay`. This makes a read-only API request and prints whether Razorpay accepts the credentials.
4. Run `npm start`, open `http://127.0.0.1:8108` and submit a test registration. Use the hosted Razorpay test checkout, then check the registration page for verification. Local Test Mode writes email to `razorpay-test-data/outbox.jsonl` and keeps test records in that folder. You can use test mode without a Brevo account or a public domain.

For real payments, set `RAZORPAY_TEST=0` and use `rzp_live_…` credentials after completing the launch steps below.

## Confirm before launch

The original form lists conflicting fee amounts. The preview follows the workshop selection labels and uses the ₹800 summit total from the previous discussion. These are provisional.

| Fee | Preview | Other value in source |
| --- | ---: | ---: |
| Summit | ₹800 | ₹799 |
| IPC in Action | ₹2,500 | ₹2,200 |
| Antibiotic IQ | ₹2,200 | ₹2,500 |
| Beyond the White Coat | ₹3,000 | ₹5,000 |

The other competition fees follow the source form. The basic fee applies to all batches. 2k22 through 2k26 MBBS can book all events and workshops. 2k24 BDS, Final Year / Interns and Microbiology PGs skip competitions and can book workshops after summit payment. Confirm this reading of the source gate and confirm whether workshops have capacities or schedule conflicts before launch. This build does not enforce unprovided caps or schedules. Batch eligibility is based on the declared batch. Staff can check college ID at the venue.

If the old form has submissions or assigned IDs, export it before cutting over. Keep using its existing process for payments already sent to the old QR, and set `FIRST_ATTENDEE_NUMBER` above the highest ID already issued. For the paid roster, prepare a private JSON array with `attendeeId`, `name`, `email`, `batch` (`mbbs22`, `mbbs23`, `mbbs24`, `mbbs25`, `mbbs26`, `bds24`, `final` or `pg`) and `amountPaise` (for example, `80000` for ₹800). Include only payments already matched against the receiving account. Run `npm run import-paid -- paid-roster.json` to preserve IDs and grant eligibility, then repeat with `--send-invites` to queue their personal workshop links. The same rows can be safely re-imported, and conflicting IDs or email addresses abort the entire batch. Import before accepting new registrations whenever possible.

## Deploy using the Hostinger domain

Use the [Hostinger VPS runbook](deploy/HOSTINGER.md) for Caddy and systemd, or the [managed Node.js runbook](deploy/HOSTINGER-MANAGED.md) for GitHub import with cron.

1. Use a Node.js 24 host with a persistent writable disk and one always-running app instance. A Hostinger VPS can host the app with HTTPS through a reverse proxy, or you can run it elsewhere and use Hostinger only for the domain. On another host, add a subdomain such as `register.yourdomain.com` in the host's dashboard and add its requested DNS record at Hostinger. Keep existing mail records. This server needs filesystem storage and a background worker.
2. For the public app, configure `DEMO=0`, `RAZORPAY_TEST=0`, `PUBLIC_URL=https://register.yourdomain.com`, and an absolute `DATA_DIR` on the persistent disk. Use one app process per database. Terminate TLS at the proxy. Set `TRUST_LOOPBACK_PROXY=1` only when that proxy sets its own forwarding headers, as the supplied Caddy configuration does. Keep the database on private storage with backups.
3. Configure the verified UPI details or the Razorpay credentials for your chosen payment mode. Set the mode before taking registrations and reconcile pending orders before changing modes. Authenticate the sending domain in Brevo, add the sender, and set `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` and `REPLY_TO=mams.microbemashup@gmail.com`. Generate named staff accounts into the private `STAFF_FILE`. Set `WHATSAPP_URL` if the existing invite is still valid. Keep credentials out of source.
4. Enter all four confirmed fee values and set `PRICES_CONFIRMED=true`. Production startup requires the pricing, mail, payment and storage settings. Run `npm start` with a service manager that restarts the app after faults. Use live Razorpay keys only when ready to take real payments.
5. Check `/healthz` through the public HTTPS proxy. Test privately from a phone before sharing the URL. Submit a payment reference, verify it from the admin dashboard, and check the real inbox for the ID and private workshop link. Repeat for a workshop and verify that the export shows both paid records. Test the three staff roles and check the mail allowance for opening-day traffic.

See [Razorpay Payment Links](https://razorpay.com/docs/api/payments/payment-links/) and [Brevo send-email API](https://developers.brevo.com/reference/send-transac-email).

## Organizer operations

- Run `npm run --silent export` on the host to export registrations and payment status as JSON. The export includes applicant contact and team details, so store it privately. Filter `product === 'summit' && state === 'paid'` for check-in.
- Monitor payment status and Brevo delivery. Brevo Free allows 300 emails per day. The site queues mail after its rolling 24-hour allowance is used. Sending 500 verified Registration IDs takes at least two days on Brevo Free.
- For manual payments, use the receiving account statement as the source for verification. An uploaded payment screenshot is available to authorized reviewers.
- Brevo retries reuse the same message key within its 30-minute deduplication window. Mail jobs outside its deduplication window stop and require checking the provider's delivery log before a resend. An expired or cancelled Razorpay link directs the attendee to the organizers.
