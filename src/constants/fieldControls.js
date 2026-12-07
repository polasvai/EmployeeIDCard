/**
 * Field Access Control Configuration
 * Super Admin controls which input fields each user / organization can access.
 *
 * Default visible fields for all registered users:
 * - Portrait Photo (`photoUrl`)
 * - Full Name (English) (`fullName`)
 * - ID / Badge / Roll Number (`idNumber`)
 * - Department / Faculty / Stream (`department`)
 * - Designation / Role / Class (`designation`)
 * - Blood Group (`bloodGroup`)
 * - Personal Phone / Mobile (`phone`)
 */

export const DEFAULT_ENABLED_FIELDS = [
  'photoUrl',
  'fullName',
  'idNumber',
  'department',
  'designation',
  'bloodGroup',
  'phone',
];

export const DATA_ENTRY_FIELD_GROUPS = [
  {
    id: 'identity',
    title: '1. Primary Identity & Portrait',
    description: 'Core identity details and portrait photo',
    fields: [
      { key: 'photoUrl', label: 'Portrait Photo', defaultEnabled: true },
      { key: 'fullName', label: 'Full Name (English)', defaultEnabled: true },
      { key: 'nameBangla', label: 'Bangla Name (পূর্ণ নাম)', defaultEnabled: false },
      { key: 'idNumber', label: 'ID / Badge / Roll Number', defaultEnabled: true },
      { key: 'nationalId', label: 'National ID / Passport / NID No', defaultEnabled: false },
      { key: 'gender', label: 'Gender / লিঙ্গ', defaultEnabled: false },
      { key: 'dateOfBirth', label: 'Date of Birth / জন্ম তারিখ', defaultEnabled: false },
      { key: 'bloodGroup', label: 'Blood Group / রক্তের গ্রুপ', defaultEnabled: true },
    ],
  },
  {
    id: 'family',
    title: '2. Family & Bangla Bio Details',
    description: 'Paternal, maternal, marital, and regional details',
    fields: [
      { key: 'fatherName', label: "Father's Name / পিতার নাম", defaultEnabled: false },
      { key: 'motherName', label: "Mother's Name / মাতার নাম", defaultEnabled: false },
      { key: 'spouseName', label: "Spouse's Name", defaultEnabled: false },
      { key: 'maritalStatus', label: 'Marital Status', defaultEnabled: false },
      { key: 'religion', label: 'Religion / ধর্ম', defaultEnabled: false },
      { key: 'district', label: 'Home District / নিজ জেলা', defaultEnabled: false },
      { key: 'nationality', label: 'Nationality / জাতীয়তা', defaultEnabled: false },
    ],
  },
  {
    id: 'organization',
    title: '3. Organization & Academic Credentials',
    description: 'Department, role, campus, supervisor, and validity dates',
    fields: [
      { key: 'department', label: 'Department / Faculty / Stream', defaultEnabled: true },
      { key: 'designation', label: 'Designation / Role / Class', defaultEnabled: true },
      { key: 'roleType', label: 'Role Type (Employee/Student)', defaultEnabled: false },
      { key: 'campus', label: 'Campus / Branch Location', defaultEnabled: false },
      { key: 'reportingManager', label: 'Reporting Manager / Advisor', defaultEnabled: false },
      { key: 'joiningDate', label: 'Joining / Admission Date', defaultEnabled: false },
      { key: 'validThru', label: 'Card Expiry / Valid Until', defaultEnabled: false },
    ],
  },
  {
    id: 'contact',
    title: '4. Contact & Emergency Details',
    description: 'Phone, email, emergency guardian, and address',
    fields: [
      { key: 'phone', label: 'Personal Phone / Mobile', defaultEnabled: true },
      { key: 'email', label: 'Email Address', defaultEnabled: false },
      { key: 'emergencyContactName', label: 'Emergency Contact Name', defaultEnabled: false },
      { key: 'emergencyContactRelation', label: 'Emergency Relationship', defaultEnabled: false },
      { key: 'emergencyPhone', label: 'Emergency Phone', defaultEnabled: false },
      { key: 'address', label: 'Residential Address / স্থায়ী ঠিকানা', defaultEnabled: false },
    ],
  },
  {
    id: 'security',
    title: '5. Security, Card Chip & Internal Notes',
    description: 'RFID chip UID, QR/barcode override, status, and remarks',
    fields: [
      { key: 'rfid', label: 'RFID / Smart Chip UID', defaultEnabled: false },
      { key: 'barcodePayload', label: 'Barcode / QR Payload Override', defaultEnabled: false },
      { key: 'status', label: 'Credential Status', defaultEnabled: false },
      { key: 'printStatus', label: 'Print Status', defaultEnabled: false },
      { key: 'notes', label: 'Internal Remarks & Notes', defaultEnabled: false },
    ],
  },
];

export const ALL_DATA_ENTRY_FIELD_KEYS = DATA_ENTRY_FIELD_GROUPS.flatMap((g) =>
  g.fields.map((f) => f.key)
);

/**
 * Resolves the active enabled field keys list for an organization.
 * Falls back to DEFAULT_ENABLED_FIELDS if Super Admin has not customized this org yet.
 */
export function resolveEnabledFieldsForOrg(org) {
  if (org && Array.isArray(org.enabledFields)) {
    return org.enabledFields;
  }
  return DEFAULT_ENABLED_FIELDS;
}
