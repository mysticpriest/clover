# Clover — native ICP questionnaire

The Clover popup now renders all 23 required short-answer questions extracted from the supplied saved Google Forms HTML, in their original order and five named groups. The Google Form itself remains the response store. Only the question text, public entry IDs and public form action are used; no session values, account details, tokens or private metadata from the saved HTML are included.

## Respondent experience
- Open the questionnaire from the Clover landing page.
- Complete the five sections, with required-field validation and progress tracking.
- Review or edit all answers before submitting.
- Submit the form. A normal browser POST to the original Google Forms formResponse action opens Google's actual confirmation in a separate tab. Clover never displays a fabricated success state.
- If confirmation is not shown, the answers remain in memory while the page is open. Retry only after checking that a response was not recorded. Clear form explicitly resets all fields.

The source form does not contain a separate respondent email field, and the native copy does not invent one. The LinkedIn questions are retained verbatim.

## Backend and email setup

Public Google form: https://docs.google.com/forms/d/e/1FAIpQLSfXaeWxFmCrQljFKSE2wZ-Z9AfvhgDlzDtycN3kb-H0oE3lMQ/viewform

Google Forms does not offer an official public API for arbitrary third-party respondent submissions. The native frontend uses the original saved form's HTML POST action and public entry names (an undocumented integration). This may stop working if Google changes its behavior, or if the form is private, restricts responses, requires sign-in, changes its questions, or stops accepting submissions. The original form remains linked as a fallback. Verify a real submission before using this in production; do not infer success from an iframe load or opaque fetch.

To activate full-answer email delivery:
1. Open the original Google Form as an owner/editor, and verify it is published and accepting responses from the intended audience.
2. Open its Apps Script project and paste `fit-notifications.gs` into the form-bound project.
3. In Apps Script Project Settings > Script Properties, set `FIT_NOTIFICATION_EMAIL` to the real team email address (or comma-separated addresses). Keep recipients and credentials outside this public repository.
4. Run `installFitNotifications` once as the designated owner and authorize the requested permissions. Avoid installing duplicate triggers under multiple accounts.
5. Submit a clearly identified test response from Clover. Check the actual Google confirmation, the Google Forms Responses tab, and the email inbox. Confirm every one of the 23 answers is present. Check spam and Apps Script Executions if needed.

No email recipient has been supplied or configured yet. The trigger requires authorization and is subject to Google's mail quotas. Recorded responses remain in Google Forms even if email delivery fails. Never publish response data, credentials or private recipient configuration in this public repo.

For a fully native server-confirmed receipt without Google's final confirmation tab, implement and deploy an authenticated/abuse-protected submission service (or an Apps Script web app using FormApp) and explicitly handle validated writes and delivery. GitHub Pages is a static host and cannot itself run server-side mail code.
