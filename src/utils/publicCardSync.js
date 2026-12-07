import { doc, writeBatch, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';

/**
 * Builds the public verification document payload stored in /public_cards/{recordId}.
 * Merges cardholder identity fields with issuing company metadata so anyone scanning
 * the verification QR sees live validity + company profile without needing auth.
 */
export function buildPublicCardPayload(record = {}, org = {}) {
  const custom = record.customFields || {};
  const id = record.id || record.idNumber;
  return {
    id,
    idNumber: record.idNumber || id || '',
    fullName: record.fullName || '',
    nameBangla: record.nameBangla || custom.nameBangla || '',
    photoUrl: record.photoUrl || '',
    designation: record.designation || custom.designation || '',
    department: record.department || custom.department || '',
    joiningDate: record.joiningDate || custom.joiningDate || '',
    validThru: record.validThru || custom.validThru || '',
    bloodGroup: record.bloodGroup || custom.bloodGroup || '',
    phone: record.phone || custom.phone || '',
    email: record.email || custom.email || '',
    status: record.status || custom.status || 'active',
    orgId: record.orgId || org?.id || '',
    organizationName:
      org?.name || record.organizationName || record.orgName || 'ID Card Studio Client',
    organizationNameBangla: org?.nameBangla || record.organizationNameBangla || '',
    organizationTagline: org?.tagline || record.organizationTagline || '',
    organizationLogoUrl: org?.logoUrl || record.organizationLogoUrl || '',
    organizationPhone: org?.phone || record.organizationPhone || '',
    organizationEmail: org?.email || record.organizationEmail || '',
    organizationWebsite: org?.website || record.organizationWebsite || '',
    organizationAddress: org?.address || record.organizationAddress || '',
    updatedAt: serverTimestamp(),
  };
}

/**
 * Mirrors a single record to /public_cards/{id}. Best-effort, never throws on UI.
 */
export async function syncRecordToPublicCard(record, org = {}) {
  if (!isFirebaseConfigured || !db || !record?.id) return;
  try {
    await setDoc(doc(db, 'public_cards', record.id), buildPublicCardPayload(record, org), {
      merge: true,
    });
  } catch (err) {
    console.warn('Could not sync record to public_cards:', err);
  }
}

/**
 * Batch-syncs a list of records to /public_cards so verification QRs resolve with company data.
 */
export async function syncRecordsToPublicCards(records = [], orgMap = {}, fallbackOrg = {}) {
  if (!isFirebaseConfigured || !db || !Array.isArray(records) || records.length === 0) return;
  const validRecords = records.filter((r) => r && r.id && !String(r.id).startsWith('sample'));
  if (validRecords.length === 0) return;

  const BATCH_SIZE = 400;
  try {
    for (let i = 0; i < validRecords.length; i += BATCH_SIZE) {
      const chunk = validRecords.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((rec) => {
        const org = (rec.orgId && orgMap[rec.orgId]) || fallbackOrg || {};
        batch.set(doc(db, 'public_cards', rec.id), buildPublicCardPayload(rec, org), {
          merge: true,
        });
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn('Could not batch sync records to public_cards:', err);
  }
}
