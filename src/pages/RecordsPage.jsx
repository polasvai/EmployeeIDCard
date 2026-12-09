import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import RecordTable from '../components/records/RecordTable';
import RecordViewModal from '../components/records/RecordViewModal';
import BulkImportModal from '../components/records/BulkImportModal';
import ShareRecordsModal from '../components/records/ShareRecordsModal';
import PhotoCropModal from '../components/records/PhotoCropModal';
import PrintPreviewModal from '../components/print/PrintPreviewModal';
import { DEFAULT_TEMPLATE, DEFAULT_TEMPLATES } from '../constants/printSpecs';
import { db, isFirebaseConfigured } from '../config/firebase';
import {
  collection,
  getDocs,
  getDoc,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { syncRecordToPublicCard } from '../utils/publicCardSync';
import {
  Upload,
  Printer,
  UserPlus,
  Images,
  AlertCircle,
  CheckCircle,
  X,
  Building2,
  RefreshCw,
  Share2,
  Link2,
} from 'lucide-react';
import { compressImageFile } from '../utils/imageProcessor';
import { deletePortraitPhoto } from '../services/storageService';

const LOCAL_STORAGE_KEY_RECORDS = 'id_studio_records';

const SAMPLE_RECORDS = [];

export default function RecordsPage() {
  const {
    currentUser,
    organization,
    allOrganizations,
    allUsers,
    refreshAdminDirectory,
    isSuperAdmin,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlOrgId = searchParams.get('orgId');

  const [selectedCompanyId, setSelectedCompanyId] = useState(
    urlOrgId || (isSuperAdmin ? 'all' : currentUser?.uid || 'all')
  );
  const [records, setRecords] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [activeTemplate, setActiveTemplate] = useState(DEFAULT_TEMPLATE);
  const [orgTemplatesMap, setOrgTemplatesMap] = useState({});
  const [discoveredOrgs, setDiscoveredOrgs] = useState([]);
  const [liveSharedGrants, setLiveSharedGrants] = useState([]);
  const [sharedAccessError, setSharedAccessError] = useState(null);
  const [shareFilter, setShareFilter] = useState('all'); // 'all' | 'own' | 'shared'

  // Modals
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isCropOpen, setIsCropOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [sharePreselectedRecords, setSharePreselectedRecords] = useState([]);
  const [activeCropRecord, setActiveCropRecord] = useState(null);
  const [viewRecord, setViewRecord] = useState(null);
  const [printTargetIds, setPrintTargetIds] = useState([]);
  const [toast, setToast] = useState(null);

  // Single Add Form state
  const [newRecordForm, setNewRecordForm] = useState({
    fullName: '',
    idNumber: '',
    department: '',
    designation: '',
    bloodGroup: '',
    photoUrl: '',
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (urlOrgId) {
      setSelectedCompanyId(urlOrgId);
    } else if (isSuperAdmin) {
      setSelectedCompanyId((prev) => prev || 'all');
    } else if (currentUser?.uid) {
      setSelectedCompanyId(currentUser.uid);
    }
  }, [urlOrgId, isSuperAdmin, currentUser?.uid]);

  // Load records and templates (All Companies for Super Admin, Own Company for Users)
  const fetchRecords = async () => {
    setLoading(true);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      if (isSuperAdmin) {
        try {
          const orgsSnap = await getDocs(collection(db, 'organizations'));
          const allRecs = [];
          const tplMapByOrg = {};
          const orgList = [];
          const allGrants = [];
          const uidEmailMap = {};

          (allUsers || []).forEach((u) => {
            if (u.uid && u.email) uidEmailMap[u.uid] = u.email;
            if (u.orgId && u.email) uidEmailMap[u.orgId] = u.email;
          });

          const orgResults = await Promise.all(
            orgsSnap.docs.map(async (orgDoc) => {
              const orgData = orgDoc.data() || {};
              const [recsSnap, tplsSnap, grantsSnap, companySnap] = await Promise.all([
                getDocs(collection(db, 'organizations', orgDoc.id, 'records')),
                getDocs(collection(db, 'organizations', orgDoc.id, 'templates')).catch(() => null),
                getDocs(collection(db, 'organizations', orgDoc.id, 'sharedAccess')).catch(() => null),
                getDoc(doc(db, 'organizations', orgDoc.id, 'settings', 'companyInfo')).catch(() => null),
              ]);
              const companyData = companySnap?.exists() ? companySnap.data() || {} : {};
              const mergedOrgData = { ...companyData, ...orgData };
              const orgName = mergedOrgData.name || mergedOrgData.ownerEmail || orgDoc.id;
              const orgEmail = mergedOrgData.ownerEmail || mergedOrgData.email || '';
              if (orgEmail) {
                uidEmailMap[orgDoc.id] = orgEmail;
                if (mergedOrgData.ownerUid) uidEmailMap[mergedOrgData.ownerUid] = orgEmail;
              }
              orgList.push({ id: orgDoc.id, ...mergedOrgData, name: orgName });

              if (tplsSnap && !tplsSnap.empty) {
                tplMapByOrg[orgDoc.id] = tplsSnap.docs.map((td) => ({ id: td.id, ...td.data() }));
              }
              if (grantsSnap && !grantsSnap.empty) {
                grantsSnap.docs.forEach((gd) => {
                  const gdData = gd.data() || {};
                  allGrants.push({
                    sourceOrgId: gdData.sourceOrgId || gd.id,
                    targetOrgId: orgDoc.id,
                    targetUid: gdData.targetUid || orgDoc.id,
                    targetEmail: gdData.targetEmail || orgEmail || orgDoc.id,
                    scope: gdData.scope || 'all',
                    recordIds: Array.isArray(gdData.recordIds) ? gdData.recordIds : [],
                  });
                });
              }

              return { orgDoc, orgData, orgName, orgEmail, recsSnap };
            })
          );

          orgResults.forEach(({ orgDoc, orgData, orgName, orgEmail, recsSnap }) => {
            const orgWideSharedUids = Array.isArray(orgData.sharedWithUids) ? orgData.sharedWithUids : [];
            const orgGrants = allGrants.filter((g) => g.sourceOrgId === orgDoc.id);

            recsSnap.docs.forEach((d) => {
              const data = d.data() || {};
              const recSharedUids = Array.isArray(data.sharedWithUids) ? data.sharedWithUids : [];

              // Resolve all recipients this record is live-shared with
              const liveRecipientSet = new Set();
              orgGrants.forEach((g) => {
                if (g.scope === 'all' || g.recordIds.includes(d.id)) {
                  liveRecipientSet.add(g.targetEmail || uidEmailMap[g.targetUid] || g.targetOrgId);
                }
              });
              orgWideSharedUids.forEach((u) => {
                liveRecipientSet.add(uidEmailMap[u] || u);
              });
              recSharedUids.forEach((u) => {
                liveRecipientSet.add(uidEmailMap[u] || u);
              });

              const liveRecipients = Array.from(liveRecipientSet).filter(Boolean);
              let sharedSummary = '—';
              let sharedType = 'None';

              if (liveRecipients.length > 0) {
                sharedSummary = liveRecipients.join(', ');
                sharedType = 'Live Share';
              } else if (data.sharedFromEmail || data.sharedFromOrgId || data.sharedBySuperAdmin) {
                sharedSummary = `From: ${data.sharedFromEmail || data.sharedFromOrgId}`;
                sharedType = data.shareType === 'move' ? 'Transferred' : 'Copied';
              }

              allRecs.push({
                id: d.id,
                orgId: orgDoc.id,
                orgName,
                createdByEmail: data.createdBy || orgEmail || orgName,
                sharedSummary,
                sharedType,
                ...data,
              });
            });
          });

          setDiscoveredOrgs(orgList);
          setOrgTemplatesMap(tplMapByOrg);
          setRecords(allRecs);
          localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify(allRecs));

          // Set active templates context
          const ownTpls = tplMapByOrg[currentUser.uid] || DEFAULT_TEMPLATES;
          setTemplates(ownTpls);
          setActiveTemplate(ownTpls[0] || DEFAULT_TEMPLATE);

          if (refreshAdminDirectory && (!allOrganizations || allOrganizations.length === 0)) {
            refreshAdminDirectory();
          }
          setLoading(false);
          return;
        } catch (e) {
          console.warn('Super Admin Firestore fetch all records failed:', e);
        }
      } else {
        // Regular organization user
        let loadedTemplates = DEFAULT_TEMPLATES;
        try {
          const tSnap = await getDocs(collection(db, 'organizations', currentUser.uid, 'templates'));
          if (!tSnap.empty) {
            loadedTemplates = tSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            localStorage.setItem('id_studio_templates', JSON.stringify(loadedTemplates));
          }
        } catch (e) {}

        if (loadedTemplates === DEFAULT_TEMPLATES) {
          const savedTemplates = localStorage.getItem('id_studio_templates');
          if (savedTemplates) {
            try {
              const parsed = JSON.parse(savedTemplates);
              if (Array.isArray(parsed) && parsed.length > 0) {
                loadedTemplates = parsed;
              }
            } catch (e) {}
          }
        }
        setTemplates(loadedTemplates);

        const defaultTplId =
          organization?.defaultTemplateId ||
          localStorage.getItem('id_studio_default_template_id') ||
          '';
        const defaultTpl =
          (defaultTplId && loadedTemplates.find((t) => t.id === defaultTplId)) ||
          loadedTemplates.find((t) => t.isDefault);

        if (defaultTpl) {
          setActiveTemplate(defaultTpl);
        } else {
          setActiveTemplate(loadedTemplates[0] || DEFAULT_TEMPLATE);
        }

        try {
          const [ownSnap, grantsSnap] = await Promise.all([
            getDocs(collection(db, 'organizations', currentUser.uid, 'records')),
            getDocs(collection(db, 'organizations', currentUser.uid, 'sharedAccess')).catch((err) => {
              console.warn('sharedAccess read failed:', err);
              return null;
            }),
          ]);

          setSharedAccessError(null);

          const ownList = ownSnap.docs.map((d) => ({
            ...d.data(),
            id: d.id,
            orgId: currentUser.uid,
            orgName: organization?.name || 'My Organization',
            isLiveShared: false,
          }));

          const grants = grantsSnap
            ? grantsSnap.docs.map((g) => ({ id: g.id, ...g.data() })).filter((g) => g.sourceOrgId)
            : [];
          setLiveSharedGrants(grants);

          const sharedRecordsAll = [];
          const shareErrors = [];
          const extraTplMap = { [currentUser.uid]: loadedTemplates };
          const extraOrgs = [
            {
              id: currentUser.uid,
              name: organization?.name || 'My Organization',
              defaultTemplateId: organization?.defaultTemplateId || '',
            },
          ];

          if (grants.length > 0) {
            await Promise.all(
              grants.map(async (grant) => {
                const sOrgId = grant.sourceOrgId;
                try {
                  const recQuery =
                    grant.scope === 'all'
                      ? collection(db, 'organizations', sOrgId, 'records')
                      : query(
                          collection(db, 'organizations', sOrgId, 'records'),
                          where('sharedWithUids', 'array-contains', currentUser.uid)
                        );

                  let sRecSnap = null;
                  try {
                    sRecSnap = await getDocs(recQuery);
                  } catch (primaryErr) {
                    if (grant.scope === 'all') {
                      // Fallback to record-level sharedWithUids query
                      sRecSnap = await getDocs(
                        query(
                          collection(db, 'organizations', sOrgId, 'records'),
                          where('sharedWithUids', 'array-contains', currentUser.uid)
                        )
                      );
                    } else {
                      throw primaryErr;
                    }
                  }

                  const [sTplSnap, sOrgSnap] = await Promise.all([
                    getDocs(collection(db, 'organizations', sOrgId, 'templates')).catch(() => null),
                    getDoc(doc(db, 'organizations', sOrgId)).catch(() => null),
                  ]);

                  const sOrgData = sOrgSnap && sOrgSnap.exists() ? sOrgSnap.data() : {};
                  const sOrgName = grant.sourceOrgName || sOrgData.name || grant.sourceEmail || sOrgId;

                  if (sTplSnap && !sTplSnap.empty) {
                    extraTplMap[sOrgId] = sTplSnap.docs.map((td) => ({ id: td.id, ...td.data() }));
                  }
                  extraOrgs.push({
                    id: sOrgId,
                    name: sOrgName,
                    defaultTemplateId: sOrgData.defaultTemplateId || '',
                  });

                  sRecSnap.docs.forEach((d) => {
                    sharedRecordsAll.push({
                      ...d.data(),
                      id: d.id,
                      orgId: sOrgId,
                      orgName: sOrgName,
                      isLiveShared: true,
                      sharedOwnerEmail: grant.sourceEmail || sOrgData.ownerEmail || sOrgName,
                    });
                  });
                } catch (gErr) {
                  console.warn(`Live shared read failed for ${sOrgId}:`, gErr);
                  shareErrors.push(
                    `${grant.sourceEmail || sOrgId}: ${gErr?.code || gErr?.message || 'Permission denied'}`
                  );
                }
              })
            );
          }

          if (shareErrors.length > 0) {
            setSharedAccessError(shareErrors.join(' | '));
          }

          setOrgTemplatesMap(extraTplMap);
          setDiscoveredOrgs(extraOrgs);

          const combinedList = [...ownList, ...sharedRecordsAll];
          setRecords(combinedList);
          localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify(combinedList));
          setLoading(false);
          return;
        } catch (e) {
          console.warn('Firestore fetch failed, checking local state:', e);
        }
      }
    }

    // Local storage fallback (when offline or before Firebase connects)
    const savedTemplates = localStorage.getItem('id_studio_templates');
    if (savedTemplates) {
      try {
        const parsed = JSON.parse(savedTemplates);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTemplates(parsed);
          setActiveTemplate(parsed[0]);
        }
      } catch (e) {}
    }

    const saved = localStorage.getItem(LOCAL_STORAGE_KEY_RECORDS);
    if (saved !== null) {
      try {
        setRecords(JSON.parse(saved));
      } catch (e) {
        setRecords([]);
      }
    } else {
      setRecords([]);
      localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify([]));
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRecords();
  }, [currentUser, isSuperAdmin]);

  const handleCompanyFilterChange = (orgId) => {
    setSelectedCompanyId(orgId);
    setSelectedIds([]);
    if (orgId && orgId !== 'all') {
      setSearchParams({ orgId });
    } else {
      setSearchParams({});
    }
  };

  const saveRecordsState = (newRecords) => {
    setRecords(newRecords);
    localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify(newRecords));
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (select, ids) => {
    if (select) {
      setSelectedIds(Array.from(new Set([...selectedIds, ...ids])));
    } else {
      setSelectedIds(selectedIds.filter((id) => !ids.includes(id)));
    }
  };

  const handleDeleteRecords = async (idsToDelete) => {
    if (!window.confirm(`Are you sure you want to delete ${idsToDelete.length} record(s)?`)) return;

    // 1. Delete associated portrait photos from Cloudflare R2 / Storage
    const recordsToDelete = records.filter((r) => idsToDelete.includes(r.id));
    recordsToDelete.forEach((rec) => {
      if (rec.photoUrl) {
        deletePortraitPhoto(rec.photoUrl).catch((err) => {
          console.warn('Could not delete photo from R2:', err);
        });
      }
    });

    // 2. Delete database documents from Firestore (and public_cards)
    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const batch = writeBatch(db);
        idsToDelete.forEach((id) => {
          const rec = records.find((r) => r.id === id);
          const targetOrg = rec?.orgId || currentUser.uid;
          const docRef = doc(db, 'organizations', targetOrg, 'records', id);
          batch.delete(docRef);
          const publicDocRef = doc(db, 'public_cards', id);
          batch.delete(publicDocRef);
        });
        await batch.commit();
      } catch (err) {
        console.error('Delete error from Firestore:', err);
        showToast(`Failed to delete from database: ${err?.message || 'Permission error'}`, 'error');
        return;
      }
    }

    // 3. Update local state
    const updated = records.filter((r) => !idsToDelete.includes(r.id));
    saveRecordsState(updated);
    setSelectedIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
    showToast(`Deleted ${idsToDelete.length} record(s) and cleaned up R2 storage.`);
  };

  const handleOpenCrop = (record) => {
    setActiveCropRecord(record);
    setIsCropOpen(true);
  };

  const handlePhotoSaved = async (photoUrl) => {
    if (!activeCropRecord) return;

    const updated = records.map((r) =>
      r.id === activeCropRecord.id ? { ...r, photoUrl } : r
    );
    saveRecordsState(updated);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const targetOrg = activeCropRecord.orgId || currentUser.uid;
        const docRef = doc(db, 'organizations', targetOrg, 'records', activeCropRecord.id);
        await setDoc(docRef, { photoUrl, updatedAt: serverTimestamp() }, { merge: true });
        const orgObj =
          companyOptions.find((o) => o.id === targetOrg) || organization || {};
        await syncRecordToPublicCard({ ...activeCropRecord, photoUrl, orgId: targetOrg }, orgObj);
      } catch (e) {
        console.error('Error updating record photo in firestore:', e);
        showToast(`Photo database sync failed: ${e?.message || 'Permission error'}`, 'error');
        return;
      }
    }

    showToast('Portrait photo updated successfully.');
  };

  const handleImportComplete = (importedList) => {
    const updated = [...importedList, ...records];
    saveRecordsState(updated);
    showToast(`Successfully imported ${importedList.length} records!`);
  };

  const handleOpenPrint = (ids) => {
    setPrintTargetIds(ids);
    setIsPrintOpen(true);
  };

  const handleSendToPrint = async (idsToSend) => {
    const updated = records.map((r) =>
      idsToSend.includes(r.id) ? { ...r, printStatus: 'sent_to_print' } : r
    );
    saveRecordsState(updated);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const batch = writeBatch(db);
        idsToSend.forEach((id) => {
          const rec = records.find((r) => r.id === id);
          const targetOrg = rec?.orgId || currentUser.uid;
          const docRef = doc(db, 'organizations', targetOrg, 'records', id);
          batch.update(docRef, { printStatus: 'sent_to_print' });
        });
        await batch.commit();
      } catch (e) {
        console.warn('Error updating status in firestore:', e);
      }
    }

    showToast(`Sent ${idsToSend.length} card(s) to the Print Queue.`);
  };

  const handleMarkPrinted = async (printedIds, targetStatus = 'printed') => {
    const updated = records.map((r) =>
      printedIds.includes(r.id) ? { ...r, printStatus: targetStatus } : r
    );
    saveRecordsState(updated);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const batch = writeBatch(db);
        printedIds.forEach((id) => {
          const rec = records.find((r) => r.id === id);
          const targetOrg = rec?.orgId || currentUser.uid;
          const docRef = doc(db, 'organizations', targetOrg, 'records', id);
          batch.update(docRef, { printStatus: targetStatus });
        });
        await batch.commit();
      } catch (e) {
        console.warn('Error marking printed in firestore:', e);
      }
    }
  };

  const handleUpdateIdNumber = async (record, newIdNumber) => {
    const trimmed = String(newIdNumber || '').trim();
    if (!trimmed) {
      showToast('ID / Badge Number cannot be empty.', 'error');
      return;
    }

    const updated = records.map((r) =>
      r.id === record.id && (r.orgId || currentUser?.uid) === (record.orgId || currentUser?.uid)
        ? { ...r, idNumber: trimmed, updatedAt: new Date().toISOString() }
        : r
    );
    saveRecordsState(updated);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const targetOrg = record.orgId || currentUser.uid;
        await setDoc(
          doc(db, 'organizations', targetOrg, 'records', record.id),
          { idNumber: trimmed, updatedAt: serverTimestamp() },
          { merge: true }
        );
        await setDoc(
          doc(db, 'public_cards', record.id),
          { idNumber: trimmed, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      } catch (err) {
        console.warn('Firestore ID number update error:', err);
        showToast(`Database update failed: ${err?.message || 'Permission error'}`, 'error');
        return;
      }
    }

    showToast(`Updated ID / Badge Number to "${trimmed}".`);
  };

  const handleAddSingleRecord = async (e) => {
    e.preventDefault();
    if (!newRecordForm.fullName || !newRecordForm.idNumber) {
      showToast('Name and ID Number are required.', 'error');
      return;
    }

    const newRecord = {
      id: `rec-${Date.now()}`,
      templateId: 'default',
      fullName: newRecordForm.fullName,
      idNumber: newRecordForm.idNumber,
      photoUrl: newRecordForm.photoUrl || null,
      customFields: {
        department: newRecordForm.department,
        designation: newRecordForm.designation,
        bloodGroup: newRecordForm.bloodGroup,
      },
      printStatus: 'pending',
      createdAt: new Date().toISOString(),
    };

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const docRef = doc(db, 'organizations', currentUser.uid, 'records', newRecord.id);
        await setDoc(docRef, {
          ...newRecord,
          createdAt: serverTimestamp(),
        });
        await syncRecordToPublicCard(
          { ...newRecord, orgId: currentUser.uid },
          organization || {}
        );
      } catch (e) {
        console.error('Failed to write single record to firestore:', e);
      }
    }

    const updated = [newRecord, ...records];
    saveRecordsState(updated);
    setIsAddOpen(false);
    setNewRecordForm({
      fullName: '',
      idNumber: '',
      department: '',
      designation: '',
      bloodGroup: '',
      photoUrl: '',
    });
    showToast(`Added ${newRecord.fullName} to roster.`);
  };

  // Bulk Photo Match Multi-File handler
  const handleBulkPhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    let matchedCount = 0;
    const updated = [...records];

    for (const file of files) {
      // Filename minus extension e.g. "EMP-892041.jpg" -> "EMP-892041"
      const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
      const targetRecordIndex = updated.findIndex(
        (r) => r.idNumber.toLowerCase() === nameWithoutExt.toLowerCase()
      );

      if (targetRecordIndex !== -1) {
        try {
          const { dataUrl } = await compressImageFile(file, 300, 360, 0.85);
          updated[targetRecordIndex] = {
            ...updated[targetRecordIndex],
            photoUrl: dataUrl,
          };
          matchedCount++;
        } catch (err) {
          console.warn('Failed compressing matched photo:', file.name, err);
        }
      }
    }

    if (matchedCount > 0) {
      saveRecordsState(updated);
      showToast(`Matched and compressed ${matchedCount} photos by ID number!`);
    } else {
      showToast('No photos matched existing ID numbers in the roster.', 'error');
    }
  };

  // Merged list of organizations for Super Admin company selection
  const companyOptions = React.useMemo(() => {
    const map = new Map();
    (allOrganizations || []).forEach((o) => {
      if (o?.id && o.id !== 'superadmin-hq') map.set(o.id, o);
    });
    (discoveredOrgs || []).forEach((o) => {
      if (o?.id) {
        const existing = map.get(o.id) || {};
        map.set(o.id, { ...existing, ...o });
      }
    });
    records.forEach((r) => {
      if (r.orgId && !map.has(r.orgId)) {
        map.set(r.orgId, { id: r.orgId, name: r.orgName || r.orgId });
      }
    });
    return Array.from(map.values());
  }, [allOrganizations, discoveredOrgs, records]);

  const visibleRecords =
    isSuperAdmin && selectedCompanyId && selectedCompanyId !== 'all'
      ? records.filter((r) => r.orgId === selectedCompanyId)
      : !isSuperAdmin && shareFilter === 'own'
      ? records.filter((r) => !r.isLiveShared)
      : !isSuperAdmin && shareFilter === 'shared'
      ? records.filter((r) => r.isLiveShared)
      : records;

  const targetActiveOrgId =
    isSuperAdmin && selectedCompanyId && selectedCompanyId !== 'all'
      ? selectedCompanyId
      : currentUser?.uid;

  const selectedCompanyObj = companyOptions.find((o) => o.id === selectedCompanyId);

  const recordsToPrint = records.filter((r) => printTargetIds.includes(r.id));

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* Toast Alert */}
      {toast && (
        <div className="fixed top-20 right-4 sm:right-8 left-4 sm:left-auto z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl text-xs text-slate-100 animate-in fade-in">
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-100">Member Roster & ID Records</h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1">
            {isSuperAdmin
              ? `Viewing ${
                  selectedCompanyId === 'all'
                    ? `all ${records.length} records across ${companyOptions.length} companies`
                    : `${visibleRecords.length} records for ${selectedCompanyObj?.name || selectedCompanyId}`
                }`
              : 'Manage students, employees, portrait photos, and trigger CR80 / A4 print batches'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
          {/* New Member Data Entry Button */}
          <button
            onClick={() =>
              navigate(
                isSuperAdmin && selectedCompanyId !== 'all'
                  ? `/entry?orgId=${selectedCompanyId}`
                  : '/entry'
              )
            }
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-md shadow-indigo-600/30 transition-all whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>+ Add Member</span>
          </button>

          {/* Multi-Photo ZIP / Batch file match */}
          <label className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium cursor-pointer transition-colors whitespace-nowrap">
            <Images className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Match Photos</span>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleBulkPhotoUpload}
              className="hidden"
            />
          </label>

          {/* Bulk Import Button */}
          <button
            onClick={() => setIsImportOpen(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Import Excel/CSV</span>
          </button>

          {/* Print All Button */}
          <button
            onClick={() => handleOpenPrint(visibleRecords.map((r) => r.id))}
            disabled={visibleRecords.length === 0}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium transition-all disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Print All ({visibleRecords.length})</span>
          </button>
        </div>
      </div>

      {/* Shared Access Firestore Rules Diagnostic Alert */}
      {!isSuperAdmin && sharedAccessError && (
        <div className="bg-amber-950/50 border border-amber-500/40 rounded-2xl p-3.5 sm:p-4 text-xs text-amber-200 flex items-start gap-3 shadow-lg">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-100">
              Live Shared Records Blocked by Firestore Security Rules
            </p>
            <p className="text-amber-200/90 leading-relaxed">
              A Live Share grant exists ({sharedAccessError}), but Firestore denied cross-organization read access.
              Please ask the Super Admin to publish the updated <code className="px-1 py-0.5 rounded bg-slate-900 font-mono text-[11px]">firestore.rules</code> in Firebase Console (&quot;Firestore Database &rarr; Rules &rarr; Publish&quot;), or use <strong>Copy Records</strong> share mode.
            </p>
          </div>
        </div>
      )}

      {/* Regular User Live Shared Filter Bar (shown when user has shared access grants) */}
      {!isSuperAdmin && liveSharedGrants.length > 0 && (
        <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-lg">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-indigo-300 font-semibold">
              <Link2 className="w-4 h-4 text-indigo-400" />
              <span>Shared Access Active:</span>
            </span>
            <span className="text-slate-300">
              You can view &amp; edit{' '}
              <strong>{records.filter((r) => r.isLiveShared).length}</strong> live shared record(s)
              {liveSharedGrants[0]?.sourceEmail ? ` from ${liveSharedGrants[0].sourceEmail}` : ''}. Changes update both accounts.
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={() => setShareFilter('all')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                shareFilter === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              All ({records.length})
            </button>
            <button
              type="button"
              onClick={() => setShareFilter('own')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                shareFilter === 'own' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              My Records ({records.filter((r) => !r.isLiveShared).length})
            </button>
            <button
              type="button"
              onClick={() => setShareFilter('shared')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                shareFilter === 'shared' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Shared With Me ({records.filter((r) => r.isLiveShared).length})
            </button>
          </div>
        </div>
      )}

      {/* Super Admin Company Selection & All Records Loader Bar */}
      {isSuperAdmin && (
        <div className="bg-slate-900/90 border border-purple-500/30 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-lg">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="flex items-center gap-2 text-purple-300 font-semibold shrink-0">
              <Building2 className="w-4 h-4 text-purple-400" />
              <span>Select Company:</span>
            </div>

            <select
              value={selectedCompanyId}
              onChange={(e) => handleCompanyFilterChange(e.target.value)}
              className="flex-1 sm:flex-initial sm:min-w-[260px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-semibold focus:outline-none focus:border-purple-500 cursor-pointer"
            >
              <option value="all">
                All Companies — Load All Records ({records.length})
              </option>
              {companyOptions.map((org) => {
                const orgCount = records.filter((r) => r.orgId === org.id).length;
                return (
                  <option key={org.id} value={org.id}>
                    {org.name || org.ownerEmail || org.id} ({orgCount} records)
                  </option>
                );
              })}
            </select>

            {selectedCompanyId !== 'all' && (
              <button
                type="button"
                onClick={() => handleCompanyFilterChange('all')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[11px] font-medium transition-colors"
              >
                Show All Companies
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSharePreselectedRecords([]);
                setIsShareOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 border border-indigo-500/40 font-semibold transition-colors"
              title="Share records from one user to another user"
            >
              <Share2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Share Records</span>
            </button>

            <button
              type="button"
              onClick={fetchRecords}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 border border-purple-500/30 font-semibold transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Loading...' : 'Reload All Records'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Table */}
      <RecordTable
        records={visibleRecords}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
        onDeleteRecords={handleDeleteRecords}
        onOpenCropModal={handleOpenCrop}
        onOpenAddModal={() =>
          navigate(
            isSuperAdmin && selectedCompanyId !== 'all'
              ? `/entry?orgId=${selectedCompanyId}`
              : '/entry'
          )
        }
        onEditRecord={(record) =>
          navigate(`/entry?id=${record.id}${record.orgId ? `&orgId=${record.orgId}` : ''}`)
        }
        onViewRecord={(record) => setViewRecord(record)}
        onOpenPrintModal={handleOpenPrint}
        onSendToPrint={handleSendToPrint}
        onUpdateIdNumber={handleUpdateIdNumber}
        onShareSelected={
          isSuperAdmin
            ? (ids) => {
                const picked = visibleRecords.filter((r) => ids.includes(r.id));
                setSharePreselectedRecords(picked);
                setIsShareOpen(true);
              }
            : undefined
        }
        showOrganization={isSuperAdmin}
      />

      {/* Full Record View Modal */}
      <RecordViewModal
        isOpen={!!viewRecord}
        onClose={() => setViewRecord(null)}
        record={viewRecord}
        onEdit={(record) =>
          navigate(`/entry?id=${record.id}${record.orgId ? `&orgId=${record.orgId}` : ''}`)
        }
        onPrint={handleOpenPrint}
      />

      {/* CSV / Excel Bulk Import Modal */}
      <BulkImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        orgId={targetActiveOrgId}
        templateId={
          selectedCompanyObj?.defaultTemplateId ||
          organization?.defaultTemplateId ||
          'tpl-corporate'
        }
        onImportComplete={(importedList) => {
          const orgName =
            selectedCompanyObj?.name || organization?.name || 'Organization';
          const tagged = importedList.map((r) => ({
            ...r,
            orgId: r.orgId || targetActiveOrgId,
            orgName: r.orgName || orgName,
          }));
          handleImportComplete(tagged);
        }}
      />

      {/* Photo Crop & Upload Modal */}
      {isCropOpen && activeCropRecord && (
        <PhotoCropModal
          isOpen={isCropOpen}
          onClose={() => setIsCropOpen(false)}
          imageSrc={activeCropRecord.photoUrl || ''}
          record={activeCropRecord}
          orgId={activeCropRecord.orgId || targetActiveOrgId}
          onPhotoSaved={handlePhotoSaved}
        />
      )}

      {/* Print & PDF Imposition Modal */}
      {isPrintOpen && (() => {
        const orgDefaultsMap = {};
        companyOptions.forEach((org) => {
          const tpls = orgTemplatesMap[org.id] || [];
          const matchedDefault =
            (org.defaultTemplateId &&
              (tpls.find((t) => t.id === org.defaultTemplateId) ||
                DEFAULT_TEMPLATES.find((t) => t.id === org.defaultTemplateId))) ||
            tpls.find((t) => t.isDefault) ||
            tpls[0];
          if (matchedDefault) {
            orgDefaultsMap[org.id] = matchedDefault;
          }
        });

        const printOrgIds = Array.from(
          new Set(recordsToPrint.map((c) => c.orgId).filter(Boolean))
        );
        const primaryOrgId =
          printOrgIds.length === 1
            ? printOrgIds[0]
            : selectedCompanyId !== 'all'
            ? selectedCompanyId
            : printOrgIds[0];

        const primaryOrg = companyOptions.find((o) => o.id === primaryOrgId);
        const primaryOrgTpls =
          (primaryOrgId && orgTemplatesMap[primaryOrgId]) || templates;

        const combinedMap = new Map();
        primaryOrgTpls.forEach((t) => combinedMap.set(t.id, t));
        DEFAULT_TEMPLATES.forEach((t) => {
          if (!combinedMap.has(t.id)) combinedMap.set(t.id, t);
        });
        const modalTemplates = Array.from(combinedMap.values());

        const primaryDefaultTpl =
          (primaryOrgId && orgDefaultsMap[primaryOrgId]) ||
          activeTemplate ||
          modalTemplates[0];

        return (
          <PrintPreviewModal
            isOpen={isPrintOpen}
            onClose={() => setIsPrintOpen(false)}
            records={recordsToPrint}
            template={primaryDefaultTpl}
            templates={modalTemplates}
            defaultTemplateId={
              primaryOrg?.defaultTemplateId ||
              primaryDefaultTpl?.id ||
              organization?.defaultTemplateId ||
              localStorage.getItem('id_studio_default_template_id') ||
              activeTemplate?.id
            }
            orgDefaultsMap={orgDefaultsMap}
            onMarkPrinted={handleMarkPrinted}
            onSendToPrint={handleSendToPrint}
          />
        );
      })()}

      {/* Super Admin Share / Transfer Records Modal */}
      {isSuperAdmin && (
        <ShareRecordsModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          allUsers={allUsers}
          allOrganizations={companyOptions}
          allRecords={records}
          initialSourceOrgId={selectedCompanyId !== 'all' ? selectedCompanyId : ''}
          preselectedRecords={sharePreselectedRecords}
          onShareComplete={async ({ count, mode, sourceLabel, targetLabel }) => {
            setSelectedIds([]);
            await fetchRecords();
            if (refreshAdminDirectory) refreshAdminDirectory();
            showToast(
              `${mode === 'move' ? 'Transferred' : 'Shared'} ${count} record(s) from ${sourceLabel} to ${targetLabel}!`
            );
          }}
        />
      )}

      {/* Add Single Record Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col text-xs">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100">
                <UserPlus className="w-4 h-4 text-indigo-400" />
                <span>Add Member Record</span>
              </div>
              <button
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSingleRecord} className="p-5 space-y-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Johnathan Doe"
                  value={newRecordForm.fullName}
                  onChange={(e) =>
                    setNewRecordForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  ID / Badge Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. EMP-1092"
                  value={newRecordForm.idNumber}
                  onChange={(e) =>
                    setNewRecordForm((prev) => ({ ...prev, idNumber: e.target.value }))
                  }
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Department</label>
                  <input
                    type="text"
                    placeholder="e.g. Engineering"
                    value={newRecordForm.department}
                    onChange={(e) =>
                      setNewRecordForm((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Blood Group</label>
                  <input
                    type="text"
                    placeholder="e.g. O+"
                    value={newRecordForm.bloodGroup}
                    onChange={(e) =>
                      setNewRecordForm((prev) => ({ ...prev, bloodGroup: e.target.value }))
                    }
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Photo URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={newRecordForm.photoUrl}
                  onChange={(e) =>
                    setNewRecordForm((prev) => ({ ...prev, photoUrl: e.target.value }))
                  }
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30"
                >
                  Add to Roster
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
