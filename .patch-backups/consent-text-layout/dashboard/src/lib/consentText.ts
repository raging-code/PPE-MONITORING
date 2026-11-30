// Part 3: the consent form shown in Settings. THIS TEXT IS A PLACEHOLDER: replace it with your real form.
// Keep CONSENT_FORM_VERSION equal to the version printed on the paper form: it is stored with every profile (consent_form_version).
// Every [FILL IN] is a decision for people (see docs/data-governance.md), not for the software.
export const CONSENT_FORM_VERSION = 'v1';
export const CONSENT_TITLE = 'Consent to record health and exposure readings';
export const CONSENT_PARAGRAPHS: readonly string[] = [
  'The PPE monitoring jacket records readings while you wear it: carbon monoxide (CO), temperature and humidity, chest motion and stillness, battery level, whether the SCBA is on, and the radio link. Heart rate is recorded only if a sensor is fitted.',
  'Your profile (name, age, height, weight, resting heart rate, smoker, years of service) is used to give you a safer advisory. Your full name is shown only on the Settings screen. Everywhere else you appear as an alias, for example FFR-01.',
  'Who can see it: only the signed-in dashboard users of this system. Who holds the map between your alias and you: [FILL IN: name, role].',
  'How long it is kept: [FILL IN: retention period]. Questions, access and deletion requests go to [FILL IN: data protection contact].',
  'Taking part is voluntary. You may withdraw your consent at any time. After you withdraw, you are set inactive, you stop wearing a jacket and you are left out of the readings download. The record that you agreed stays.',
];
