import React from 'react';
import {
  X,
  User,
  Building,
  Phone,
  Shield,
  Users,
  Pencil,
  Printer,
  Clock,
  CheckCircle,
  RotateCw,
  Truck,
  Calendar,
} from 'lucide-react';

const KNOWN_CUSTOM_KEYS = new Set([
  'nameBangla',
  'gender',
  'dateOfBirth',
  'bloodGroup',
  'nationality',
  'nationalId',
  'fatherName',
  'motherName',
  'spouseName',
  'maritalStatus',
  'religion',
  'district',
  'department',
  'designation',
  'roleType',
  'campus',
  'joiningDate',
  'validThru',
  'reportingManager',
  'phone',
  'email',
  'emergencyContactName',
  'emergencyContactRelation',
  'emergencyPhone',
  'address',
  'rfid',
  'barcodePayload',
  'notes',
  'status',
]);

function formatTimestamp(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? val : d.toLocaleString();
  }
  if (typeof val === 'object' && typeof val.seconds === 'number') {
    return new Date(val.seconds * 1000).toLocaleString();
  }
  return String(val);
}

function renderStatusBadge(status) {
  switch (status) {
    case 'sent_to_print':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[11px] font-semibold">
          <Clock className="w-3 h-3" /> Sent to Print
        </span>
      );
    case 'printing':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px] font-semibold">
          <RotateCw className="w-3 h-3" /> In Printing
        </span>
      );
    case 'printed':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold">
          <CheckCircle className="w-3 h-3" /> Printed
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[11px] font-semibold">
          <Truck className="w-3 h-3" /> Delivered
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[11px]">
          <Clock className="w-3 h-3" /> Pending Draft
        </span>
      );
  }
}

function DetailItem({ label, value, mono = false, bangla = false, fullWidth = false }) {
  const displayValue = value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '—';
  return (
    <div className={`bg-slate-800/40 border border-slate-800/90 rounded-xl p-2.5 ${fullWidth ? 'sm:col-span-2' : ''}`}>
      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">{label}</p>
      <p
        className={`text-xs mt-0.5 break-words ${
          displayValue === '—' ? 'text-slate-500' : 'text-slate-100 font-medium'
        } ${mono ? 'font-mono text-indigo-300' : ''}`}
        style={bangla ? { fontFamily: '"Noto Sans Bengali", sans-serif' } : undefined}
      >
        {displayValue}
      </p>
    </div>
  );
}

export default function RecordViewModal({
  isOpen,
  onClose,
  record,
  onEdit,
  onPrint,
}) {
  if (!isOpen || !record) return null;

  const cf = record.customFields || {};
  const getVal = (key) => record[key] ?? cf[key] ?? '';

  const extraEntries = Object.entries(cf).filter(
    ([key, val]) => !KNOWN_CUSTOM_KEYS.has(key) && val !== undefined && val !== null && String(val).trim() !== ''
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
          <div className="flex items-center gap-2.5 min-w-0">
            <User className="w-5 h-5 text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-100 text-sm truncate">
                Full Record Details
              </h3>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                ID: {record.idNumber || '—'} &bull; Doc: {record.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-xs">
          {/* Profile Summary Card */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 bg-slate-800/50 border border-slate-800 rounded-2xl p-4">
            <div className="w-24 h-28 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
              {record.photoUrl ? (
                <img
                  src={record.photoUrl}
                  alt={record.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-slate-600" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h4 className="text-lg font-bold text-white">{record.fullName || 'Unnamed Member'}</h4>
                {renderStatusBadge(record.printStatus)}
              </div>

              {getVal('nameBangla') && (
                <p
                  className="text-sm text-indigo-300 font-medium"
                  style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                >
                  {getVal('nameBangla')}
                </p>
              )}

              <p className="text-xs text-slate-300">
                {[getVal('designation'), getVal('department')].filter(Boolean).join(' • ') || 'Member'}
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono text-[11px]">
                  ID: {record.idNumber || '—'}
                </span>
                {getVal('bloodGroup') && (
                  <span className="px-2.5 py-0.5 rounded-md bg-red-500/15 text-red-300 border border-red-500/30 font-mono text-[11px]">
                    Blood: {getVal('bloodGroup')}
                  </span>
                )}
                {getVal('roleType') && (
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 text-[11px]">
                    {getVal('roleType')}
                  </span>
                )}
                {getVal('status') && (
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[11px] uppercase">
                    {getVal('status')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 1. Personal & Identity */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <User className="w-3.5 h-3.5 text-indigo-400" />
              <span>1. Personal &amp; Identity Details</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <DetailItem label="Full Name (English)" value={record.fullName} />
              <DetailItem label="Bangla Name (নাম)" value={getVal('nameBangla')} bangla />
              <DetailItem label="ID / Badge Number" value={record.idNumber} mono />
              <DetailItem label="Gender" value={getVal('gender')} />
              <DetailItem label="Date of Birth" value={getVal('dateOfBirth')} />
              <DetailItem label="Blood Group" value={getVal('bloodGroup')} />
              <DetailItem label="Nationality" value={getVal('nationality')} />
              <DetailItem label="National ID / Passport" value={getVal('nationalId')} mono />
              <DetailItem label="Religion" value={getVal('religion')} />
              <DetailItem label="Marital Status" value={getVal('maritalStatus')} />
              <DetailItem label="Home District" value={getVal('district')} />
            </div>
          </div>

          {/* 2. Family Information */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <Users className="w-3.5 h-3.5 text-indigo-400" />
              <span>2. Family Information</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <DetailItem label="Father's Name" value={getVal('fatherName')} />
              <DetailItem label="Mother's Name" value={getVal('motherName')} />
              <DetailItem label="Spouse Name" value={getVal('spouseName')} />
            </div>
          </div>

          {/* 3. Organizational & Academic */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <Building className="w-3.5 h-3.5 text-indigo-400" />
              <span>3. Organizational &amp; Card Validity</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <DetailItem label="Department / Faculty" value={getVal('department')} />
              <DetailItem label="Designation / Role" value={getVal('designation')} />
              <DetailItem label="Role Type" value={getVal('roleType')} />
              <DetailItem label="Campus / Branch" value={getVal('campus')} />
              <DetailItem label="Joining / Admission Date" value={getVal('joiningDate')} />
              <DetailItem label="Valid Thru / Expiry" value={getVal('validThru')} />
              <DetailItem label="Reporting Manager" value={getVal('reportingManager')} />
              <DetailItem label="Assigned Template" value={record.templateId} mono />
            </div>
          </div>

          {/* 4. Contact & Emergency */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <Phone className="w-3.5 h-3.5 text-indigo-400" />
              <span>4. Contact &amp; Emergency</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <DetailItem label="Phone / Mobile" value={getVal('phone')} mono />
              <DetailItem label="Email Address" value={getVal('email')} />
              <DetailItem label="Emergency Contact Name" value={getVal('emergencyContactName')} />
              <DetailItem label="Emergency Relation" value={getVal('emergencyContactRelation')} />
              <DetailItem label="Emergency Phone" value={getVal('emergencyPhone')} mono />
              <DetailItem label="Residential Address" value={getVal('address')} fullWidth />
            </div>
          </div>

          {/* 5. Security & System Metadata */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5 text-indigo-400" />
              <span>5. Security, Chip &amp; Metadata</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <DetailItem label="RFID / Smart Chip UID" value={getVal('rfid')} mono />
              <DetailItem label="Barcode / QR Payload" value={getVal('barcodePayload')} mono />
              <DetailItem label="Credential Status" value={getVal('status')} />
              <DetailItem label="Created At" value={formatTimestamp(record.createdAt)} />
              <DetailItem label="Last Updated" value={formatTimestamp(record.updatedAt)} />
              <DetailItem label="Internal Notes" value={getVal('notes')} fullWidth />
            </div>
          </div>

          {/* Extra Custom Fields (if any) */}
          {extraEntries.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-slate-200 font-semibold text-xs uppercase tracking-wider">
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                <span>Additional Fields</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {extraEntries.map(([key, val]) => (
                  <DetailItem key={key} label={key} value={val} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-end gap-2 text-xs">
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(record);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-medium transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Record</span>
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPrint([record.id]);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Card</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
