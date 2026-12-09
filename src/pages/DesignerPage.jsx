import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import CardCanvas from '../components/designer/CardCanvas';
import ElementToolbar from '../components/designer/ElementToolbar';
import LayerPanel from '../components/designer/LayerPanel';
import PropertyInspector from '../components/designer/PropertyInspector';
import { DEFAULT_TEMPLATES, DEFAULT_TEMPLATE } from '../constants/printSpecs';
import { db, isFirebaseConfigured } from '../config/firebase';
import {
  collection,
  getDocs,
  getDoc,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Save,
  RotateCcw,
  Eye,
  Shield,
  CheckCircle,
  AlertCircle,
  Plus,
  Copy,
  Trash2,
  Layers,
  Building,
  Building2,
  Star,
  X,
  Lock,
  Sliders,
} from 'lucide-react';

const LOCAL_STORAGE_KEY_TEMPLATES = 'id_studio_templates';
const LOCAL_STORAGE_KEY_ACTIVE_ID = 'id_studio_active_template_id';
const LOCAL_STORAGE_KEY_DEFAULT_ID = 'id_studio_default_template_id';

export default function DesignerPage() {
  const {
    currentUser,
    organization,
    allOrganizations,
    refreshAdminDirectory,
    updateOrganizationProfile,
    isSuperAdmin,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlOrgId = searchParams.get('orgId');

  const [selectedCompanyId, setSelectedCompanyId] = useState(urlOrgId || '');
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [activeTemplateId, setActiveTemplateId] = useState(DEFAULT_TEMPLATES[0].id);
  const [defaultTemplateId, setDefaultTemplateId] = useState(
    () => localStorage.getItem(LOCAL_STORAGE_KEY_DEFAULT_ID) || ''
  );
  const [loadingOrgTemplates, setLoadingOrgTemplates] = useState(false);
  const [settingDefault, setSettingDefault] = useState(false);
  const [liveOrgProfile, setLiveOrgProfile] = useState(null);

  const [currentSide, setCurrentSide] = useState('front'); // 'front' | 'back'
  const [selectedId, setSelectedId] = useState(null);
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [showBleedGuides, setShowBleedGuides] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  const [mobileDesignerTab, setMobileDesignerTab] = useState('canvas'); // 'canvas' | 'layers' | 'properties'

  // Keep selectedCompanyId synced with ?orgId= URL param or current user's uid
  useEffect(() => {
    if (urlOrgId) {
      setSelectedCompanyId(urlOrgId);
    } else if (!selectedCompanyId && currentUser?.uid) {
      setSelectedCompanyId(currentUser.uid);
    }
  }, [urlOrgId, currentUser?.uid]);

  const targetOrgId =
    isSuperAdmin && selectedCompanyId ? selectedCompanyId : currentUser?.uid;
  const isEditingOwnOrg = !targetOrgId || targetOrgId === currentUser?.uid;

  const selectedCompanyObj =
    liveOrgProfile ||
    (allOrganizations || []).find((o) => o.id === targetOrgId) ||
    (isEditingOwnOrg ? organization : null);
  const selectedCompanyName =
    selectedCompanyObj?.name || (isEditingOwnOrg ? 'My Studio' : targetOrgId || 'Organization');

  // New Template Modal state
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newTemplateForm, setNewTemplateForm] = useState({
    name: '',
    department: '',
    orientation: 'landscape',
    cloneFromId: 'tpl-corporate',
  });

  // Load templates & defaultTemplateId for the target organization
  useEffect(() => {
    async function loadTemplates() {
      if (!targetOrgId) return;
      setLoadingOrgTemplates(true);

      if (isFirebaseConfigured && db) {
        try {
          const [tSnap, orgSnap, companySnap] = await Promise.all([
            getDocs(collection(db, 'organizations', targetOrgId, 'templates')),
            getDoc(doc(db, 'organizations', targetOrgId)),
            getDoc(doc(db, 'organizations', targetOrgId, 'settings', 'companyInfo')).catch(() => null),
          ]);

          const orgData = orgSnap.exists() ? orgSnap.data() || {} : {};
          const companyData = companySnap?.exists() ? companySnap.data() || {} : {};
          if (orgSnap.exists() || companySnap?.exists()) {
            setLiveOrgProfile({
              ...companyData,
              ...orgData,
              id: targetOrgId,
            });
          } else {
            setLiveOrgProfile(null);
          }

          const orgDefaultId =
            orgData.defaultTemplateId ||
            companyData.defaultTemplateId ||
            (allOrganizations || []).find((o) => o.id === targetOrgId)?.defaultTemplateId ||
            '';

          if (!tSnap.empty) {
            const list = tSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            const resolvedDefault =
              orgDefaultId && list.some((t) => t.id === orgDefaultId)
                ? orgDefaultId
                : list.find((t) => t.isDefault)?.id || '';

            setTemplates(list);
            setDefaultTemplateId(resolvedDefault);
            setActiveTemplateId(
              resolvedDefault && list.some((t) => t.id === resolvedDefault)
                ? resolvedDefault
                : list[0].id
            );

            if (isEditingOwnOrg) {
              localStorage.setItem(LOCAL_STORAGE_KEY_TEMPLATES, JSON.stringify(list));
              if (resolvedDefault) {
                localStorage.setItem(LOCAL_STORAGE_KEY_DEFAULT_ID, resolvedDefault);
              }
            }
            setLoadingOrgTemplates(false);
            return;
          } else {
            // Company has no saved custom templates yet -> show starter presets
            setTemplates(DEFAULT_TEMPLATES);
            setDefaultTemplateId(orgDefaultId || '');
            setActiveTemplateId(
              orgDefaultId && DEFAULT_TEMPLATES.some((t) => t.id === orgDefaultId)
                ? orgDefaultId
                : DEFAULT_TEMPLATES[0].id
            );
            setLoadingOrgTemplates(false);
            return;
          }
        } catch (e) {
          console.warn('Failed loading templates from firestore:', e);
        }
      }

      // Local storage fallback (for non-Firebase mode or own org)
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_TEMPLATES);
      const savedDefault =
        selectedCompanyObj?.defaultTemplateId ||
        localStorage.getItem(LOCAL_STORAGE_KEY_DEFAULT_ID) ||
        '';
      setDefaultTemplateId(savedDefault);

      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTemplates(parsed);
            const savedActiveId = localStorage.getItem(LOCAL_STORAGE_KEY_ACTIVE_ID);
            if (savedActiveId && parsed.some((t) => t.id === savedActiveId)) {
              setActiveTemplateId(savedActiveId);
            } else if (savedDefault && parsed.some((t) => t.id === savedDefault)) {
              setActiveTemplateId(savedDefault);
            } else {
              setActiveTemplateId(parsed[0].id);
            }
            setLoadingOrgTemplates(false);
            return;
          }
        } catch (e) {}
      }

      // Default preset templates
      setTemplates(DEFAULT_TEMPLATES);
      setActiveTemplateId(DEFAULT_TEMPLATES[0].id);
      localStorage.setItem(LOCAL_STORAGE_KEY_TEMPLATES, JSON.stringify(DEFAULT_TEMPLATES));
      setLoadingOrgTemplates(false);
    }

    loadTemplates();
  }, [targetOrgId]);

  const activeTemplate =
    templates.find((t) => t.id === activeTemplateId) || templates[0] || DEFAULT_TEMPLATE;

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const saveTemplatesState = (updatedList, targetId = activeTemplateId) => {
    setTemplates(updatedList);
    setActiveTemplateId(targetId);
    if (isEditingOwnOrg) {
      localStorage.setItem(LOCAL_STORAGE_KEY_TEMPLATES, JSON.stringify(updatedList));
      localStorage.setItem(LOCAL_STORAGE_KEY_ACTIVE_ID, targetId);
      const active = updatedList.find((t) => t.id === targetId) || updatedList[0];
      localStorage.setItem('id_studio_active_template', JSON.stringify(active));
    }
  };

  const handleCompanyChange = (orgId) => {
    setSelectedCompanyId(orgId);
    setSelectedId(null);
    if (orgId && orgId !== currentUser?.uid) {
      setSearchParams({ orgId });
    } else {
      setSearchParams({});
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      if (isFirebaseConfigured && db && targetOrgId) {
        const tDoc = doc(db, 'organizations', targetOrgId, 'templates', activeTemplate.id);
        await setDoc(tDoc, {
          ...activeTemplate,
          isDefault: activeTemplate.id === defaultTemplateId,
          updatedAt: serverTimestamp(),
        });
      }

      saveTemplatesState(templates, activeTemplate.id);
      showToast(`Template "${activeTemplate.name}" saved for ${selectedCompanyName}!`);
    } catch (err) {
      console.error('Error saving template:', err);
      showToast(err.message || 'Failed to save template', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSetAsDefault = async (targetTplId = activeTemplate.id) => {
    const targetTpl = templates.find((t) => t.id === targetTplId) || activeTemplate;
    if (!targetTpl) return;

    try {
      setSettingDefault(true);

      const updatedList = templates.map((t) => ({
        ...t,
        isDefault: t.id === targetTpl.id,
      }));
      setDefaultTemplateId(targetTpl.id);
      saveTemplatesState(updatedList, targetTpl.id);

      if (isEditingOwnOrg) {
        localStorage.setItem(LOCAL_STORAGE_KEY_DEFAULT_ID, targetTpl.id);
        localStorage.setItem('id_studio_active_template', JSON.stringify({ ...targetTpl, isDefault: true }));
        if (updateOrganizationProfile) {
          await updateOrganizationProfile({ defaultTemplateId: targetTpl.id });
        }
      }

      if (isFirebaseConfigured && db && targetOrgId) {
        // Save the chosen default template to the company's templates subcollection
        const tplRef = doc(db, 'organizations', targetOrgId, 'templates', targetTpl.id);
        await setDoc(
          tplRef,
          {
            ...targetTpl,
            isDefault: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        // Save defaultTemplateId on the company's organization document
        const orgRef = doc(db, 'organizations', targetOrgId);
        await setDoc(
          orgRef,
          {
            defaultTemplateId: targetTpl.id,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (isSuperAdmin && refreshAdminDirectory) {
          refreshAdminDirectory();
        }
      }

      showToast(
        `"${targetTpl.name}" is now Default for ${selectedCompanyName}. All print commands will use it!`
      );
    } catch (err) {
      console.error('Error setting default template:', err);
      showToast(err.message || 'Failed to set default template', 'error');
    } finally {
      setSettingDefault(false);
    }
  };

  const handleSwitchTemplate = (id) => {
    setActiveTemplateId(id);
    setSelectedId(null);
    if (isEditingOwnOrg) {
      localStorage.setItem(LOCAL_STORAGE_KEY_ACTIVE_ID, id);
      const target = templates.find((t) => t.id === id);
      if (target) {
        localStorage.setItem('id_studio_active_template', JSON.stringify(target));
      }
    }
  };

  const handleCreateNewTemplate = async (e) => {
    e.preventDefault();
    if (!newTemplateForm.name.trim()) {
      showToast('Template name is required', 'error');
      return;
    }

    const baseTemplate =
      templates.find((t) => t.id === newTemplateForm.cloneFromId) || DEFAULT_TEMPLATE;

    const newId = `tpl-${Date.now()}`;
    const newTemplate = {
      ...baseTemplate,
      id: newId,
      name: newTemplateForm.name.trim(),
      department: newTemplateForm.department.trim() || 'General',
      orientation: newTemplateForm.orientation,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [...templates, newTemplate];
    saveTemplatesState(updated, newId);

    if (isFirebaseConfigured && db && targetOrgId) {
      try {
        const tDoc = doc(db, 'organizations', targetOrgId, 'templates', newId);
        await setDoc(tDoc, {
          ...newTemplate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Firestore template write failed:', err);
      }
    }

    setIsNewModalOpen(false);
    setNewTemplateForm({
      name: '',
      department: '',
      orientation: 'landscape',
      cloneFromId: 'tpl-corporate',
    });
    showToast(`Created new template "${newTemplate.name}"!`);
  };

  const handleDuplicateTemplate = async () => {
    const dupId = `tpl-${Date.now()}`;
    const duplicated = {
      ...activeTemplate,
      id: dupId,
      name: `${activeTemplate.name} (Copy)`,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [...templates, duplicated];
    saveTemplatesState(updated, dupId);

    if (isFirebaseConfigured && db && targetOrgId) {
      try {
        const tDoc = doc(db, 'organizations', targetOrgId, 'templates', dupId);
        await setDoc(tDoc, {
          ...duplicated,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Firestore duplicate write failed:', err);
      }
    }

    showToast(`Duplicated as "${duplicated.name}"!`);
  };

  const handleDeleteTemplate = async () => {
    if (templates.length <= 1) {
      showToast('Cannot delete the only template.', 'error');
      return;
    }

    if (!window.confirm(`Are you sure you want to delete template "${activeTemplate.name}"?`)) {
      return;
    }

    const remaining = templates.filter((t) => t.id !== activeTemplate.id);
    const nextId = remaining[0].id;
    saveTemplatesState(remaining, nextId);

    if (isFirebaseConfigured && db && targetOrgId) {
      try {
        const tDoc = doc(db, 'organizations', targetOrgId, 'templates', activeTemplate.id);
        await deleteDoc(tDoc);
      } catch (err) {
        console.warn('Firestore template delete failed:', err);
      }
    }

    showToast('Template deleted.');
  };

  const handleResetToPresets = () => {
    if (window.confirm('Reset all templates to default standard templates (Corporate, Academic, Medical)?')) {
      saveTemplatesState(DEFAULT_TEMPLATES, DEFAULT_TEMPLATES[0].id);
      setSelectedId(null);
      showToast('Reset to default preset templates.');
    }
  };

  const handleOrientationToggle = () => {
    const newOrientation = activeTemplate.orientation === 'portrait' ? 'landscape' : 'portrait';
    const updated = templates.map((t) =>
      t.id === activeTemplate.id ? { ...t, orientation: newOrientation } : t
    );
    saveTemplatesState(updated, activeTemplate.id);
    setSelectedId(null);
  };

  const activeElements =
    (currentSide === 'front' ? activeTemplate.frontElements : activeTemplate.backElements) || [];

  const handleAddElement = (newElem) => {
    const key = currentSide === 'front' ? 'frontElements' : 'backElements';
    const updated = templates.map((t) => {
      if (t.id === activeTemplate.id) {
        return {
          ...t,
          [key]: [...(t[key] || []), newElem],
        };
      }
      return t;
    });
    saveTemplatesState(updated, activeTemplate.id);
    setSelectedId(newElem.id);
  };

  const handleUpdateElement = (updatedElem) => {
    const key = currentSide === 'front' ? 'frontElements' : 'backElements';
    const updated = templates.map((t) => {
      if (t.id === activeTemplate.id) {
        return {
          ...t,
          [key]: (t[key] || []).map((el) => (el.id === updatedElem.id ? updatedElem : el)),
        };
      }
      return t;
    });
    saveTemplatesState(updated, activeTemplate.id);
  };

  const handleUpdateElements = (newElements) => {
    const key = currentSide === 'front' ? 'frontElements' : 'backElements';
    const updated = templates.map((t) => {
      if (t.id === activeTemplate.id) {
        return {
          ...t,
          [key]: newElements,
        };
      }
      return t;
    });
    saveTemplatesState(updated, activeTemplate.id);
  };

  const handleDeleteElement = (id) => {
    const key = currentSide === 'front' ? 'frontElements' : 'backElements';
    const updated = templates.map((t) => {
      if (t.id === activeTemplate.id) {
        return {
          ...t,
          [key]: (t[key] || []).filter((el) => el.id !== id),
        };
      }
      return t;
    });
    saveTemplatesState(updated, activeTemplate.id);
    if (selectedId === id) setSelectedId(null);
  };

  const handleUpdateBackground = (bg) => {
    const key = currentSide === 'front' ? 'frontBackground' : 'backBackground';
    const updated = templates.map((t) => {
      if (t.id === activeTemplate.id) {
        return {
          ...t,
          [key]: bg,
        };
      }
      return t;
    });
    saveTemplatesState(updated, activeTemplate.id);
  };

  const selectedElement = activeElements.find((el) => el.id === selectedId) || null;
  const currentBackground =
    currentSide === 'front' ? activeTemplate.frontBackground : activeTemplate.backBackground;

  // Keyboard adjustment for the currently selected canvas element
  useEffect(() => {
    if (!selectedId || isNewModalOpen) return;

    const handleKeyDown = (e) => {
      const tag = e.target?.tagName?.toUpperCase();
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        e.target?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }

      const targetElem = activeElements.find((el) => el.id === selectedId);
      if (!targetElem) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (targetElem.locked) return;
        e.preventDefault();
        handleDeleteElement(targetElem.id);
        return;
      }

      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        return;
      }

      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();

      if (targetElem.locked) {
        return;
      }

      const step = e.shiftKey ? 10 : 1;

      if (e.altKey) {
        // Resize Width / Height via Alt + Arrow keys
        let nextW = Math.round(targetElem.width || 100);
        let nextH = Math.round(targetElem.height || 100);
        if (e.key === 'ArrowRight') nextW += step;
        if (e.key === 'ArrowLeft') nextW = Math.max(10, nextW - step);
        if (e.key === 'ArrowDown') nextH += step;
        if (e.key === 'ArrowUp') nextH = Math.max(2, nextH - step);
        handleUpdateElement({ ...targetElem, width: nextW, height: nextH });
      } else {
        // Move X / Y via Arrow keys
        let nextX = Math.round(targetElem.x || 0);
        let nextY = Math.round(targetElem.y || 0);
        if (e.key === 'ArrowRight') nextX += step;
        if (e.key === 'ArrowLeft') nextX -= step;
        if (e.key === 'ArrowDown') nextY += step;
        if (e.key === 'ArrowUp') nextY -= step;
        handleUpdateElement({ ...targetElem, x: nextX, y: nextY });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, activeElements, isNewModalOpen, activeTemplate.id, currentSide]);

  if (!isSuperAdmin && organization?.designerEnabled === false) {
    return (
      <div className="h-[calc(100vh-4rem)] bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center shadow-lg shadow-amber-500/10">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-100">Card Designer Locked</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Card Designer access has been disabled for <strong className="text-slate-200">{organization?.name || 'your organization'}</strong> by the Super Administrator.
          </p>
          <div className="p-3.5 bg-slate-800/60 rounded-xl border border-slate-700/60 text-[11px] text-slate-400 text-left space-y-1.5">
            <p className="font-semibold text-slate-300">Authorized actions available:</p>
            <p className="flex items-center gap-1.5 text-slate-300">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Enter and manage cardholder data in Data Entry</span>
            </p>
            <p className="flex items-center gap-1.5 text-slate-300">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Import rosters via CSV and crop portraits</span>
            </p>
            <p className="flex items-center gap-1.5 text-slate-300">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Preview sheets & submit jobs to the Print Queue</span>
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/entry"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs transition-colors shadow-lg shadow-indigo-600/20"
            >
              Go to Data Entry
            </Link>
            <Link
              to="/records"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs transition-colors"
            >
              View Records & Print Queue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden">
      {/* Toast Notification */}
      {notification && (
        <div className="absolute top-20 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl text-xs text-slate-100 animate-in fade-in slide-in-from-top-2">
          {notification.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-400" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Designer Sub-Header Bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 sm:px-6 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs">
        {/* Company Selector (Super Admin) & Template Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <div className="flex items-center gap-1.5 bg-purple-950/50 p-1 rounded-xl border border-purple-500/40">
              <Building2 className="w-3.5 h-3.5 text-purple-400 ml-2 shrink-0" />
              <select
                value={targetOrgId || ''}
                onChange={(e) => handleCompanyChange(e.target.value)}
                className="bg-transparent text-purple-100 font-semibold text-xs focus:outline-none pr-2 cursor-pointer max-w-[180px] sm:max-w-[230px]"
                title="Select Company / Organization to manage templates"
              >
                {currentUser?.uid && (
                  <option value={currentUser.uid} className="bg-slate-900 text-slate-100">
                    Super Admin Studio (Default)
                  </option>
                )}
                {(allOrganizations || [])
                  .filter((o) => o.id !== currentUser?.uid && o.id !== 'superadmin-hq')
                  .map((org) => (
                    <option key={org.id} value={org.id} className="bg-slate-900 text-slate-100">
                      {org.name || org.ownerEmail || org.id}
                      {org.defaultTemplateId ? ' ★' : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Template Switcher Dropdown */}
          <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-xl border border-slate-700">
            <Layers className="w-3.5 h-3.5 text-indigo-400 ml-2 shrink-0" />
            <select
              value={activeTemplate.id}
              onChange={(e) => handleSwitchTemplate(e.target.value)}
              disabled={loadingOrgTemplates}
              className="bg-transparent text-slate-100 font-semibold text-xs focus:outline-none pr-2 cursor-pointer max-w-[200px] sm:max-w-xs"
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id} className="bg-slate-800 text-slate-200">
                  {tpl.id === defaultTemplateId ? '★ [DEFAULT] ' : ''}
                  {tpl.name} ({tpl.department || 'All'} - {tpl.orientation})
                </option>
              ))}
            </select>
          </div>

          {/* Make Template Default Button */}
          <button
            type="button"
            onClick={() => handleSetAsDefault(activeTemplate.id)}
            disabled={settingDefault || activeTemplate.id === defaultTemplateId}
            title={
              activeTemplate.id === defaultTemplateId
                ? `Currently the Default template for ${selectedCompanyName}`
                : `Set "${activeTemplate.name}" as Default template for all prints`
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold transition-all ${
              activeTemplate.id === defaultTemplateId
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 cursor-default'
                : 'bg-slate-800 hover:bg-amber-500/20 text-slate-200 hover:text-amber-300 border-slate-700 hover:border-amber-500/40'
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                activeTemplate.id === defaultTemplateId
                  ? 'text-amber-400 fill-amber-400'
                  : 'text-amber-400'
              }`}
            />
            <span>
              {settingDefault
                ? 'Setting...'
                : activeTemplate.id === defaultTemplateId
                ? 'Default Template'
                : 'Make Default'}
            </span>
          </button>

          <button
            onClick={() => setIsNewModalOpen(true)}
            title="Create New Template for a Department"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Template</span>
          </button>

          <button
            onClick={handleDuplicateTemplate}
            title="Duplicate Current Template"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {templates.length > 1 && (
            <button
              onClick={handleDeleteTemplate}
              title="Delete Current Template"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-red-400 border border-slate-700 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="hidden sm:block h-4 w-px bg-slate-800 mx-1" />

          {/* Department Tag input for active template */}
          <div className="flex items-center gap-1.5 text-slate-400 bg-slate-800/60 px-2.5 py-1 rounded-lg border border-slate-700">
            <Building className="w-3 h-3 text-slate-500" />
            <input
              type="text"
              placeholder="Assigned Dept..."
              value={activeTemplate.department || ''}
              onChange={(e) => {
                const val = e.target.value;
                const updated = templates.map((t) =>
                  t.id === activeTemplate.id ? { ...t, department: val } : t
                );
                saveTemplatesState(updated, activeTemplate.id);
              }}
              className="bg-transparent border-none text-slate-200 text-[11px] focus:outline-none w-28"
            />
          </div>

          <button
            onClick={handleOrientationToggle}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono text-[11px]"
            title="Switch Landscape / Portrait"
          >
            {activeTemplate.orientation === 'portrait' ? 'Portrait (CR80)' : 'Landscape (CR80)'}
          </button>
        </div>

        {/* Front / Back Side Switcher */}
        <div className="flex items-center bg-slate-800/80 p-1 rounded-xl border border-slate-700">
          <button
            onClick={() => {
              setCurrentSide('front');
              setSelectedId(null);
            }}
            className={`px-4 py-1 rounded-lg font-medium transition-colors ${
              currentSide === 'front'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Front Side
          </button>
          <button
            onClick={() => {
              setCurrentSide('back');
              setSelectedId(null);
            }}
            className={`px-4 py-1 rounded-lg font-medium transition-colors ${
              currentSide === 'back'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Back Side
          </button>
        </div>

        {/* Guides Toggles & Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSafeGuides((v) => !v)}
            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 ${
              showSafeGuides
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'text-slate-500 border-slate-800'
            }`}
            title="Toggle 2mm Safe Margin Guide"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="text-[10px]">Safe Zone</span>
          </button>

          <button
            onClick={() => setShowBleedGuides((v) => !v)}
            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 ${
              showBleedGuides
                ? 'bg-red-500/10 text-red-400 border-red-500/30'
                : 'text-slate-500 border-slate-800'
            }`}
            title="Toggle 1.5mm Bleed Margin Guide"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="text-[10px]">Bleed</span>
          </button>

          <div className="h-4 w-px bg-slate-800 mx-1" />

          <button
            onClick={handleResetToPresets}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
            title="Reset All Templates to Presets"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-md shadow-indigo-600/30 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Template'}</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <ElementToolbar
        onAddElement={handleAddElement}
        orientation={activeTemplate.orientation}
      />

      {/* Mobile Panel Switcher (< xl) */}
      <div className="xl:hidden bg-slate-900 border-b border-slate-800 px-3 py-1.5 flex items-center justify-around text-xs shrink-0">
        <button
          type="button"
          onClick={() => setMobileDesignerTab('canvas')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
            mobileDesignerTab === 'canvas'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Canvas View</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDesignerTab('layers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
            mobileDesignerTab === 'layers'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Layers ({activeElements.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDesignerTab('properties')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
            mobileDesignerTab === 'properties'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Inspector</span>
          {selectedId && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />}
        </button>
      </div>

      {/* Main Designer Canvas & Panels */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Layer Panel (Left) */}
        <div className={`${mobileDesignerTab === 'layers' ? 'block w-full' : 'hidden'} xl:block shrink-0`}>
          <LayerPanel
            elements={activeElements}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onUpdateElements={handleUpdateElements}
            onDeleteElement={handleDeleteElement}
          />
        </div>

        {/* Konva 300 DPI Canvas (Center) */}
        <div className={`flex-1 ${mobileDesignerTab === 'canvas' ? 'flex' : 'hidden'} xl:flex overflow-hidden`}>
          <CardCanvas
            template={activeTemplate}
            currentSide={currentSide}
            selectedId={selectedId}
            onSelectId={setSelectedId}
            onUpdateElement={handleUpdateElement}
            showSafeGuides={showSafeGuides}
            showBleedGuides={showBleedGuides}
            companyName={selectedCompanyName}
            companyObj={selectedCompanyObj}
          />
        </div>

        {/* Property Inspector (Right) */}
        <div className={`${mobileDesignerTab === 'properties' ? 'block w-full' : 'hidden'} xl:block shrink-0`}>
          <PropertyInspector
            selectedElement={selectedElement}
            onUpdateElement={handleUpdateElement}
            background={currentBackground}
            onUpdateBackground={handleUpdateBackground}
            companyObj={selectedCompanyObj}
          />
        </div>
      </div>

      {/* New Template Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col text-xs">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>Create Department Card Template</span>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewTemplate} className="p-5 space-y-3.5">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Template Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Science Faculty Staff ID"
                  value={newTemplateForm.name}
                  onChange={(e) =>
                    setNewTemplateForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Department / Target Group
                </label>
                <input
                  type="text"
                  placeholder="e.g. Science & Technology"
                  value={newTemplateForm.department}
                  onChange={(e) =>
                    setNewTemplateForm((prev) => ({ ...prev, department: e.target.value }))
                  }
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Orientation</label>
                  <select
                    value={newTemplateForm.orientation}
                    onChange={(e) =>
                      setNewTemplateForm((prev) => ({ ...prev, orientation: e.target.value }))
                    }
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200"
                  >
                    <option value="landscape">Landscape (85.6 × 53.98mm)</option>
                    <option value="portrait">Portrait (53.98 × 85.6mm)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Base Layout</label>
                  <select
                    value={newTemplateForm.cloneFromId}
                    onChange={(e) =>
                      setNewTemplateForm((prev) => ({ ...prev, cloneFromId: e.target.value }))
                    }
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30"
                >
                  Create Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
