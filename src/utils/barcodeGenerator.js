import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

const cleanVCardText = (val) =>
  String(val || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();

/**
 * Builds a standard vCard 3.0 payload for mobile phone contact saving.
 * Includes Name, Phone Number, Designation, and Company Name.
 */
export function buildVCardPayload(record = {}, companyName = '') {
  const fullName = cleanVCardText(record.fullName || record.name || 'Employee Name');
  const phone = cleanVCardText(
    record.phone ||
      record.customFields?.phone ||
      record.customFields?.mobile ||
      record.customFields?.emergencyPhone ||
      ''
  );
  const designation = cleanVCardText(
    record.designation ||
      record.customFields?.designation ||
      record.customFields?.department ||
      ''
  );
  const orgName = cleanVCardText(
    companyName || record.organizationName || record.orgName || ''
  );

  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : nameParts[0] || '';
  const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${lastName};${firstName};;;`,
    `FN:${fullName}`,
  ];
  if (orgName) lines.push(`ORG:${orgName}`);
  if (designation) lines.push(`TITLE:${designation}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
  lines.push('END:VCARD');

  return lines.join('\r\n');
}

/**
 * Builds the live web verification URL payload for a record.
 */
export function buildVerifyUrlPayload(record = {}, fallbackValue = 'ID-SAMPLE') {
  const rawField =
    record.id && !String(record.id).startsWith('sample-')
      ? record.id
      : record.idNumber || fallbackValue || 'ID-SAMPLE';
  const rawStr = String(rawField).trim();
  if (rawStr.startsWith('http://') || rawStr.startsWith('https://')) {
    return rawStr;
  }
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://employee.idcard.bd';
  return `${origin}/verify/${encodeURIComponent(rawStr)}`;
}

/**
 * Resolves final QR payload based on element qrMode ('verify' | 'vcard').
 */
export function buildQrPayload(elem = {}, record = {}, options = {}) {
  const mode = elem.qrMode === 'vcard' ? 'vcard' : 'verify';
  if (mode === 'vcard') {
    return buildVCardPayload(record, options.companyName);
  }

  const boundVal = elem.fieldKey
    ? record[elem.fieldKey] ?? (record.customFields && record.customFields[elem.fieldKey])
    : null;
  if (
    typeof boundVal === 'string' &&
    (boundVal.startsWith('http://') || boundVal.startsWith('https://'))
  ) {
    return boundVal;
  }

  return buildVerifyUrlPayload(record, elem.fallback || 'ID-SAMPLE');
}

/**
 * Generate a high-resolution QR code Data URL.
 * @param {string} text - Payload to encode in QR code
 * @param {object} options - Optional styling parameters
 * @returns {Promise<string>} Data URL string
 */
export async function generateQrCodeDataUrl(text, options = {}) {
  if (!text || typeof text !== 'string') {
    text = 'SAMPLE-QR';
  }
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      errorCorrectionLevel: options.errorCorrectionLevel || 'M',
      margin: options.margin !== undefined ? options.margin : 1,
      width: options.width || 400,
      color: {
        dark: options.darkColor || '#000000',
        light: options.lightColor || '#ffffff',
      },
    });
    return dataUrl;
  } catch (err) {
    console.error('Failed to generate QR code data URL:', err);
    return null;
  }
}

/**
 * Generate a high-resolution 1D Barcode (e.g. CODE128) Data URL via an offscreen HTML5 canvas.
 * @param {string} text - Text/ID to encode in barcode
 * @param {object} options - Format and appearance options
 * @returns {string|null} Data URL string
 */
export function generateBarcodeDataUrl(text, options = {}) {
  if (!text || typeof text !== 'string') {
    text = '1234567890';
  }

  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, text, {
      format: options.format || 'CODE128',
      lineColor: options.lineColor || '#000000',
      background: options.background || '#ffffff',
      width: options.width || 2,
      height: options.height || 60,
      displayValue: options.displayValue !== undefined ? options.displayValue : true,
      font: options.font || 'Roboto Mono, monospace',
      fontSize: options.fontSize || 14,
      fontOptions: 'bold',
      textMargin: 4,
      margin: options.margin !== undefined ? options.margin : 8,
    });
    return canvas.toDataURL('image/png');
  } catch (err) {
    console.error('Failed to generate Barcode data URL:', err);
    return null;
  }
}
