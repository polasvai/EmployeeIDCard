import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Navigate, Link, useSearchParams } from 'react-router-dom';
import PrintPreviewModal from '../components/print/PrintPreviewModal';
import ShareRecordsModal from '../components/records/ShareRecordsModal';
import { DEFAULT_TEMPLATES } from '../constants/printSpecs';
import {
  DATA_ENTRY_FIELD_GROUPS,
  DEFAULT_ENABLED_FIELDS,
  ALL_DATA_ENTRY_FIELD_KEYS,
  resolveEnabledFieldsForOrg,
} from '../constants/fieldControls';
import { db, isFirebaseConfigured } from '../config/firebase';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  arrayRemove,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ShieldCheck,
  Building2,
  Building,
  Printer,
  Users,
  User,
  Search,
  CheckCircle,
  Clock,
  Truck,
  RotateCw,
  Download,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Filter,
  Layers,
  ChevronDown,
  Sparkles,
  Eye,
  X,
  Globe,
  Mail,
  Phone,
  MapPin,
  BadgeCheck,
  PenTool,
  RefreshCw,
  Calendar,
  Palette,
  Star,
  Share2,
  Link2,
  Trash2,
  SlidersHorizontal,
  RotateCcw,
  Check,
} from 'lucide-react';

const LOCAL_STORAGE_KEY_RECORDS = 'id_studio_records';

function formatSafeDate(val, fallback = 'Active') {
  if (!val) return fallback;
  let d = null;
  if (typeof val === 'string' || typeof val === 'number') {
    d = new Date(val);
  } else if (typeof val?.toDate === 'function') {
    d = val.toDate();
  } else if (typeof val?.seconds === 'number') {
    d = new Date(val.seconds * 1000);
  }
  if (!d || Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function SuperAdminPage() {
  const {
    currentUser,
    isSuperAdmin,
    allOrganizations,
    allUsers,
    directoryLoading,
    refreshAdminDirectory,
    toggleDesignerForOrg,
    updateEnabledFieldsForOrg,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'queue'; // 'queue' | 'organizations' | 'users' | 'fields'
  const urlFieldOrgId = searchParams.get('orgId') || '';
  const setActiveTab = (tab, extraParams = {}) => setSearchParams({ tab, ...extraParams });

  const [records, setRecords] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [orgFilter, setOrgFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [orgSearchTerm, setOrgSearchTerm] = useState('');
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [toastMessage, setToastMessage] = useState(null);
  const [selectedOrgModal, setSelectedOrgModal] = useState(null);

  // Print & Share Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printTargetCards, setPrintTargetCards] = useState([]);
  const [orgTemplatesMap, setOrgTemplatesMap] = useState({});
  const [liveShareGrants, setLiveShareGrants] = useState([]);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareSourceOrgId, setShareSourceOrgId] = useState('');
  const [sharePreselectedRecords, setSharePreselectedRecords] = useState([]);
  const [fieldControlOrgId, setFieldControlOrgId] = useState(urlFieldOrgId);
  const [fieldOrgSearch, setFieldOrgSearch] = useState('');
  const [savingFields, setSavingFields] = useState(false);

  useEffect(() => {
    if (urlFieldOrgId) {
      setFieldControlOrgId(urlFieldOrgId);
    } else if (!fieldControlOrgId && allOrganizations?.length > 0) {
      const firstClient =
        allOrganizations.find((o) => o.id !== 'superadmin-hq') || allOrganizations[0];
      if (firstClient?.id) setFieldControlOrgId(firstClient.id);
    }
  }, [urlFieldOrgId, allOrganizations, fieldControlOrgId]);

  const openShareModal = ({ sourceOrgId = '', preselected = [] } = {}) => {
    setShareSourceOrgId(sourceOrgId);
    setSharePreselectedRecords(preselected);
    setIsShareModalOpen(true);
  };

  const [syncing, setSyncing] = useState(false);

  // Load records and templates from all organizations in Firestore
  const loadAllRecords = async () => {
    if (isFirebaseConfigured && db) {
      try {
        const orgsCol = collection(db, 'organizations');
        const orgsSnap = await getDocs(orgsCol);
        let allRecs = [];
        const tplMapByOrg = {};
        const grantsList = [];
        await Promise.all(
          orgsSnap.docs.map(async (orgDoc) => {
            const orgData = orgDoc.data();
            const [recsSnap, tplsSnap, grantsSnap] = await Promise.all([
              getDocs(collection(db, 'organizations', orgDoc.id, 'records')),
              getDocs(collection(db, 'organizations', orgDoc.id, 'templates')).catch(() => null),
              getDocs(collection(db, 'organizations', orgDoc.id, 'sharedAccess')).catch(() => null),
            ]);
            recsSnap.docs.forEach((d) => {
              allRecs.push({
                id: d.id,
                orgId: orgDoc.id,
                orgName: orgData.name || 'Organization',
                ...d.data(),
              });
            });
            if (tplsSnap && !tplsSnap.empty) {
              tplMapByOrg[orgDoc.id] = tplsSnap.docs.map((td) => ({ id: td.id, ...td.data() }));
            }
            if (grantsSnap && !grantsSnap.empty) {
              grantsSnap.docs.forEach((gd) => {
                grantsList.push({
                  id: gd.id,
                  targetOrgId: orgDoc.id,
                  targetEmail: gd.data()?.targetEmail || orgData.ownerEmail || orgDoc.id,
                  ...gd.data(),
                });
              });
            }
          })
        );
        setOrgTemplatesMap(tplMapByOrg);
        setLiveShareGrants(grantsList);
        setRecords(allRecs);
        localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify(allRecs));
        return;
      } catch (e) {
        console.warn('Firestore loadAllRecords error:', e);
      }
    }

    // Local storage fallback
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY_RECORDS);
    if (saved) {
      try {
        setRecords(JSON.parse(saved));
      } catch (e) {
        setRecords([]);
      }
    } else {
      setRecords([]);
    }
  };

  useEffect(() => {
    loadAllRecords();
    if (isSuperAdmin && refreshAdminDirectory) {
      refreshAdminDirectory();
    }
  }, [currentUser, isSuperAdmin]);

  const handleRefreshAll = async () => {
    setSyncing(true);
    try {
      await Promise.all([
        loadAllRecords(),
        refreshAdminDirectory ? refreshAdminDirectory() : Promise.resolve(),
      ]);
      showToast('Synced live users, organizations, and card records from Firestore.');
    } finally {
      setSyncing(false);
    }
  };

  const handleRevokeLiveShare = async (grant) => {
    if (
      !window.confirm(
        `Revoke live shared access from ${grant.sourceEmail || grant.sourceOrgId} for ${grant.targetEmail || grant.targetOrgId}?`
      )
    ) {
      return;
    }
    try {
      if (isFirebaseConfigured && db) {
        const targetUid = grant.targetUid || grant.targetOrgId;
        await deleteDoc(
          doc(db, 'organizations', grant.targetOrgId, 'sharedAccess', grant.sourceOrgId)
        );
        await setDoc(
          doc(db, 'organizations', grant.sourceOrgId),
          {
            sharedWithUids: arrayRemove(targetUid),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});

        if (grant.scope === 'selected' && Array.isArray(grant.recordIds) && grant.recordIds.length > 0) {
          const CHUNK = 400;
          for (let b = 0; b < Math.ceil(grant.recordIds.length / CHUNK); b++) {
            const batch = writeBatch(db);
            grant.recordIds.slice(b * CHUNK, (b + 1) * CHUNK).forEach((recId) => {
              batch.set(
                doc(db, 'organizations', grant.sourceOrgId, 'records', recId),
                { sharedWithUids: arrayRemove(targetUid) },
                { merge: true }
              );
            });
            await batch.commit();
          }
        }
      }
      await handleRefreshAll();
      showToast('Live shared access revoked.');
    } catch (err) {
      console.error('Revoke live share error:', err);
      showToast('Failed to revoke share access.');
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const saveRecords = (newRecords) => {
    setRecords(newRecords);
    localStorage.setItem(LOCAL_STORAGE_KEY_RECORDS, JSON.stringify(newRecords));
  };

  // Status Updater
  const handleUpdateStatus = async (recordIds, newStatus) => {
    const updated = records.map((r) =>
      recordIds.includes(r.id) ? { ...r, printStatus: newStatus } : r
    );
    saveRecords(updated);

    if (isFirebaseConfigured && db && currentUser?.uid) {
      try {
        const batch = writeBatch(db);
        recordIds.forEach((id) => {
          const rec = records.find((r) => r.id === id);
          const targetOrgId = rec?.orgId || currentUser.uid;
          const docRef = doc(db, 'organizations', targetOrgId, 'records', id);
          batch.update(docRef, { printStatus: newStatus });
        });
        await batch.commit();
      } catch (err) {
        console.warn('Firestore update warning:', err);
      }
    }

    const readableStatus =
      newStatus === 'sent_to_print'
        ? 'Sent to Print'
        : newStatus === 'printing'
        ? 'Printing in Process'
        : newStatus === 'printed'
        ? 'Printed'
        : newStatus === 'delivered'
        ? 'Delivered'
        : 'Pending';

    showToast(`Updated ${recordIds.length} card(s) to "${readableStatus}".`);
  };

  // Open Print Modal for super admin
  const handleOpenPrintModal = (cardsToPrint) => {
    setPrintTargetCards(cardsToPrint);
    setIsPrintModalOpen(true);
  };

  // Selection handlers
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (checked, ids) => {
    if (checked) {
      setSelectedIds(Array.from(new Set([...selectedIds, ...ids])));
    } else {
      setSelectedIds(selectedIds.filter((id) => !ids.includes(id)));
    }
  };

  // Filter records
  const filteredRecords = records.filter((r) => {
    const matchesSearch =
      r.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.nameBangla?.includes(searchTerm) ||
      r.idNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.customFields?.department?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.orgName?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ? true : r.printStatus === statusFilter;

    const matchesOrg =
      orgFilter === 'all' ? true : r.orgId === orgFilter;

    return matchesSearch && matchesStatus && matchesOrg;
  });

  const allFilteredSelected =
    filteredRecords.length > 0 &&
    filteredRecords.every((r) => selectedIds.includes(r.id));

  // Filter organizations
  const filteredOrgs = (allOrganizations || []).filter((org) => {
    const term = orgSearchTerm.toLowerCase();
    return (
      org.name?.toLowerCase().includes(term) ||
      org.nameBangla?.includes(orgSearchTerm) ||
      org.shortCode?.toLowerCase().includes(term) ||
      org.ownerEmail?.toLowerCase().includes(term) ||
      org.email?.toLowerCase().includes(term) ||
      org.phone?.toLowerCase().includes(term) ||
      org.address?.toLowerCase().includes(term) ||
      org.id?.toLowerCase().includes(term)
    );
  });

  // Filter users
  const filteredUsers = (allUsers || []).filter((user) => {
    const term = userSearchTerm.toLowerCase();
    return (
      user.email?.toLowerCase().includes(term) ||
      user.displayName?.toLowerCase().includes(term) ||
      user.orgName?.toLowerCase().includes(term) ||
      user.orgId?.toLowerCase().includes(term) ||
      user.uid?.toLowerCase().includes(term) ||
      user.role?.toLowerCase().includes(term)
    );
  });

  // Calculate queue statistics
  const countSentToPrint = records.filter((r) => r.printStatus === 'sent_to_print').length;
  const countPrinting = records.filter((r) => r.printStatus === 'printing').length;
  const countPrinted = records.filter((r) => r.printStatus === 'printed').length;
  const countDelivered = records.filter((r) => r.printStatus === 'delivered').length;
  const countPending = records.filter((r) => !r.printStatus || r.printStatus === 'pending').length;

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-4 sm:right-6 left-4 sm:left-auto z-50 bg-indigo-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border border-indigo-400 text-xs animate-in slide-in-from-top-2">
          <CheckCircle className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="font-medium truncate">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-400/30 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Master Authority
            </span>
            <span className="text-[11px] sm:text-xs text-slate-400">• High-Volume Production Center</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight mt-1">
            Super Administrator Command Hub
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
            Manage client organizations, control Card Designer permissions, process incoming print jobs, and export 300 DPI vector PDFs.
          </p>
        </div>

        {/* Global Action */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => openShareModal()}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 border border-indigo-500/40 text-xs font-semibold transition-all whitespace-nowrap"
            title="Share or transfer records between registered users"
          >
            <Share2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Share Records</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={syncing || directoryLoading}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-60"
            title="Sync Users, Organizations & Print Jobs from Cloud"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${(syncing || directoryLoading) ? 'animate-spin' : ''}`} />
            <span>{syncing || directoryLoading ? 'Syncing...' : 'Sync Data'}</span>
          </button>

          <button
            onClick={() => handleOpenPrintModal(records)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-lg shadow-purple-600/30 transition-all whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Master PDF Imposition ({records.length})</span>
          </button>
        </div>
      </div>

      {/* Top Lifecycle Pipeline Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Sent to Print */}
        <div
          onClick={() => {
            setActiveTab('queue');
            setStatusFilter('sent_to_print');
          }}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            statusFilter === 'sent_to_print'
              ? 'bg-blue-600/20 border-blue-500 text-blue-200'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">1. Sent to Print</span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 mt-2">{countSentToPrint}</p>
          <p className="text-[10px] text-blue-400 mt-1">Awaiting batch imposition</p>
        </div>

        {/* Printing in Process */}
        <div
          onClick={() => {
            setActiveTab('queue');
            setStatusFilter('printing');
          }}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            statusFilter === 'printing'
              ? 'bg-amber-600/20 border-amber-500 text-amber-200'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">2. In Printing</span>
            <RotateCw className="w-4 h-4 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
          </div>
          <p className="text-2xl font-bold text-slate-100 mt-2">{countPrinting}</p>
          <p className="text-[10px] text-amber-400 mt-1">On press / cutter</p>
        </div>

        {/* Printed */}
        <div
          onClick={() => {
            setActiveTab('queue');
            setStatusFilter('printed');
          }}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            statusFilter === 'printed'
              ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">3. Printed</span>
            <CheckCircle className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 mt-2">{countPrinted}</p>
          <p className="text-[10px] text-emerald-400 mt-1">Laminated & quality checked</p>
        </div>

        {/* Delivered */}
        <div
          onClick={() => {
            setActiveTab('queue');
            setStatusFilter('delivered');
          }}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            statusFilter === 'delivered'
              ? 'bg-purple-600/20 border-purple-500 text-purple-200'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">4. Delivered</span>
            <Truck className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-slate-100 mt-2">{countDelivered}</p>
          <p className="text-[10px] text-purple-400 mt-1">Dispatched to client</p>
        </div>

        {/* Draft / Pending */}
        <div
          onClick={() => {
            setActiveTab('queue');
            setStatusFilter('pending');
          }}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            statusFilter === 'pending'
              ? 'bg-slate-800 border-slate-600 text-slate-200'
              : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">Draft / Pending</span>
            <Users className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-100 mt-2">{countPending}</p>
          <p className="text-[10px] text-slate-500 mt-1">Not yet submitted</p>
        </div>
      </div>

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-2 sm:gap-3 border-b border-slate-800 pb-3 overflow-x-auto no-scrollbar whitespace-nowrap">
        <button
          onClick={() => setActiveTab('queue')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
            activeTab === 'queue'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span>Production Queue ({records.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('organizations')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
            activeTab === 'organizations'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>Organizations ({allOrganizations?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
            activeTab === 'users'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Users Directory ({allUsers?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('fields')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
            activeTab === 'fields'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span>Fields Control</span>
        </button>
      </div>

      {/* TAB 1: PRINT PRODUCTION QUEUE */}
      {activeTab === 'queue' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
          {/* Queue Filter & Controls Bar */}
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search card jobs by person name, NID, dept, or organization..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-800/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 text-xs"
              />
            </div>

            {/* Company Filter Dropdown */}
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1.5 rounded-xl border border-slate-700">
              <Building2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <select
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value)}
                className="bg-transparent text-slate-200 text-xs font-medium focus:outline-none cursor-pointer max-w-[180px]"
              >
                <option value="all" className="bg-slate-900">All Companies ({records.length})</option>
                {(allOrganizations || []).map((org) => (
                  <option key={org.id} value={org.id} className="bg-slate-900">
                    {org.name || org.ownerEmail || org.id}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center bg-slate-800/80 p-1 rounded-xl border border-slate-700 overflow-x-auto">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({records.length})
              </button>
              <button
                onClick={() => setStatusFilter('sent_to_print')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === 'sent_to_print'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sent to Print ({countSentToPrint})
              </button>
              <button
                onClick={() => setStatusFilter('printing')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === 'printing'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                In Printing ({countPrinting})
              </button>
              <button
                onClick={() => setStatusFilter('printed')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === 'printed'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Printed ({countPrinted})
              </button>
              <button
                onClick={() => setStatusFilter('delivered')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  statusFilter === 'delivered'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Delivered ({countDelivered})
              </button>
            </div>

            {/* Batch Status & Print Actions */}
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
                <span className="font-semibold text-slate-300">
                  {selectedIds.length} Selected:
                </span>

                {/* Batch Set Status Dropdown */}
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleUpdateStatus(selectedIds, e.target.value);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1 focus:border-indigo-500"
                >
                  <option value="" disabled>
                    Change Status To...
                  </option>
                  <option value="sent_to_print">Sent to Print</option>
                  <option value="printing">Printing in Process</option>
                  <option value="printed">Printed</option>
                  <option value="delivered">Delivered</option>
                  <option value="pending">Draft / Pending</option>
                </select>

                {/* Share Selected Cards */}
                <button
                  onClick={() => {
                    const selectedCards = records.filter((r) =>
                      selectedIds.includes(r.id)
                    );
                    openShareModal({ preselected: selectedCards });
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/35 text-indigo-200 border border-indigo-500/40 font-medium"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share ({selectedIds.length})</span>
                </button>

                {/* Super Admin PDF Imposition Button */}
                <button
                  onClick={() => {
                    const selectedCards = records.filter((r) =>
                      selectedIds.includes(r.id)
                    );
                    handleOpenPrintModal(selectedCards);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF ({selectedIds.length})</span>
                </button>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/60 text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-800">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={(e) =>
                        handleSelectAll(
                          e.target.checked,
                          filteredRecords.map((r) => r.id)
                        )
                      }
                      className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0 cursor-pointer"
                    />
                  </th>
                  <th className="p-3">Cardholder / Photo</th>
                  <th className="p-3">Organization</th>
                  <th className="p-3">ID / Badge</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Print Status Lifecycle</th>
                  <th className="p-3 text-right">Fulfillment Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-12 text-center text-slate-400">
                      <div className="flex flex-col items-center gap-2">
                        <Printer className="w-8 h-8 text-slate-600" />
                        <p className="font-medium">No print jobs match your criteria.</p>
                        <p className="text-[11px] text-slate-500">
                          Try clearing search filters or check another status tab.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => {
                    const isChecked = selectedIds.includes(record.id);

                    // Badge renderer
                    const renderStatusBadge = () => {
                      switch (record.printStatus) {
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
                              Printing in Process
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
                              Pending Draft
                            </span>
                          );
                      }
                    };

                    return (
                      <tr
                        key={record.id}
                        className={`hover:bg-slate-800/40 transition-colors ${
                          isChecked ? 'bg-indigo-600/5' : ''
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSelect(record.id)}
                            className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0 cursor-pointer"
                          />
                        </td>

                        {/* Person */}
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-12 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden shrink-0">
                              {record.photoUrl ? (
                                <img
                                  src={record.photoUrl}
                                  alt={record.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-600">
                                  <Users className="w-5 h-5" />
                                </div>
                              )}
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
                                {record.customFields?.designation || 'Member'}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Org Name */}
                        <td className="p-3">
                          <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>{record.orgName || 'Acme Academy'}</span>
                          </div>
                        </td>

                        {/* ID Number */}
                        <td className="p-3 font-mono font-medium text-indigo-300">
                          {record.idNumber}
                        </td>

                        {/* Department */}
                        <td className="p-3 text-slate-300">
                          {record.customFields?.department || '—'}
                        </td>

                        {/* Print Status Badge */}
                        <td className="p-3">{renderStatusBadge()}</td>

                        {/* Fulfillment Action & Status Changer */}
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Fast Status Selector */}
                            <select
                              value={record.printStatus || 'pending'}
                              onChange={(e) =>
                                handleUpdateStatus([record.id], e.target.value)
                              }
                              className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1 focus:border-indigo-500 font-medium cursor-pointer"
                            >
                              <option value="sent_to_print">Sent to Print</option>
                              <option value="printing">Printing in Process</option>
                              <option value="printed">Printed</option>
                              <option value="delivered">Delivered</option>
                              <option value="pending">Pending</option>
                            </select>

                            {/* Single Print Modal Trigger */}
                            <button
                              onClick={() => handleOpenPrintModal([record])}
                              title="Generate & Download PDF for this card"
                              className="p-1.5 text-slate-300 hover:text-white bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-purple-300" />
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
      )}

      {/* TAB 2: ORGANIZATIONS DIRECTORY WITH REAL-TIME CARD STATUS METRICS */}
      {activeTab === 'organizations' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl flex flex-col">
          {/* Header Bar */}
          <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-900/80">
            <div className="relative flex-1 min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search organizations by English/Bangla name, email, or address..."
                value={orgSearchTerm}
                onChange={(e) => setOrgSearchTerm(e.target.value)}
                className="w-full bg-slate-800/90 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 text-xs"
              />
            </div>

            <div className="text-slate-400 text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                Total <strong>{filteredOrgs.length}</strong> Registered Client Organizations
              </span>
            </div>
          </div>

          {/* Organizations Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/70 text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-800">
                <tr>
                  <th className="p-3.5">Organization & Brand</th>
                  <th className="p-3.5">Admin & Contact</th>
                  <th className="p-3.5 text-center">Employee Count</th>
                  <th className="p-3.5">ID Card Print Status</th>
                  <th className="p-3.5">Card Designer</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {filteredOrgs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No organizations found matching "{orgSearchTerm}".
                    </td>
                  </tr>
                ) : (
                  filteredOrgs.map((org) => {
                    const isEnabled = org.designerEnabled !== false;

                    // Calculate live card metrics for this organization
                    const orgCards = records.filter((r) => r.orgId === org.id);
                    const orgPending = orgCards.filter((r) => !r.printStatus || r.printStatus === 'pending').length;
                    const orgSent = orgCards.filter((r) => r.printStatus === 'sent_to_print').length;
                    const orgPrinting = orgCards.filter((r) => r.printStatus === 'printing').length;
                    const orgPrinted = orgCards.filter((r) => r.printStatus === 'printed').length;
                    const orgDelivered = orgCards.filter((r) => r.printStatus === 'delivered').length;
                    const employeeCount = orgCards.length || org.recordsCount || 0;

                    return (
                      <tr key={org.id} className="hover:bg-slate-800/40 transition-colors">
                        {/* Name & Logo */}
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow">
                              {org.logoUrl ? (
                                <img
                                  src={org.logoUrl}
                                  alt={org.name}
                                  className="max-w-full max-h-full object-contain"
                                />
                              ) : (
                                <Building2 className="w-6 h-6 text-indigo-400" />
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <p className="font-bold text-white text-sm">{org.name}</p>
                              {org.nameBangla && (
                                <p
                                  className="text-xs text-slate-300 font-medium"
                                  style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                                >
                                  {org.nameBangla}
                                </p>
                              )}
                              <p className="text-[10px] text-slate-500 font-mono">
                                ID: {org.id}
                              </p>
                              {(() => {
                                const orgTpls = orgTemplatesMap[org.id] || [];
                                const defTpl =
                                  (org.defaultTemplateId &&
                                    (orgTpls.find((t) => t.id === org.defaultTemplateId) ||
                                      DEFAULT_TEMPLATES.find((t) => t.id === org.defaultTemplateId))) ||
                                  orgTpls.find((t) => t.isDefault);
                                return defTpl ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold mt-0.5">
                                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                    Default: {defTpl.name}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                          </div>
                        </td>

                        {/* Admin & Contact */}
                        <td className="p-3.5 text-slate-300">
                          <div className="space-y-0.5">
                            {org.ownerName && (
                              <p className="text-xs font-semibold text-slate-100">{org.ownerName}</p>
                            )}
                            <p className="font-mono text-xs text-slate-200">
                              {org.ownerEmail || org.email || '—'}
                            </p>
                            {org.email && org.ownerEmail && org.email !== org.ownerEmail && (
                              <p className="text-[10px] text-indigo-300 font-mono">
                                Office: {org.email}
                              </p>
                            )}
                            {org.address && (
                              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="truncate max-w-[200px]">{org.address}</span>
                              </p>
                            )}
                            {org.phone && (
                              <p className="text-[10px] text-slate-400 font-mono">
                                Tel: {org.phone}
                              </p>
                            )}
                            {org.website && (
                              <p className="text-[10px] text-sky-400 truncate max-w-[200px]">
                                {org.website}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Employee / Records Count */}
                        <td className="p-3.5 text-center">
                          <div className="inline-flex flex-col items-center justify-center px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700">
                            <span className="text-base font-extrabold text-white font-mono">
                              {employeeCount}
                            </span>
                            <span className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                              Employees
                            </span>
                          </div>
                        </td>

                        {/* ID Card Status Breakdown */}
                        <td className="p-3.5">
                          <div className="flex flex-wrap items-center gap-1.5 max-w-[280px]">
                            <span
                              title="Draft / Pending submission"
                              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700"
                            >
                              Pending: <strong>{orgPending}</strong>
                            </span>

                            {orgSent > 0 && (
                              <span
                                title="Sent to Print Queue"
                                className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30"
                              >
                                Queue: <strong>{orgSent}</strong>
                              </span>
                            )}

                            {orgPrinting > 0 && (
                              <span
                                title="Currently Printing"
                                className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30"
                              >
                                Printing: <strong>{orgPrinting}</strong>
                              </span>
                            )}

                            <span
                              title="Printed & Laminated"
                              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            >
                              Printed: <strong>{orgPrinted}</strong>
                            </span>

                            <span
                              title="Dispatched & Delivered"
                              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30"
                            >
                              Delivered: <strong>{orgDelivered}</strong>
                            </span>
                          </div>
                        </td>

                        {/* Card Designer Permission */}
                        <td className="p-3.5">
                          <button
                            onClick={() => {
                              const newStatus = !isEnabled;
                              toggleDesignerForOrg(org.id, newStatus);
                              showToast(
                                `Card Designer has been ${newStatus ? 'ENABLED' : 'DISABLED'} for ${org.name}.`
                              );
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[11px] font-semibold transition-all ${
                              isEnabled
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
                            }`}
                          >
                            {isEnabled ? (
                              <>
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Enabled</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                                <span>Disabled</span>
                              </>
                            )}
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/designer?orgId=${org.id}`}
                              title="Open Card Designer & Set Default Template for this company"
                              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-semibold text-xs transition-colors flex items-center gap-1"
                            >
                              <Palette className="w-3.5 h-3.5" />
                              <span>Design</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => {
                                setFieldControlOrgId(org.id);
                                setActiveTab('fields', { orgId: org.id });
                              }}
                              title="Configure visible input fields for this organization"
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold text-xs transition-colors flex items-center gap-1"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              <span>Fields</span>
                            </button>

                            <button
                              onClick={() => setSelectedOrgModal(org)}
                              title="View full organization profile & assets"
                              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
                            >
                              <Eye className="w-4 h-4 text-indigo-400" />
                            </button>

                            <button
                              onClick={() => {
                                setOrgFilter(org.id);
                                setActiveTab('queue');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 hover:text-white border border-purple-500/30 font-semibold text-xs transition-colors flex items-center gap-1.5"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Cards</span>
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
      )}

      {/* TAB 3: USERS DIRECTORY (USER-WISE ID CARD STATUS) */}
      {activeTab === 'users' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl flex flex-col">
          {/* Header Bar */}
          <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-900/80">
            <div className="relative flex-1 min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search registered users by name, email, role, or organization..."
                value={userSearchTerm}
                onChange={(e) => setUserSearchTerm(e.target.value)}
                className="w-full bg-slate-800/90 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 text-xs"
              />
            </div>

            <div className="text-slate-400 text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              <span>
                Total <strong>{filteredUsers.length}</strong> Registered User Accounts
              </span>
            </div>
          </div>

          {/* Users Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/70 text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-800">
                <tr>
                  <th className="p-3.5">User Profile</th>
                  <th className="p-3.5">Role Authority</th>
                  <th className="p-3.5">Assigned Organization</th>
                  <th className="p-3.5 text-center">Cards Managed</th>
                  <th className="p-3.5">Card Status (User Wise)</th>
                  <th className="p-3.5">Joined Date</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No user accounts found matching "{userSearchTerm}".
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSuper = user.role === 'superadmin' || user.email?.toLowerCase().includes('superadmin');

                    // Calculate user-wise card metrics
                    const userCards = records.filter(
                      (r) =>
                        r.createdBy === user.email ||
                        r.orgId === user.orgId ||
                        r.orgId === user.uid
                    );
                    const uPending = userCards.filter((r) => !r.printStatus || r.printStatus === 'pending').length;
                    const uPrinted = userCards.filter((r) => r.printStatus === 'printed').length;
                    const uDelivered = userCards.filter((r) => r.printStatus === 'delivered').length;

                    // Match organization name
                    const userOrg = allOrganizations?.find(
                      (o) => o.id === user.orgId || o.ownerEmail === user.email
                    );
                    const orgDisplayName = userOrg?.name || user.orgName || (isSuper ? 'Master Command HQ' : 'Tenant Client');

                    return (
                      <tr key={user.uid || user.email} className="hover:bg-slate-800/40 transition-colors">
                        {/* User Profile */}
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            {user.photoURL ? (
                              <img
                                src={user.photoURL}
                                alt={user.displayName || user.email}
                                className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0 shadow"
                              />
                            ) : (
                              <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 border shadow ${
                                  isSuper
                                    ? 'bg-purple-600/20 text-purple-300 border-purple-500/40'
                                    : 'bg-indigo-600/20 text-indigo-300 border-indigo-500/30'
                                }`}
                              >
                                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-white text-sm">
                                {user.displayName || user.email?.split('@')[0] || 'Registered User'}
                              </p>
                              <p className="text-xs text-slate-400 font-mono">{user.email}</p>
                              <p className="text-[10px] text-slate-500 font-mono">
                                UID: {user.uid}
                                {(user.provider || user.authProvider) && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                    {user.provider || user.authProvider}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Role Badge */}
                        <td className="p-3.5">
                          {isSuper ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-400/30 text-[11px] font-bold">
                              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                              Super Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 text-[11px] font-medium">
                              <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                              Organization User
                            </span>
                          )}
                        </td>

                        {/* Organization */}
                        <td className="p-3.5">
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-200 text-xs">{orgDisplayName}</p>
                            <p className="text-[10px] text-slate-500 font-mono">
                              Org ID: {user.orgId || user.uid}
                            </p>
                          </div>
                        </td>

                        {/* Cards Managed */}
                        <td className="p-3.5 text-center">
                          <span className="text-base font-extrabold text-white font-mono">
                            {userCards.length}
                          </span>
                        </td>

                        {/* User-Wise Card Status */}
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              title="Pending Cards"
                              className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700"
                            >
                              Pending: <strong>{uPending}</strong>
                            </span>
                            <span
                              title="Printed Cards"
                              className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            >
                              Printed: <strong>{uPrinted}</strong>
                            </span>
                            <span
                              title="Delivered Cards"
                              className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30"
                            >
                              Delivered: <strong>{uDelivered}</strong>
                            </span>
                          </div>
                        </td>

                        {/* Joined Date */}
                        <td className="p-3.5 text-slate-400 font-mono text-[11px]">
                          <div>
                            <p className="text-slate-300">{formatSafeDate(user.createdAt, 'Active')}</p>
                            {user.lastLoginAt && (
                              <p className="text-[10px] text-slate-500">
                                Last: {formatSafeDate(user.lastLoginAt, '')}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Action */}
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() =>
                                openShareModal({ sourceOrgId: user.orgId || user.uid })
                              }
                              title={`Share ${userCards.length} records from ${user.email} to another user`}
                              className="px-2.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Share ({userCards.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const oid = user.orgId || user.uid;
                                if (oid) {
                                  setFieldControlOrgId(oid);
                                  setActiveTab('fields', { orgId: oid });
                                }
                              }}
                              title={`Manage Data Entry input fields for ${user.email}`}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              <span>Fields</span>
                            </button>

                            {userOrg && (
                              <button
                                onClick={() => setSelectedOrgModal(userOrg)}
                                title="View Organization Info"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-400 hover:text-indigo-300 border border-slate-700 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                if (user.orgId || user.uid) setOrgFilter(user.orgId || user.uid);
                                setActiveTab('queue');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition-colors"
                            >
                              Queue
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

          {/* Active Live Collaborative Shares Section */}
          {liveShareGrants.length > 0 && (
            <div className="p-5 border-t border-slate-800 bg-slate-950/60 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-indigo-300 text-xs uppercase tracking-wider flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-indigo-400" />
                  <span>Active Live Shared Access Grants ({liveShareGrants.length})</span>
                </h4>
                <span className="text-[11px] text-slate-400">
                  Both users view &amp; edit the same live records without copying
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {liveShareGrants.map((grant) => (
                  <div
                    key={`${grant.targetOrgId}_${grant.sourceOrgId}`}
                    className="flex items-center justify-between gap-3 bg-slate-900 border border-indigo-500/30 rounded-xl p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-slate-100 truncate">
                        {grant.sourceEmail || grant.sourceOrgName || grant.sourceOrgId}{' '}
                        <span className="text-indigo-400">➔</span>{' '}
                        {grant.targetEmail || grant.targetOrgId}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Scope:{' '}
                        <strong className="text-emerald-300">
                          {grant.scope === 'all'
                            ? 'All Records (Live Sync)'
                            : `${grant.recordIds?.length || 0} Specific Records`}
                        </strong>{' '}
                        &bull; Permission: Read &amp; Edit
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeLiveShare(grant)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                      title="Revoke live shared access"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Revoke</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FIELDS CONTROL (PER-USER / PER-ORGANIZATION FIELD ACCESS) */}
      {activeTab === 'fields' && (() => {
        const selectableOrgs = (allOrganizations || []).filter((org) => {
          if (!fieldOrgSearch.trim()) return true;
          const q = fieldOrgSearch.toLowerCase();
          return (
            org.name?.toLowerCase().includes(q) ||
            org.ownerEmail?.toLowerCase().includes(q) ||
            org.ownerName?.toLowerCase().includes(q) ||
            org.id?.toLowerCase().includes(q)
          );
        });

        const selectedOrg =
          (allOrganizations || []).find((o) => o.id === fieldControlOrgId) ||
          selectableOrgs[0] ||
          null;

        const enabledList = resolveEnabledFieldsForOrg(selectedOrg);
        const isCustomConfigured = Array.isArray(selectedOrg?.enabledFields);

        const applyFieldsUpdate = async (nextList, message) => {
          if (!selectedOrg) return;
          try {
            setSavingFields(true);
            await updateEnabledFieldsForOrg(selectedOrg.id, nextList);
            if (message) showToast(message);
          } catch (err) {
            showToast(err.message || 'Failed to update fields settings.', 'error');
          } finally {
            setSavingFields(false);
          }
        };

        const toggleSingleField = (key) => {
          if (!selectedOrg) return;
          const next = enabledList.includes(key)
            ? enabledList.filter((k) => k !== key)
            : [...enabledList, key];
          applyFieldsUpdate(next);
        };

        const toggleGroupFields = (group) => {
          if (!selectedOrg) return;
          const groupKeys = group.fields.map((f) => f.key);
          const allIn = groupKeys.every((k) => enabledList.includes(k));
          const next = allIn
            ? enabledList.filter((k) => !groupKeys.includes(k))
            : Array.from(new Set([...enabledList, ...groupKeys]));
          applyFieldsUpdate(
            next,
            `${allIn ? 'Disabled' : 'Enabled'} all fields in "${group.title}" for ${selectedOrg.name || selectedOrg.ownerEmail}.`
          );
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: User / Organization Selector List */}
            <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl flex flex-col">
              <div className="p-4 border-b border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-purple-400" />
                    <span>Select User / Organization</span>
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">
                    {selectableOrgs.length} accounts
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter by user email or company..."
                    value={fieldOrgSearch}
                    onChange={(e) => setFieldOrgSearch(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-800/70 max-h-[600px] overflow-y-auto">
                {selectableOrgs.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    No matching users or organizations found.
                  </p>
                ) : (
                  selectableOrgs.map((org) => {
                    const orgFields = resolveEnabledFieldsForOrg(org);
                    const isSelected = selectedOrg?.id === org.id;
                    const hasCustom = Array.isArray(org.enabledFields);

                    return (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => setFieldControlOrgId(org.id)}
                        className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-purple-600/20 border-l-4 border-purple-500'
                            : 'hover:bg-slate-800/40 border-l-4 border-transparent'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-100 text-xs truncate">
                            {org.name || org.ownerName || 'Organization'}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {org.ownerEmail || org.email || org.id}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${
                              hasCustom
                                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {orgFields.length}/{ALL_DATA_ENTRY_FIELD_KEYS.length}
                          </span>
                          <span className="text-[9px] text-slate-500">
                            {hasCustom ? 'Custom' : 'Default 7'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Per-Field Access Switches */}
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl flex flex-col">
              {selectedOrg ? (
                <>
                  {/* Header & Preset Actions */}
                  <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900/90">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-white text-base truncate">
                          {selectedOrg.name || 'Organization'}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isCustomConfigured
                              ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {enabledList.length} of {ALL_DATA_ENTRY_FIELD_KEYS.length} Fields Enabled
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                        User: {selectedOrg.ownerEmail || selectedOrg.email || selectedOrg.id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={savingFields}
                        onClick={() =>
                          applyFieldsUpdate(
                            DEFAULT_ENABLED_FIELDS,
                            `Reset ${selectedOrg.name} to default 7 fields (Photo, Name, ID, Dept, Designation, Blood Group, Phone).`
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-semibold transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Default (7 Fields)</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingFields}
                        onClick={() =>
                          applyFieldsUpdate(
                            ALL_DATA_ENTRY_FIELD_KEYS,
                            `Enabled all ${ALL_DATA_ENTRY_FIELD_KEYS.length} input fields for ${selectedOrg.name}.`
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 font-semibold transition-colors disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Enable All ({ALL_DATA_ENTRY_FIELD_KEYS.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Field Groups Grid */}
                  <div className="p-5 space-y-5">
                    {DATA_ENTRY_FIELD_GROUPS.map((group) => {
                      const groupKeys = group.fields.map((f) => f.key);
                      const enabledInGroup = groupKeys.filter((k) =>
                        enabledList.includes(k)
                      ).length;
                      const allGroupEnabled = enabledInGroup === groupKeys.length;

                      return (
                        <div
                          key={group.id}
                          className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                            <div>
                              <h4 className="font-semibold text-slate-100 text-xs sm:text-sm">
                                {group.title}
                              </h4>
                              <p className="text-[11px] text-slate-400">{group.description}</p>
                            </div>
                            <button
                              type="button"
                              disabled={savingFields}
                              onClick={() => toggleGroupFields(group)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-medium transition-colors"
                            >
                              {allGroupEnabled ? 'Disable All' : 'Enable All'} ({enabledInGroup}/
                              {groupKeys.length})
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {group.fields.map((field) => {
                              const checked = enabledList.includes(field.key);
                              return (
                                <label
                                  key={field.key}
                                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition-all ${
                                    checked
                                      ? 'bg-indigo-600/10 border-indigo-500/40 text-slate-100'
                                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-medium truncate">
                                        {field.label}
                                      </span>
                                      {field.defaultEnabled && (
                                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold shrink-0">
                                          Default
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-500">
                                      {field.key}
                                    </span>
                                  </div>

                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={savingFields}
                                    onChange={() => toggleSingleField(field.key)}
                                    className="w-4 h-4 rounded bg-slate-800 border-slate-600 text-indigo-600 focus:ring-0 cursor-pointer shrink-0"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="p-10 text-center text-xs text-slate-400">
                  Select a user or organization on the left to configure visible input fields.
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ORGANIZATION DETAILS INSPECTION MODAL */}
      {selectedOrgModal && (() => {
        const modalOrgCards = records.filter((r) => r.orgId === selectedOrgModal.id);
        const mPending = modalOrgCards.filter((r) => !r.printStatus || r.printStatus === 'pending').length;
        const mSent = modalOrgCards.filter((r) => r.printStatus === 'sent_to_print').length;
        const mPrinting = modalOrgCards.filter((r) => r.printStatus === 'printing').length;
        const mPrinted = modalOrgCards.filter((r) => r.printStatus === 'printed').length;
        const mDelivered = modalOrgCards.filter((r) => r.printStatus === 'delivered').length;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
            onClick={() => setSelectedOrgModal(null)}
          >
            <div
              className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full p-5 sm:p-8 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-start border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center p-2 shrink-0">
                    {selectedOrgModal.logoUrl ? (
                      <img
                        src={selectedOrgModal.logoUrl}
                        alt={selectedOrgModal.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <Building2 className="w-8 h-8 text-indigo-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-bold text-white">{selectedOrgModal.name}</h3>
                      {selectedOrgModal.shortCode && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono text-[11px] font-bold">
                          {selectedOrgModal.shortCode}
                        </span>
                      )}
                    </div>
                    {selectedOrgModal.nameBangla && (
                      <p
                        className="text-base text-slate-300 font-medium font-serif"
                        style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                      >
                        {selectedOrgModal.nameBangla}
                      </p>
                    )}
                    {selectedOrgModal.tagline && (
                      <p className="text-xs text-slate-400">{selectedOrgModal.tagline}</p>
                    )}
                    {selectedOrgModal.taglineBangla && (
                      <p
                        className="text-xs text-slate-400"
                        style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                      >
                        {selectedOrgModal.taglineBangla}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 font-mono mt-1">
                      Org ID: {selectedOrgModal.id}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedOrgModal(null)}
                  className="text-slate-400 hover:text-white p-1 text-2xl font-light"
                >
                  &times;
                </button>
              </div>

              {/* Card Production Summary */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-slate-400 uppercase">Total</p>
                  <p className="text-lg font-extrabold text-white font-mono">{modalOrgCards.length}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-slate-400 uppercase">Pending</p>
                  <p className="text-lg font-bold text-slate-300 font-mono">{mPending}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-blue-400 uppercase">Queued</p>
                  <p className="text-lg font-bold text-blue-300 font-mono">{mSent}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-amber-400 uppercase">Printing</p>
                  <p className="text-lg font-bold text-amber-300 font-mono">{mPrinting}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-emerald-400 uppercase">Printed</p>
                  <p className="text-lg font-bold text-emerald-300 font-mono">{mPrinted}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <p className="text-[10px] text-purple-400 uppercase">Delivered</p>
                  <p className="text-lg font-bold text-purple-300 font-mono">{mDelivered}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Owner / Admin Name</span>
                  <p className="text-slate-200 font-medium">{selectedOrgModal.ownerName || '—'}</p>
                  <p className="text-[10px] text-slate-500 font-mono">UID: {selectedOrgModal.ownerUid || selectedOrgModal.id}</p>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Owner &amp; Contact Email</span>
                  <p className="font-mono text-slate-200">{selectedOrgModal.ownerEmail || '—'}</p>
                  {selectedOrgModal.email && selectedOrgModal.email !== selectedOrgModal.ownerEmail && (
                    <p className="font-mono text-[11px] text-indigo-300">Office: {selectedOrgModal.email}</p>
                  )}
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Hotline / Phone</span>
                  <p className="font-mono text-slate-200">{selectedOrgModal.phone || '—'}</p>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Website &amp; Studio Access</span>
                  <p className="text-sky-400 truncate">{selectedOrgModal.website || '—'}</p>
                  <p className="text-[11px] text-slate-400">
                    Designer:{' '}
                    <span className={selectedOrgModal.designerEnabled !== false ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                      {selectedOrgModal.designerEnabled !== false ? 'Enabled' : 'Disabled'}
                    </span>
                  </p>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Registered Date</span>
                  <p className="font-mono text-slate-200">{formatSafeDate(selectedOrgModal.createdAt, '—')}</p>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Last Active / Updated</span>
                  <p className="font-mono text-slate-200">
                    {formatSafeDate(selectedOrgModal.lastLoginAt || selectedOrgModal.updatedAt, '—')}
                  </p>
                </div>

                <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1 sm:col-span-2">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Official Address</span>
                  <p className="text-slate-200">{selectedOrgModal.address || '—'}</p>
                  {selectedOrgModal.addressBangla && (
                    <p
                      className="text-slate-300 pt-0.5"
                      style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
                    >
                      {selectedOrgModal.addressBangla}
                    </p>
                  )}
                </div>

                {(selectedOrgModal.signatoryName || selectedOrgModal.signatorySignatureUrl) && (
                  <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1 sm:col-span-2">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Authorized Signatory</span>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-white">{selectedOrgModal.signatoryName || '—'}</p>
                        <p className="text-slate-400">{selectedOrgModal.signatoryTitle || 'Authorized Signatory'}</p>
                      </div>
                      {selectedOrgModal.signatorySignatureUrl && (
                        <img
                          src={selectedOrgModal.signatorySignatureUrl}
                          alt="Signature"
                          className="h-10 object-contain filter invert opacity-90"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  onClick={() => {
                    setOrgFilter(selectedOrgModal.id);
                    setSelectedOrgModal(null);
                    setActiveTab('queue');
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-colors flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>View Print Jobs in Queue</span>
                </button>
                <button
                  onClick={() => setSelectedOrgModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Super Admin PDF Modal */}
      {isPrintModalOpen && (() => {
        // Build orgDefaultsMap so every company's cards automatically use its Default Template
        const orgDefaultsMap = {};
        (allOrganizations || []).forEach((org) => {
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

        // Determine primary company for the selected print batch
        const uniqueOrgIds = Array.from(
          new Set(printTargetCards.map((c) => c.orgId).filter(Boolean))
        );
        const primaryOrgId =
          uniqueOrgIds.length === 1
            ? uniqueOrgIds[0]
            : orgFilter !== 'all'
            ? orgFilter
            : uniqueOrgIds[0];

        const primaryOrg = (allOrganizations || []).find((o) => o.id === primaryOrgId);
        const primaryOrgTemplates =
          (primaryOrgId && orgTemplatesMap[primaryOrgId]) || [];

        // Combine company custom templates + all known org templates + defaults (deduped by id)
        const combinedMap = new Map();
        primaryOrgTemplates.forEach((t) => combinedMap.set(t.id, t));
        if (uniqueOrgIds.length > 1) {
          uniqueOrgIds.forEach((oid) => {
            (orgTemplatesMap[oid] || []).forEach((t) => {
              if (!combinedMap.has(t.id)) combinedMap.set(t.id, t);
            });
          });
        }
        DEFAULT_TEMPLATES.forEach((t) => {
          if (!combinedMap.has(t.id)) combinedMap.set(t.id, t);
        });
        const modalTemplates = Array.from(combinedMap.values());

        const resolvedDefaultId = primaryOrg?.defaultTemplateId || '';
        const primaryDefaultTemplate =
          (primaryOrgId && orgDefaultsMap[primaryOrgId]) ||
          (resolvedDefaultId && modalTemplates.find((t) => t.id === resolvedDefaultId)) ||
          modalTemplates[0] ||
          DEFAULT_TEMPLATES[0];

        return (
          <PrintPreviewModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            records={printTargetCards}
            templates={modalTemplates}
            template={primaryDefaultTemplate}
            defaultTemplateId={primaryDefaultTemplate?.id || resolvedDefaultId}
            orgDefaultsMap={orgDefaultsMap}
            onMarkPrinted={(ids, status) => handleUpdateStatus(ids, status || 'printed')}
          />
        );
      })()}

      {/* Share / Transfer Records Between Users Modal */}
      <ShareRecordsModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        allUsers={allUsers}
        allOrganizations={allOrganizations}
        allRecords={records}
        initialSourceOrgId={shareSourceOrgId}
        preselectedRecords={sharePreselectedRecords}
        onShareComplete={async ({ count, mode, sourceLabel, targetLabel }) => {
          setSelectedIds([]);
          await handleRefreshAll();
          showToast(
            mode === 'live'
              ? `Live shared access granted for ${count} record(s) from ${sourceLabel} to ${targetLabel}!`
              : `${mode === 'move' ? 'Transferred' : 'Copied'} ${count} record(s) from ${sourceLabel} to ${targetLabel}!`
          );
        }}
      />
    </div>
  );
}
