import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { parseSpreadsheet } from '../../utils/csvParser';
import { X, Upload, CheckCircle2, AlertCircle, FileSpreadsheet, Download } from 'lucide-react';
import { db, isFirebaseConfigured } from '../../config/firebase';
import { writeBatch, doc, collection, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { buildPublicCardPayload } from '../../utils/publicCardSync';
import { resolveEnabledFieldsForOrg } from '../../constants/fieldControls';

const STANDARD_FIELDS = [
  { key: 'fullName', label: 'Full Name (English) *', required: true },
  { key: 'nameBangla', label: 'Bangla Name (নাম - বাংলায়)', required: false },
  { key: 'idNumber', label: 'ID / Badge / Roll No *', required: true },
  { key: 'department', label: 'Department / Faculty / Stream', required: false },
  { key: 'designation', label: 'Designation / Class / Role', required: false },
  { key: 'roleType', label: 'Role Type (Employee/Student)', required: false },
  { key: 'bloodGroup', label: 'Blood Group', required: false },
  { key: 'gender', label: 'Gender', required: false },
  { key: 'dateOfBirth', label: 'Date of Birth', required: false },
  { key: 'fatherName', label: "Father's Name (পিতার নাম)", required: false },
  { key: 'motherName', label: "Mother's Name (মাতার নাম)", required: false },
  { key: 'maritalStatus', label: 'Marital Status', required: false },
  { key: 'religion', label: 'Religion', required: false },
  { key: 'district', label: 'Home District / Birth Place', required: false },
  { key: 'nationality', label: 'Nationality', required: false },
  { key: 'nationalId', label: 'National ID / SSN / Passport', required: false },
  { key: 'joiningDate', label: 'Joining / Admission Date', required: false },
  { key: 'validThru', label: 'Valid Thru / Expiry Date', required: false },
  { key: 'reportingManager', label: 'Manager / Supervisor / Advisor', required: false },
  { key: 'campus', label: 'Campus / Branch Location', required: false },
  { key: 'phone', label: 'Mobile / Phone Number', required: false },
  { key: 'email', label: 'Email Address', required: false },
  { key: 'emergencyContactName', label: 'Emergency Contact Person', required: false },
  { key: 'emergencyContactRelation', label: 'Emergency Contact Relation', required: false },
  { key: 'emergencyPhone', label: 'Emergency Phone Number', required: false },
  { key: 'address', label: 'Residential Address', required: false },
  { key: 'rfid', label: 'RFID / NFC Card UID', required: false },
  { key: 'photoUrl', label: 'Photo URL', required: false },
];

export default function BulkImportModal({
  isOpen,
  onClose,
  orgId,
  templateId,
  onImportComplete,
}) {
  const { organization, allOrganizations, currentUser, isSuperAdmin } = useAuth();
  const targetOrgObj =
    (allOrganizations || []).find((o) => o.id === orgId) || organization || {};
  const orgEnabledFields = resolveEnabledFieldsForOrg(targetOrgObj);
  const visibleStandardFields = isSuperAdmin
    ? STANDARD_FIELDS
    : STANDARD_FIELDS.filter((f) => orgEnabledFields.includes(f.key));
  const [file, setFile] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [parsedRows, setParsedRows] = useState([]);
  const [sheetNames, setSheetNames] = useState([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [columnMapping, setColumnMapping] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [importProgress, setImportProgress] = useState(null);

  if (!isOpen) return null;

  const handleDownloadSampleExcel = () => {
    const sampleData = [
      {
        'Full Name': 'Tanvir Ahmed',
        'Bangla Name': 'তানভীর আহমেদ',
        'ID Number': 'EMP-2026-001',
        'Department': 'Engineering',
        'Designation': 'Software Engineer',
        'Role Type': 'Employee',
        'Blood Group': 'B+',
        'Gender': 'Male',
        'Date of Birth': '1996-05-14',
        'Father Name': 'Md. Rafiqul Islam',
        'Mother Name': 'Nasima Begum',
        'Phone': '01711-000001',
        'Email': 'tanvir@company.com',
        'Joining Date': '2024-01-10',
        'Valid Thru': '2027-12-31',
        'Address': 'Dhanmondi, Dhaka-1205',
      },
      {
        'Full Name': 'Nusrat Jahan',
        'Bangla Name': 'নুসরাত জাহান',
        'ID Number': 'EMP-2026-002',
        'Department': 'Human Resources',
        'Designation': 'HR Executive',
        'Role Type': 'Employee',
        'Blood Group': 'O+',
        'Gender': 'Female',
        'Date of Birth': '1998-09-22',
        'Father Name': 'Kamrul Hasan',
        'Mother Name': 'Salma Akter',
        'Phone': '01811-000002',
        'Email': 'nusrat@company.com',
        'Joining Date': '2025-03-01',
        'Valid Thru': '2027-12-31',
        'Address': 'Uttara, Dhaka-1230',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Employees');
    XLSX.writeFile(workbook, 'ID_Card_Import_Template.xlsx');
  };

  const loadParsedFile = async (selectedFile, targetSheet) => {
    setError(null);
    setLoading(true);

    try {
      const {
        headers: parsedHeaders,
        rows,
        suggestedMapping,
        sheetNames: sheets = [],
        activeSheet: currentSheet = '',
      } = await parseSpreadsheet(selectedFile, targetSheet);
      setHeaders(parsedHeaders);
      setParsedRows(rows);
      setSheetNames(sheets);
      setActiveSheet(currentSheet);
      setColumnMapping(suggestedMapping);
    } catch (err) {
      setError(err.message || 'Failed to read spreadsheet file');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    await loadParsedFile(selectedFile);
  };

  const handleSheetChange = async (e) => {
    const nextSheet = e.target.value;
    if (!file || !nextSheet) return;
    await loadParsedFile(file, nextSheet);
  };

  const handleMappingChange = (fieldKey, headerName) => {
    setColumnMapping((prev) => ({
      ...prev,
      [fieldKey]: headerName || undefined,
    }));
  };

  const handleCommitImport = async () => {
    if (!columnMapping.fullName || !columnMapping.idNumber) {
      setError('Both Full Name and ID Number must be mapped to proceed.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const recordsToInsert = parsedRows.map((row, index) => {
        const fullName = String(row[columnMapping.fullName] || '').trim();
        const idNumber = String(row[columnMapping.idNumber] || `ID-${index + 1}`).trim();
        const photoUrl = columnMapping.photoUrl ? String(row[columnMapping.photoUrl] || '').trim() : null;

        const customFields = {};
        for (const [key, mappedHeader] of Object.entries(columnMapping)) {
          if (!['fullName', 'idNumber', 'photoUrl'].includes(key) && mappedHeader) {
            customFields[key] = String(row[mappedHeader] || '').trim();
          }
        }

        return {
          id: `rec-${Date.now()}-${index}`,
          templateId: templateId || 'tpl-corporate',
          orgId: orgId || '',
          orgName: targetOrgObj?.name || '',
          createdBy: currentUser?.email || '',
          fullName,
          nameBangla: customFields.nameBangla || '',
          idNumber,
          photoUrl: photoUrl || null,
          customFields,
          printStatus: 'pending',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }).filter((r) => r.fullName.length > 0);

      if (recordsToInsert.length === 0) {
        throw new Error('No valid rows with names found in file.');
      }

      // If Firebase Firestore is active: Execute batched writes (<= 200 records * 2 writes = 400 ops per batch)
      if (isFirebaseConfigured && db && orgId) {
        const recordsCol = collection(db, 'organizations', orgId, 'records');
        const BATCH_SIZE = 200; // 2 writes per record (records + public_cards) <= 400 < 500 limit
        const totalBatches = Math.ceil(recordsToInsert.length / BATCH_SIZE);

        for (let b = 0; b < totalBatches; b++) {
          const batch = writeBatch(db);
          const chunk = recordsToInsert.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);

          chunk.forEach((rec) => {
            const docRef = doc(recordsCol);
            rec.id = docRef.id;
            batch.set(docRef, {
              ...rec,
              id: docRef.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(
              doc(db, 'public_cards', docRef.id),
              buildPublicCardPayload(rec, targetOrgObj),
              { merge: true }
            );
          });

          setImportProgress(`Committing batch ${b + 1} of ${totalBatches}...`);
          await batch.commit();
        }
      }

      onImportComplete(recordsToInsert);
      onClose();
    } catch (err) {
      console.error('Import error:', err);
      setError(err.message || 'Import failed.');
    } finally {
      setLoading(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-slate-100 text-sm">Bulk Import Roster (CSV / Excel)</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* File Picker */}
          {!file ? (
            <div className="space-y-3">
              <label className="border-2 border-dashed border-slate-700 hover:border-indigo-500/50 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center cursor-pointer bg-slate-800/40 hover:bg-slate-800/60 transition-colors text-center">
                <Upload className="w-8 h-8 text-indigo-400 mb-2" />
                <p className="font-medium text-slate-200">Click to upload or drag &amp; drop Excel / CSV</p>
                <p className="text-slate-400 text-[11px] mt-1">
                  Supports Excel (.xlsx, .xls) &amp; CSV/TSV up to thousands of records
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls,.ods,.csv,.tsv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-slate-800/40 border border-slate-800 rounded-xl p-3">
                <span className="text-slate-400 text-[11px]">
                  Need a ready-to-fill Excel format with all supported columns?
                </span>
                <button
                  type="button"
                  onClick={handleDownloadSampleExcel}
                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-medium transition-colors shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-800/60 p-3 rounded-xl border border-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-medium text-slate-200 truncate">{file.name}</span>
                  <span className="text-slate-400 shrink-0">({parsedRows.length} rows)</span>
                </div>
                <div className="flex items-center gap-2">
                  {sheetNames.length > 1 && (
                    <select
                      value={activeSheet}
                      onChange={handleSheetChange}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500"
                      title="Select Excel Worksheet"
                    >
                      {sheetNames.map((s) => (
                        <option key={s} value={s}>
                          Sheet: {s}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setHeaders([]);
                      setParsedRows([]);
                      setSheetNames([]);
                      setActiveSheet('');
                    }}
                    className="text-slate-400 hover:text-red-400 text-[11px] font-medium"
                  >
                    Change File
                  </button>
                </div>
              </div>

              {/* Column Mapping Section */}
              <div className="space-y-2">
                <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                  Map Columns to ID Card Fields
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {visibleStandardFields.map((field) => (
                    <div
                      key={field.key}
                      className="bg-slate-800/40 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1"
                    >
                      <label className="text-[11px] font-medium text-slate-300">
                        {field.label}
                      </label>
                      <select
                        value={columnMapping[field.key] || ''}
                        onChange={(e) => handleMappingChange(field.key, e.target.value)}
                        className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200 focus:border-indigo-500"
                      >
                        <option value="">-- None / Skip --</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            Spreadsheet Column: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Data Preview */}
              {parsedRows.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <h4 className="font-semibold text-slate-400 uppercase tracking-wider text-[11px]">
                    Preview (First 3 Rows)
                  </h4>
                  <div className="overflow-x-auto border border-slate-800 rounded-lg">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-800 text-slate-300">
                        <tr>
                          <th className="p-2">Full Name</th>
                          <th className="p-2">ID Number</th>
                          <th className="p-2">Dept / Class</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-slate-300">
                        {parsedRows.slice(0, 3).map((r, i) => (
                          <tr key={i} className="hover:bg-slate-800/40">
                            <td className="p-2 font-medium">
                              {columnMapping.fullName ? r[columnMapping.fullName] || '—' : '—'}
                            </td>
                            <td className="p-2 font-mono text-indigo-400">
                              {columnMapping.idNumber ? r[columnMapping.idNumber] || '—' : '—'}
                            </td>
                            <td className="p-2">
                              {columnMapping.department ? r[columnMapping.department] || '—' : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 flex items-center justify-between bg-slate-900 text-xs">
          <span className="text-slate-400">
            {importProgress || (parsedRows.length > 0 ? `${parsedRows.length} rows ready` : '')}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleCommitImport}
              disabled={loading || parsedRows.length === 0}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30 disabled:opacity-50"
            >
              {loading ? 'Importing...' : `Import ${parsedRows.length} Records`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
