# CloverOS Campaign Builder

An additional module of the existing CloverB2B website at `/cloveros/`. No new backend, API tokens, hosting, dependencies or remote database.

## Workflow

1. Add the client and SDR in CloverOS if they are not already present.
2. In Campaign Builder, create a campaign and link the client and SDR. The starting target is 10 **qualified held** appointments per month; choose a different target if your service agreement requires it.
3. Record the client's payment, brief, qualification rules, calling hours/timezone and meeting handoff.
4. Define the ICP (industry, geography, titles, optional headcount, exclusions and pain), and capture sourcing and buying-trigger hypotheses.
5. Import your own CSV/JSON lead list or existing HubSpot contacts, or add researched leads manually. Record factual dated intent evidence. Filter and rank the list, then export eligible leads. Opt-outs and exclusions block eligible exports; an incoming duplicate marked opted out updates the existing matching record.
6. Generate an editable call-script template from approved brief and ICP fields, save versions, and approve one version. The template is not AI-generated or automatically validated by the client.
7. Complete SDR roleplay, data quality, calendar/dialer handoff and other checklist requirements. Launch is gated on payment, linked client, brief, ICP, ready lead, approved script, assigned SDR and completed tasks.
8. Track unique appointments; edit an existing record for confirmation or rescheduling. Verify actual attendance and qualification with the client. The header's selected month uses UTC calendar dates. Bookings use booking date; held and qualified results use scheduled date. No-shows are separate. Show rate = held / (held + no-shows).
9. Record actual fee collected, allocated direct delivery costs and optional client-attributed gross profit before the Clover fee. Contribution = fee − allocated costs; client return = attributed gross profit − fee. No financial value is inferred from meetings or Cricket. These allocations do not modify the independent Finances module.
10. Use optimization experiments to record bottlenecks, hypothesis, success criteria, owner, results and client feedback. The last two completed months only satisfy the consistency indicator when both meet the current qualified-held target and have positive recorded contribution for Clover and client.

## Analytics and lead quality

- Cricket activity is loaded by explicit campaign mapping. Its documented meeting outcomes and call-meeting subset are distinct from the actual appointments in Campaign Builder.
- Lead score = normalized configured ICP fit × 0.75 + evidence points (25 for 0–30 days, 12 for 31–90 days, 5 older; zero when missing evidence/date). Fit weights: industry 25, geography 15, title 20, headcount 15. The score is a local prioritization heuristic, not a measured probability of intent. Unknown or mismatched configured fields prevent eligibility. Verify sources yourself.
- A live scraper, prospect enrichment service, AI research/AI coaching, automatic calendar reminders and synchronized accounts are not part of this static version.
- Browser storage is local to the device/profile. Client, lead and campaign records are not written to GitHub. Export complete workspace backups regularly. New backups include Campaign Builder; old backups without campaigns preserve existing campaign records. Demo and live campaign stores are separate.

## Tests

From the `cloveros` directory:

```sh
node test-static.mjs
node test-campaign.mjs
node test-campaign-ui.mjs
```

The latter tests exercise the campaign model and simulated UI/controller (not a full browser), with synthetic fixtures only.
