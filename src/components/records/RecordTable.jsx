import React, { useState } from 'react';
import {
  Search,
  Trash2,
  Camera,
  CheckCircle,
  Clock,
  Printer,
  UserPlus,
  User,
  Pencil,
  RotateCw,
  Truck,
  Send,
  Eye,
  Building2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  X,
  Share2,
  Link2,
} from 'lucide-react';

export default function RecordTable({
  records,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDeleteRecords,
  onOpenCropModal,
  onOpenAddModal,
  onOpenPrintModal,
  onEditRecord,
  onViewRecord,
  onSendToPrint,
  onUpdateIdNumber,
  onShareSelected,
  showOrganization = false,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [editingIdKey, setEditingIdKey] = useState(null);
  const [editingIdValue, setEditingIdValue] = useState('');
  const [savingIdKey, setSavingIdKey] = useState(null);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-500 inline ml-1 opacity-70" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-indigo-400 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-indigo-400 inline ml-1" />
    );
  };

  const getRowKey = (rec) => `${rec.orgId || 'local'}:${rec.id}`;

  const startEditId = (record) => {
    setEditingIdKey(getRowKey(record));
    setEditingIdValue(record.idNumber || '');
  };

  const cancelEditId = () => {
    setEditingIdKey(null);
    setEditingIdValue('');
  };

  const commitEditId = async (record) => {
    const trimmed = editingIdValue.trim();
    if (!trimmed) return;
    if (trimmed === (record.idNumber || '').trim()) {
      cancelEditId();
      return;
    }
    const key = getRowKey(record);
    setSavingIdKey(key);
    try {
      if (onUpdateIdNumber) {
        await onUpdateIdNumber(record, trimmed);
      }
      cancelEditId();
    } finally {
      setSavingIdKey(null);
    }
  };

  const filtered = records.filter((r) => {
    const matchesSearch =
      r.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.nameBangla?.includes(searchTerm) ||
      r.customFields?.nameBangla?.includes(searchTerm) ||
      r.idNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.customFields?.department?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.orgName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.createdByEmail?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.sharedSummary?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.sharedType?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'pending'
        ? !r.printStatus || r.printStatus === 'pending'
        : r.printStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const formatShortDate = (val) => {
    if (!val) return '';
    let d = null;
    if (typeof val === 'string' || typeof val === 'number') {
      d = new Date(val);
    } else if (typeof val?.toDate === 'function') {
      d = val.toDate();
    } else if (typeof val?.seconds === 'number') {
      d = new Date(val.seconds * 1000);
    }
    if (!d || Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const sortedFiltered = React.useMemo(() => {
    if (!sortConfig.key) return filtered;
    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    const getSortValue = (rec) => {
      switch (sortConfig.key) {
        case 'fullName':
          return rec.fullName || '';
        case 'idNumber':
          return rec.idNumber || '';
        case 'department':
          return rec.customFields?.department || '';
        case 'bloodGroup':
          return rec.customFields?.bloodGroup || '';
        case 'printStatus':
          return rec.printStatus || 'pending';
        case 'created':
          return rec.createdByEmail || rec.createdBy || rec.orgName || '';
        case 'shared':
          return rec.sharedSummary || '';
        case 'sharedType':
          return rec.sharedType || 'None';
        default:
          return '';
      }
    };

    return [...filtered].sort((a, b) => {
      const va = String(getSortValue(a)).trim();
      const vb = String(getSortValue(b)).trim();
      return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [filtered, sortConfig]);

  const allSelected =
    sortedFiltered.length > 0 && sortedFiltered.every((r) => selectedIds.includes(r.id));

  // Render status badge
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'sent_to_print':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[11px] font-semibold">
            <Clock className="w-3 h-3" />
            Sent to Print
          </span>
        );
      case 'printing':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px] font-semibold">
            <RotateCw className="w-3 h-3 animate-spin" style={{ animationDuration: '4s' }} />
            In Printing
          </span>
        );
      case 'printed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
            <CheckCircle className="w-3 h-3" />
            Printed
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 text-[11px] font-semibold">
            <Truck className="w-3 h-3" />
            Delivered
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-700/50 text-slate-400 border border-slate-700 text-[11px]">
            <Clock className="w-3 h-3" />
            Pending Draft
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
      {/* Top Filter & Action Bar */}
      <div className="p-3 sm:p-4 border-b border-slate-800 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 text-xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search records by name, ID number, or dept..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-800/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 text-xs"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center bg-slate-800/80 p-1 rounded-xl border border-slate-700 overflow-x-auto max-w-full no-scrollbar whitespace-nowrap">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'all'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All ({records.length})
          </button>
          <button
            onClick={() => setStatusFilter('sent_to_print')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'sent_to_print'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Sent to Print ({records.filter((r) => r.printStatus === 'sent_to_print').length})
          </button>
          <button
            onClick={() => setStatusFilter('printing')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'printing'
                ? 'bg-amber-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            In Printing ({records.filter((r) => r.printStatus === 'printing').length})
          </button>
          <button
            onClick={() => setStatusFilter('printed')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'printed'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Printed ({records.filter((r) => r.printStatus === 'printed').length})
          </button>
          <button
            onClick={() => setStatusFilter('delivered')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'delivered'
                ? 'bg-purple-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Delivered ({records.filter((r) => r.printStatus === 'delivered').length})
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 ${
              statusFilter === 'pending'
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Pending ({records.filter((r) => !r.printStatus || r.printStatus === 'pending').length})
          </button>
        </div>

        {/* Batch Actions & Print Button */}
        <div className="flex items-center flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <>
              <button
                onClick={() => onDeleteRecords(selectedIds)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600/20 text-red-300 hover:bg-red-600/30 border border-red-500/30 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ({selectedIds.length})</span>
              </button>

              {onSendToPrint && (
                <button
                  onClick={() => onSendToPrint(selectedIds)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 border border-blue-500/30 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send to Print ({selectedIds.length})</span>
                </button>
              )}

              {onShareSelected && (
                <button
                  onClick={() => onShareSelected(selectedIds)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600/20 text-purple-200 hover:bg-purple-600/30 border border-purple-500/30 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share ({selectedIds.length})</span>
                </button>
              )}

              <button
                onClick={() => onOpenPrintModal(selectedIds)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Preview ({selectedIds.length})</span>
              </button>
            </>
          )}

          <button
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5 text-indigo-400" />
            <span>Add Single</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className={`w-full text-left text-xs ${showOrganization ? 'min-w-[980px]' : 'min-w-[700px]'}`}>
          <thead className="bg-slate-800/60 text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-800">
            <tr>
              <th className="p-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) => onSelectAll(e.target.checked, sortedFiltered.map((r) => r.id))}
                  className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0 cursor-pointer"
                />
              </th>
              <th
                onClick={() => handleSort('fullName')}
                className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                title="Sort by Person Name"
              >
                Person / Photo {renderSortIcon('fullName')}
              </th>
              <th
                onClick={() => handleSort('idNumber')}
                className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                title="Sort by ID / Badge Number"
              >
                ID / Badge Number {renderSortIcon('idNumber')}
              </th>
              <th
                onClick={() => handleSort('department')}
                className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                title="Sort by Department"
              >
                Department / Role {renderSortIcon('department')}
              </th>
              <th
                onClick={() => handleSort('bloodGroup')}
                className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                title="Sort by Blood Group"
              >
                Blood Group {renderSortIcon('bloodGroup')}
              </th>
              <th
                onClick={() => handleSort('printStatus')}
                className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                title="Sort by Print Status"
              >
                Print Status {renderSortIcon('printStatus')}
              </th>
              {showOrganization && (
                <>
                  <th
                    onClick={() => handleSort('created')}
                    className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                    title="Sort by Creator / Created Date"
                  >
                    Created {renderSortIcon('created')}
                  </th>
                  <th
                    onClick={() => handleSort('shared')}
                    className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                    title="Sort by Shared User"
                  >
                    Shared {renderSortIcon('shared')}
                  </th>
                  <th
                    onClick={() => handleSort('sharedType')}
                    className="p-3 cursor-pointer select-none hover:text-slate-200 transition-colors"
                    title="Sort by Shared Type"
                  >
                    Shared Type {renderSortIcon('sharedType')}
                  </th>
                </>
              )}
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 text-slate-200">
            {sortedFiltered.length === 0 ? (
              <tr>
                <td colSpan={showOrganization ? 10 : 7} className="p-12 text-center text-slate-400">
                  <div className="flex flex-col items-center gap-2">
                    <User className="w-8 h-8 text-slate-600" />
                    <p className="font-medium">No records match your search or filter.</p>
                    <p className="text-[11px] text-slate-500">
                      Import a CSV or click &quot;Add Single&quot; above to create ID records.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              sortedFiltered.map((record) => {
                const rowKey = getRowKey(record);
                const isChecked = selectedIds.includes(record.id);
                const isEditingId = editingIdKey === rowKey;
                const isSavingId = savingIdKey === rowKey;

                return (
                  <tr
                    key={rowKey}
                    className={`hover:bg-slate-800/40 transition-colors ${
                      isChecked ? 'bg-indigo-600/5' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleSelect(record.id)}
                        className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0 cursor-pointer"
                      />
                    </td>

                    {/* Person / Avatar / Name */}
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="relative group w-10 h-12 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden shrink-0">
                          {record.photoUrl ? (
                            <img
                              src={record.photoUrl}
                              alt={record.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-600">
                              <User className="w-5 h-5" />
                            </div>
                          )}
                          <button
                            onClick={() => onOpenCropModal(record)}
                            title="Upload / Crop Photo"
                            className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-100">{record.fullName}</p>
                          {(record.nameBangla || record.customFields?.nameBangla) && (
                            <p
                              className="text-xs text-indigo-400 font-medium"
                              style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                            >
                              {record.nameBangla || record.customFields?.nameBangla}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400">
                            {record.customFields?.designation || record.email || 'Member'}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            {showOrganization && record.orgName && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/20 text-[10px] font-medium">
                                <Building2 className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate max-w-[180px]">{record.orgName}</span>
                              </span>
                            )}
                            {record.isLiveShared && (
                              <span
                                title={`Live Shared Access from ${record.sharedOwnerEmail || record.orgName}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-medium"
                              >
                                <Link2 className="w-2.5 h-2.5 shrink-0 text-indigo-400" />
                                <span className="truncate max-w-[190px]">
                                  Live Shared: {record.sharedOwnerEmail || record.orgName}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* ID Number (Inline Editable) */}
                    <td className="p-3 font-mono font-medium text-indigo-300">
                      {isEditingId ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={editingIdValue}
                            disabled={isSavingId}
                            onChange={(e) => setEditingIdValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitEditId(record);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelEditId();
                              }
                            }}
                            className="w-28 sm:w-32 bg-slate-950 border border-indigo-500 rounded-lg px-2 py-1 text-xs font-mono text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitEditId(record)}
                            disabled={isSavingId}
                            title="Save ID Number (Enter)"
                            className="p-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditId}
                            disabled={isSavingId}
                            title="Cancel (Esc)"
                            className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditId(record)}
                          title="Click to edit ID / Badge Number directly"
                          className="group/id inline-flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-lg hover:bg-slate-800/90 border border-transparent hover:border-slate-700 transition-colors text-left"
                        >
                          <span>{record.idNumber || '—'}</span>
                          <Pencil className="w-3 h-3 text-slate-500 group-hover/id:text-indigo-400 opacity-60 group-hover/id:opacity-100 shrink-0" />
                        </button>
                      )}
                    </td>

                    {/* Department / Class */}
                    <td className="p-3 text-slate-300">
                      {record.customFields?.department || '—'}
                    </td>

                    {/* Blood Group */}
                    <td className="p-3 text-slate-300">
                      {record.customFields?.bloodGroup ? (
                        <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-mono text-[11px]">
                          {record.customFields.bloodGroup}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>

                    {/* Print Status */}
                    <td className="p-3">{renderStatusBadge(record.printStatus)}</td>

                    {/* Super Admin Only Columns: Created, Shared, Shared Type */}
                    {showOrganization && (
                      <>
                        {/* Created */}
                        <td className="p-3">
                          <div className="space-y-0.5 max-w-[170px]">
                            <p className="text-[11px] font-medium text-slate-200 truncate font-mono" title={record.createdByEmail || record.createdBy || record.orgName}>
                              {record.createdByEmail || record.createdBy || record.orgName || '—'}
                            </p>
                            {formatShortDate(record.createdAt) && (
                              <p className="text-[10px] text-slate-500 font-mono">
                                {formatShortDate(record.createdAt)}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Shared */}
                        <td className="p-3">
                          <div className="max-w-[180px]">
                            {record.sharedSummary && record.sharedSummary !== '—' ? (
                              <p
                                className="text-[11px] text-indigo-300 font-mono truncate"
                                title={record.sharedSummary}
                              >
                                {record.sharedSummary}
                              </p>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </div>
                        </td>

                        {/* Shared Type */}
                        <td className="p-3">
                          {record.sharedType === 'Live Share' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold whitespace-nowrap">
                              <Link2 className="w-2.5 h-2.5" />
                              Live Share
                            </span>
                          ) : record.sharedType === 'Copied' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold whitespace-nowrap">
                              Copied
                            </span>
                          ) : record.sharedType === 'Transferred' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold whitespace-nowrap">
                              Transferred
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">None</span>
                          )}
                        </td>
                      </>
                    )}

                    {/* Actions */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => (onViewRecord ? onViewRecord(record) : null)}
                          title="View Full Record Details"
                          className="p-1.5 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded-lg"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onEditRecord ? onEditRecord(record) : null}
                          title="Edit Full Data Record"
                          className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onOpenPrintModal([record.id])}
                          title="Preview Card & Send to Print"
                          className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded-lg"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onOpenCropModal(record)}
                          title="Set Photo"
                          className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-800 rounded-lg"
                        >
                          <Camera className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteRecords([record.id])}
                          title="Delete"
                          className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
