import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Share2,
  Users,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Copy,
  MoveRight,
  Search,
  Link2,
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../../config/firebase';
import {
  collection,
  doc,
  writeBatch,
  setDoc,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import { buildPublicCardPayload } from '../../utils/publicCardSync';

export default function ShareRecordsModal({
  isOpen,
  onClose,
  allUsers = [],
  allOrganizations = [],
  allRecords = [],
  initialSourceOrgId = '',
  preselectedRecords = [],
  onShareComplete,
}) {
  const [sourceOrgId, setSourceOrgId] = useState('');
  const [targetOrgId, setTargetOrgId] = useState('');
  const [scope, setScope] = useState('all'); // 'preselected' | 'all' | 'custom'
  const [customSelectedIds, setCustomSelectedIds] = useState([]);
  const [shareMode, setShareMode] = useState('live'); // 'live' | 'copy' | 'move'
  const [targetFilter, setTargetFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [recordFilter, setRecordFilter] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [error, setError] = useState(null);

  // Build unified directory of accounts/organizations
  const accountOptions = useMemo(() => {
    const map = new Map();
    const emailIndex = new Map();

    const addAccount = (entry) => {
      const emailLower = (entry.email || entry.ownerEmail || '').trim().toLowerCase();
      let orgId = entry.orgId || entry.id || entry.uid;
      if (!orgId || orgId === 'superadmin-hq') return;

      // Merge entries that belong to the same user email so there are no duplicate accounts
      if (emailLower && emailIndex.has(emailLower)) {
        const mappedOrgId = emailIndex.get(emailLower);
        const existing = map.get(mappedOrgId) || {};
        map.set(mappedOrgId, {
          orgId: mappedOrgId,
          uid: entry.uid || existing.uid || mappedOrgId,
          email: entry.email || entry.ownerEmail || existing.email || '',
          displayName: entry.displayName || entry.ownerName || existing.displayName || '',
          orgName: entry.orgName || entry.name || existing.orgName || '',
        });
        return;
      }

      if (emailLower) {
        emailIndex.set(emailLower, orgId);
      }

      const existing = map.get(orgId) || {};
      map.set(orgId, {
        orgId,
        uid: entry.uid || existing.uid || orgId,
        email: entry.email || entry.ownerEmail || existing.email || '',
        displayName: entry.displayName || entry.ownerName || existing.displayName || '',
        orgName: entry.orgName || entry.name || existing.orgName || '',
      });
    };

    (allOrganizations || []).forEach((org) => addAccount(org));
    (allUsers || []).forEach((u) => addAccount(u));
    (allRecords || []).forEach((r) => {
      if (r.orgId) {
        addAccount({ orgId: r.orgId, orgName: r.orgName || r.orgId });
      }
    });

    return Array.from(map.values())
      .map((acc) => ({
        ...acc,
        recordCount: allRecords.filter((r) => r.orgId === acc.orgId).length,
      }))
      .sort((a, b) => b.recordCount - a.recordCount);
  }, [allUsers, allOrganizations, allRecords]);

  // Reset / initialize when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setProgressMsg('');
    setSourceFilter('');
    setTargetFilter('');
    setRecordFilter('');

    if (preselectedRecords && preselectedRecords.length > 0) {
      const firstOrg = preselectedRecords[0].orgId || initialSourceOrgId || '';
      setSourceOrgId(firstOrg);
      setScope('preselected');
      setCustomSelectedIds(preselectedRecords.map((r) => r.id));
    } else if (initialSourceOrgId) {
      setSourceOrgId(initialSourceOrgId);
      setScope('all');
      setCustomSelectedIds([]);
    } else {
      const firstWithRecords = accountOptions.find((a) => a.recordCount > 0);
      setSourceOrgId(firstWithRecords?.orgId || accountOptions[0]?.orgId || '');
      setScope('all');
      setCustomSelectedIds([]);
    }

    setTargetOrgId('');
    setShareMode('live');
  }, [isOpen, initialSourceOrgId, preselectedRecords]);

  if (!isOpen) return null;

  const sourceRecords = allRecords.filter((r) =>
    sourceOrgId ? r.orgId === sourceOrgId : true
  );

  const sourceAccount = accountOptions.find((a) => a.orgId === sourceOrgId);
  const targetAccount = accountOptions.find((a) => a.orgId === targetOrgId);

  const recordsToShare =
    scope === 'preselected' && preselectedRecords.length > 0
      ? preselectedRecords
      : scope === 'custom'
      ? sourceRecords.filter((r) => customSelectedIds.includes(r.id))
      : sourceRecords;

  const filteredSourceOptions = accountOptions.filter((a) => {
    const q = sourceFilter.toLowerCase();
    if (!q) return true;
    return (
      a.email.toLowerCase().includes(q) ||
      a.displayName.toLowerCase().includes(q) ||
      a.orgName.toLowerCase().includes(q) ||
      a.orgId.toLowerCase().includes(q)
    );
  });

  const filteredTargetOptions = accountOptions.filter((a) => {
    if (a.orgId === sourceOrgId && scope !== 'preselected') return false;
    const q = targetFilter.toLowerCase();
    if (!q) return true;
    return (
      a.email.toLowerCase().includes(q) ||
      a.displayName.toLowerCase().includes(q) ||
      a.orgName.toLowerCase().includes(q) ||
      a.orgId.toLowerCase().includes(q)
    );
  });

  const formatAccountLabel = (acc) => {
    const primary = acc.email || acc.displayName || acc.orgId;
    const secondary = acc.orgName && acc.orgName !== primary ? ` • ${acc.orgName}` : '';
    return `${primary}${secondary} (${acc.recordCount} records)`;
  };

  const handleToggleCustomId = (id) => {
    setCustomSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExecuteShare = async () => {
    if (!targetOrgId) {
      setError('Please select a destination user / organization to share records with.');
      return;
    }
    if (recordsToShare.length === 0) {
      setError('No records selected to share.');
      return;
    }
    if (scope !== 'preselected' && sourceOrgId === targetOrgId) {
      setError('Source and destination user cannot be the same.');
      return;
    }

    setSubmitting(true);
    setError(null);

    const targetName =
      targetAccount?.orgName || targetAccount?.displayName || targetAccount?.email || targetOrgId;
    const targetUid = targetAccount?.uid || targetOrgId;
    const sourceLabel =
      sourceAccount?.email || sourceAccount?.orgName || sourceOrgId || 'Source';
    const targetLabel = targetAccount?.email || targetAccount?.orgName || targetOrgId;

    const createdLocalRecords = [];

    try {
      // CASE A: LIVE COLLABORATIVE SHARE (No Copy — Both Users View & Edit Same Data)
      if (shareMode === 'live') {
        if (isFirebaseConfigured && db) {
          // Ensure target organization document exists
          await setDoc(
            doc(db, 'organizations', targetOrgId),
            {
              name: targetName,
              ownerUid: targetUid,
              ownerEmail: targetAccount?.email || '',
              designerEnabled: true,
            },
            { merge: true }
          ).catch(() => {});

          if (scope === 'all' && sourceOrgId) {
            setProgressMsg(`Granting live access to all records from ${sourceLabel}...`);
            // Allow targetUid in source organization's sharedWithUids
            await setDoc(
              doc(db, 'organizations', sourceOrgId),
              {
                sharedWithUids: arrayUnion(targetUid),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );

            // Also tag existing records with sharedWithUids so record-level queries succeed cleanly
            if (sourceRecords.length > 0 && sourceRecords.length <= 400) {
              const batch = writeBatch(db);
              sourceRecords.forEach((r) => {
                batch.set(
                  doc(db, 'organizations', sourceOrgId, 'records', r.id),
                  { sharedWithUids: arrayUnion(targetUid) },
                  { merge: true }
                );
              });
              await batch.commit().catch(() => {});
            }

            // Store sharedAccess grant on target user's organization subcollection
            await setDoc(
              doc(db, 'organizations', targetOrgId, 'sharedAccess', sourceOrgId),
              {
                sourceOrgId,
                sourceEmail: sourceLabel,
                sourceOrgName: sourceAccount?.orgName || sourceLabel,
                targetOrgId,
                targetUid,
                targetEmail: targetAccount?.email || targetLabel,
                scope: 'all',
                recordIds: [],
                permission: 'read_write',
                grantedBySuperAdmin: true,
                grantedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } else {
            // Selected / preselected records: group by source org
            const byOrg = new Map();
            recordsToShare.forEach((rec) => {
              const sOrg = rec.orgId || sourceOrgId;
              if (!sOrg) return;
              if (!byOrg.has(sOrg)) byOrg.set(sOrg, []);
              byOrg.get(sOrg).push(rec);
            });

            for (const [sOrg, recs] of byOrg.entries()) {
              const CHUNK_SIZE = 400;
              for (let b = 0; b < Math.ceil(recs.length / CHUNK_SIZE); b++) {
                const batch = writeBatch(db);
                const chunk = recs.slice(b * CHUNK_SIZE, (b + 1) * CHUNK_SIZE);
                setProgressMsg(
                  `Granting live edit access (batch ${b + 1}) for ${recs.length} record(s)...`
                );
                chunk.forEach((r) => {
                  batch.set(
                    doc(db, 'organizations', sOrg, 'records', r.id),
                    {
                      sharedWithUids: arrayUnion(targetUid),
                      updatedAt: serverTimestamp(),
                    },
                    { merge: true }
                  );
                });
                await batch.commit();
              }

              const sOrgAcc = accountOptions.find((a) => a.orgId === sOrg);
              await setDoc(
                doc(db, 'organizations', targetOrgId, 'sharedAccess', sOrg),
                {
                  sourceOrgId: sOrg,
                  sourceEmail: sOrgAcc?.email || sourceLabel,
                  sourceOrgName: sOrgAcc?.orgName || sOrg,
                  targetOrgId,
                  targetUid,
                  targetEmail: targetAccount?.email || targetLabel,
                  scope: 'selected',
                  recordIds: arrayUnion(...recs.map((r) => r.id)),
                  permission: 'read_write',
                  grantedBySuperAdmin: true,
                  grantedAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            }
          }
        }

        if (onShareComplete) {
          await onShareComplete({
            count: recordsToShare.length,
            mode: 'live',
            scope,
            sourceOrgId,
            targetOrgId,
            sourceLabel,
            targetLabel,
            movedIds: [],
            createdRecords: [],
          });
        }
        onClose();
        return;
      }

      // CASE B: COPY OR TRANSFER / MOVE
      if (isFirebaseConfigured && db) {
        // Ensure target organization document exists
        await setDoc(
          doc(db, 'organizations', targetOrgId),
          {
            name: targetName,
            ownerUid: targetAccount?.uid || targetOrgId,
            ownerEmail: targetAccount?.email || '',
            designerEnabled: true,
          },
          { merge: true }
        ).catch(() => {});

        const targetRecsCol = collection(db, 'organizations', targetOrgId, 'records');
        // 150 records per batch (2-3 ops per record -> safely under 500 Firestore batch ops limit)
        const CHUNK_SIZE = 150;
        const totalBatches = Math.ceil(recordsToShare.length / CHUNK_SIZE);

        for (let b = 0; b < totalBatches; b++) {
          const batch = writeBatch(db);
          const chunk = recordsToShare.slice(b * CHUNK_SIZE, (b + 1) * CHUNK_SIZE);

          setProgressMsg(
            `${shareMode === 'move' ? 'Transferring' : 'Sharing'} batch ${b + 1} of ${totalBatches} (${recordsToShare.length} records)...`
          );

          chunk.forEach((rec) => {
            const newDocRef = doc(targetRecsCol);
            const {
              id: oldId,
              orgId: oldOrgId,
              orgName: oldOrgName,
              createdAt: _oldCreatedAt,
              updatedAt: _oldUpdatedAt,
              ...restFields
            } = rec;

            const payload = {
              ...restFields,
              id: newDocRef.id,
              orgId: targetOrgId,
              orgName: targetName,
              sharedFromOrgId: oldOrgId || sourceOrgId || '',
              sharedFromEmail: sourceLabel,
              shareType: shareMode,
              sharedBySuperAdmin: true,
              sharedAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };

            batch.set(newDocRef, payload);

            // Mirror to public_cards for QR verification (with target organization details)
            const targetOrgObj =
              allOrganizations.find((o) => o.id === targetOrgId) || { name: targetName };
            const publicRef = doc(db, 'public_cards', newDocRef.id);
            batch.set(publicRef, buildPublicCardPayload(payload, targetOrgObj), { merge: true });

            // If Move mode: delete from source org
            if (shareMode === 'move' && oldId && (oldOrgId || sourceOrgId)) {
              const srcOrg = oldOrgId || sourceOrgId;
              batch.delete(doc(db, 'organizations', srcOrg, 'records', oldId));
              batch.delete(doc(db, 'public_cards', oldId));
            }

            createdLocalRecords.push({
              ...restFields,
              id: newDocRef.id,
              orgId: targetOrgId,
              orgName: targetName,
              sharedFromOrgId: oldOrgId || sourceOrgId || '',
              sharedFromEmail: sourceLabel,
              shareType: shareMode,
              sharedBySuperAdmin: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          });

          await batch.commit();
        }
      } else {
        // Offline / Local mode
        recordsToShare.forEach((rec, idx) => {
          const { id: _oldId, ...restFields } = rec;
          createdLocalRecords.push({
            ...restFields,
            id: `rec-shared-${Date.now()}-${idx}`,
            orgId: targetOrgId,
            orgName: targetName,
            sharedFromOrgId: rec.orgId || sourceOrgId || '',
            sharedFromEmail: sourceLabel,
            sharedBySuperAdmin: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        });
      }

      if (onShareComplete) {
        await onShareComplete({
          count: recordsToShare.length,
          mode: shareMode,
          sourceOrgId,
          targetOrgId,
          sourceLabel,
          targetLabel,
          movedIds: shareMode === 'move' ? recordsToShare.map((r) => r.id) : [],
          createdRecords: createdLocalRecords,
        });
      }
      onClose();
    } catch (err) {
      console.error('Error sharing records:', err);
      setError(err.message || 'Failed to share records. Please try again.');
    } finally {
      setSubmitting(false);
      setProgressMsg('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-100 text-sm">
                Share / Transfer Records Between Users
              </h3>
              <p className="text-[11px] text-slate-400">
                Copy or transfer ID card records from one registered user/company to another
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Source User */}
          <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>1. Source User / Organization (From)</span>
              </span>
              {sourceOrgId && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold">
                  {sourceRecords.length} records available
                </span>
              )}
            </div>

            {scope === 'preselected' && preselectedRecords.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-600/10 border border-indigo-500/30 rounded-xl p-3">
                <span className="text-indigo-200 font-medium">
                  Sharing <strong>{preselectedRecords.length}</strong> pre-selected record(s) from{' '}
                  <strong>{sourceAccount?.email || sourceAccount?.orgName || 'table selection'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className="text-[11px] text-indigo-300 hover:underline font-semibold"
                >
                  Switch to All User Records
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter source user by email or company..."
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
                  />
                </div>
                <select
                  value={sourceOrgId}
                  onChange={(e) => {
                    setSourceOrgId(e.target.value);
                    setCustomSelectedIds([]);
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-medium focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Select Source User --</option>
                  {filteredSourceOptions.map((acc) => (
                    <option key={acc.orgId} value={acc.orgId}>
                      {formatAccountLabel(acc)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Scope choice when not preselected */}
            {scope !== 'preselected' && sourceRecords.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      scope === 'all'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="font-semibold">All Records ({sourceRecords.length})</p>
                    <p className="text-[10px] opacity-80">Share every record added by this user</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setScope('custom');
                      if (customSelectedIds.length === 0) {
                        setCustomSelectedIds(sourceRecords.map((r) => r.id));
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      scope === 'custom'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="font-semibold">Pick Specific Records</p>
                    <p className="text-[10px] opacity-80">Choose individual records to share</p>
                  </button>
                </div>

                {scope === 'custom' && (
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Search member name or ID..."
                        value={recordFilter}
                        onChange={(e) => setRecordFilter(e.target.value)}
                        className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setCustomSelectedIds(sourceRecords.map((r) => r.id))}
                        className="text-[10px] text-indigo-400 hover:underline font-semibold"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomSelectedIds([])}
                        className="text-[10px] text-slate-400 hover:underline"
                      >
                        None
                      </button>
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-slate-800/80">
                      {sourceRecords
                        .filter((r) => {
                          const q = recordFilter.toLowerCase();
                          return (
                            !q ||
                            r.fullName?.toLowerCase().includes(q) ||
                            r.idNumber?.toLowerCase().includes(q)
                          );
                        })
                        .map((rec) => {
                          const checked = customSelectedIds.includes(rec.id);
                          return (
                            <label
                              key={rec.id}
                              className="flex items-center justify-between py-1.5 px-1 hover:bg-slate-800/40 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleCustomId(rec.id)}
                                  className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0"
                                />
                                <span className="truncate text-slate-200 font-medium">
                                  {rec.fullName}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-indigo-300 shrink-0 ml-2">
                                {rec.idNumber}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Destination User */}
          <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 space-y-3">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
              <span>2. Destination User / Organization (Share To)</span>
            </span>

            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search target user by email (e.g. rayhanuddinfaysal410@gmail.com)..."
                  value={targetFilter}
                  onChange={(e) => setTargetFilter(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 text-xs"
                />
              </div>
              <select
                value={targetOrgId}
                onChange={(e) => setTargetOrgId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-medium focus:outline-none focus:border-emerald-500"
              >
                <option value="">-- Select Target User / Company --</option>
                {filteredTargetOptions.map((acc) => (
                  <option key={acc.orgId} value={acc.orgId}>
                    {formatAccountLabel(acc)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 3: Share Type (Live Collaborative vs Copy vs Move) */}
          <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <span className="font-semibold text-slate-200 block">3. Sharing Mode</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setShareMode('live')}
                className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                  shareMode === 'live'
                    ? 'bg-indigo-600/20 border-indigo-400 text-indigo-100 shadow-md shadow-indigo-600/10'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Link2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Live Shared Access</p>
                  <p className="text-[10px] opacity-80 leading-snug mt-0.5">
                    No copy! Stays on 1st user&apos;s account; both users view &amp; edit the exact same data.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShareMode('copy')}
                className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                  shareMode === 'copy'
                    ? 'bg-emerald-600/15 border-emerald-500 text-emerald-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Copy className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Duplicate Copy</p>
                  <p className="text-[10px] opacity-80 leading-snug mt-0.5">
                    Copies all {recordsToShare.length} record(s) separately to target user.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShareMode('move')}
                className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                  shareMode === 'move'
                    ? 'bg-amber-600/15 border-amber-500 text-amber-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <MoveRight className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Transfer / Move</p>
                  <p className="text-[10px] opacity-80 leading-snug mt-0.5">
                    Moves records to target user and removes from source.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Summary Box */}
          {targetOrgId && recordsToShare.length > 0 && (
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {shareMode === 'live' ? (
                  <>
                    Ready to grant <strong>Live Collaborative View &amp; Edit access</strong> to{' '}
                    <strong>{recordsToShare.length}</strong> record(s) owned by{' '}
                    <strong>{sourceAccount?.email || sourceAccount?.orgName || 'source'}</strong> for{' '}
                    <strong>{targetAccount?.email || targetAccount?.orgName}</strong> (no duplicates created).
                  </>
                ) : (
                  <>
                    Ready to {shareMode === 'move' ? 'transfer' : 'copy'}{' '}
                    <strong>{recordsToShare.length}</strong> record(s) from{' '}
                    <strong>{sourceAccount?.email || sourceAccount?.orgName || 'source'}</strong> to{' '}
                    <strong>{targetAccount?.email || targetAccount?.orgName}</strong>.
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">
            {progressMsg || `${recordsToShare.length} record(s) selected`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExecuteShare}
              disabled={submitting || !targetOrgId || recordsToShare.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-lg shadow-indigo-600/30 disabled:opacity-50"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Processing...'
                  : shareMode === 'live'
                  ? `Grant Live Share (${recordsToShare.length})`
                  : `${shareMode === 'move' ? 'Transfer' : 'Copy'} ${recordsToShare.length} Record(s)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
