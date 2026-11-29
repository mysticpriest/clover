/**
 * Clover qualification email notification (Google Forms-bound Apps Script).
 * Install in the ORIGINAL Google Form, not in the public website.
 * Set Script Property FIT_NOTIFICATION_EMAIL before running installFitNotifications.
 * No email address, credentials or submission data belong in the GitHub repository.
 */

const FIT_EMAIL_PROPERTY = 'FIT_NOTIFICATION_EMAIL';

function getFitRecipient_() {
  const value = (PropertiesService.getScriptProperties().getProperty(FIT_EMAIL_PROPERTY) || '').trim();
  const addresses = value.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
  if (!addresses.length || addresses.some(function (email) { return !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email); })) {
    throw new Error('Set a valid FIT_NOTIFICATION_EMAIL in Apps Script project settings.');
  }
  return addresses.join(',');
}

function installFitNotifications() {
  getFitRecipient_();
  const form = FormApp.getActiveForm();
  if (!form) throw new Error('Open Apps Script from the Google Form editor first.');
  const exists = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === 'onFitFormSubmit' &&
      trigger.getEventType() === ScriptApp.EventType.ON_FORM_SUBMIT &&
      trigger.getTriggerSourceId() === form.getId();
  });
  if (!exists) ScriptApp.newTrigger('onFitFormSubmit').forForm(form).onFormSubmit().create();
}

function answerToText_(value) {
  if (value === null || value === undefined || value === '') return '(No answer)';
  if (Array.isArray(value)) return value.map(answerToText_).join('; ') || '(No answer)';
  return String(value);
}

function onFitFormSubmit(event) {
  if (!event || !event.response) throw new Error('This handler requires a Google Forms submission event.');
  const recipient = getFitRecipient_();
  const response = event.response;
  const answers = response.getItemResponses();
  const submitted = Utilities.formatDate(response.getTimestamp(), 'UTC', "yyyy-MM-dd HH:mm:ss 'UTC'");
  const body = [
    'New Clover qualification questionnaire',
    '',
    'Submitted: ' + submitted,
    'Response ID: ' + response.getId(),
    'Collected email: ' + (response.getRespondentEmail() || '(Not collected)'),
    '',
    'ANSWERS',
    '----------------------------------------'
  ];
  answers.forEach(function (itemResponse, index) {
    const item = itemResponse.getItem();
    const value = itemResponse.getResponse();
    let answer = answerToText_(value);
    // Grid responses correspond to row labels; include the labels in the email.
    if (Array.isArray(value) && item.getType() === FormApp.ItemType.GRID) {
      const rows = item.asGridItem().getRows();
      answer = rows.map(function (row, i) { return row + ': ' + answerToText_(value[i]); }).join('\n');
    } else if (Array.isArray(value) && item.getType() === FormApp.ItemType.CHECKBOX_GRID) {
      const rows = item.asCheckboxGridItem().getRows();
      answer = rows.map(function (row, i) { return row + ': ' + answerToText_(value[i]); }).join('\n');
    }
    body.push('', (index + 1) + '. ' + item.getTitle(), answer);
  });
  body.push('', '----------------------------------------', 'Original answers are stored in Google Forms. Review them in the Responses tab.');
  MailApp.sendEmail({
    to: recipient,
    subject: 'Clover | New agency qualification submission',
    body: body.join('\n'),
    name: 'Clover B2B'
  });
}
