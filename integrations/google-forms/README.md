# Clover qualification form: setup and email delivery

The landing page opens the original Google Form inside a Clover-branded dialog.
The questions, required fields, branching, validation and submission confirmation remain controlled by that form. No duplicate question set is invented.

Original form: https://docs.google.com/forms/d/e/1FAIpQLSfXaeWxFmCrQljFKSE2wZ-Z9AfvhgDlzDtycN3kb-H0oE3lMQ/viewform

## Activate full-answer email notifications
1. Open the original Google Form **as its owner/editor**. Ensure respondents can access the published form without unwanted sign-in requirements. File upload fields and restricted forms may require sign-in.
2. From the form editor, open Apps Script (More menu / Script editor or Extensions, depending on the interface).
3. Paste the contents of `fit-notifications.gs` into the form-bound script project and save.
4. In Apps Script Project Settings > Script Properties, add `FIT_NOTIFICATION_EMAIL` with your team's real recipient address (or comma-separated team addresses). Never commit private recipients or credentials to GitHub.
5. Select and run `installFitNotifications` once. Approve Google's requested Forms, trigger and Mail permissions. Only one designated owner should install the trigger to prevent duplicate notifications.
6. Submit a test response from the public site. Verify the real Google Forms confirmation, the response in the Responses tab, and the full-answer email in the chosen inbox. Check spam and Apps Script Executions if needed.

The script uses an installable Google Forms submit trigger and emails the submitted question titles and answers, with grid row labels and collected respondent email when available. The original form stores responses even if email delivery fails. MailApp quotas, permissions and delivery apply. No automatic retries are configured. The recipient address must be configured and the trigger authorized before email delivery works.

GitHub Pages is static; this setup intentionally does not put email credentials in browser JavaScript. The current form is embedded, not a native recreation of Google's fields. To build a completely custom native questionnaire later, provide the original form's exact question text, options, required fields, and branching (or saved HTML), and select a verified submission backend.

Do not publish actual answers, response spreadsheets, or recipient configuration in this public repository.
