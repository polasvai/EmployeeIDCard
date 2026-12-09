import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
} from '../config/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { DEFAULT_TEMPLATE, DEFAULT_TEMPLATES } from '../constants/printSpecs';

export const SUPERADMIN_EMAIL = 'superadmin@idcard.bd';
export const SUPERADMIN_PASSWORD = 'Polas76527*';

const AuthContext = createContext(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

const LOCAL_STORAGE_KEY_USER = 'id_studio_auth_user';
const LOCAL_STORAGE_KEY_ORG = 'id_studio_auth_org';
const LOCAL_STORAGE_KEY_ALL_ORGS = 'id_studio_all_orgs';
const LOCAL_STORAGE_KEY_USERS_REGISTRY = 'id_studio_users_registry';

const INITIAL_MOCK_ORGS = [
  {
    id: 'superadmin-hq',
    name: 'Super Admin Production HQ',
    ownerUid: 'superadmin-master',
    ownerEmail: SUPERADMIN_EMAIL,
    designerEnabled: true,
    recordsCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-org-owner',
    name: 'Acme Global Academy',
    ownerUid: 'demo-org-owner',
    ownerEmail: 'admin@acmeacademy.edu.bd',
    designerEnabled: true,
    recordsCount: 4,
    createdAt: '2026-01-15T08:00:00.000Z',
  },
  {
    id: 'org-health-01',
    name: 'Central Specialized Hospital',
    ownerUid: 'user-health-01',
    ownerEmail: 'admin@centralhospital.org',
    designerEnabled: true,
    recordsCount: 18,
    createdAt: '2026-02-10T10:30:00.000Z',
  },
  {
    id: 'org-edu-02',
    name: 'Model College & University',
    ownerUid: 'user-edu-02',
    ownerEmail: 'registrar@modelcollege.edu.bd',
    designerEnabled: false,
    recordsCount: 120,
    createdAt: '2026-03-01T12:00:00.000Z',
  },
];

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [allOrganizations, setAllOrganizations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  // Convert Firestore Timestamp / ISO string / Date to ISO string or timestamp for sorting/display
  const normalizeDateValue = (val) => {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val?.toDate === 'function') return val.toDate().toISOString();
    if (typeof val?.seconds === 'number') return new Date(val.seconds * 1000).toISOString();
    if (val instanceof Date) return val.toISOString();
    return null;
  };

  // Fetch ALL registered Organizations & Users from Firestore for Super Admin
  const refreshAdminDirectory = async () => {
    if (!isFirebaseConfigured || !db) return;

    setDirectoryLoading(true);
    try {
      // 1. Fetch all organizations from Firestore
      const orgsSnap = await getDocs(collection(db, 'organizations'));
      const ownerProfilesFromOrgs = [];

      const orgsList = await Promise.all(
        orgsSnap.docs.map(async (orgDoc) => {
          const baseData = orgDoc.data() || {};
          let companyData = {};
          let ownerProfileData = null;

          try {
            const [companySnap, ownerSnap] = await Promise.all([
              getDoc(doc(db, 'organizations', orgDoc.id, 'settings', 'companyInfo')).catch(() => null),
              getDoc(doc(db, 'organizations', orgDoc.id, 'settings', 'ownerProfile')).catch(() => null),
            ]);
            if (companySnap && companySnap.exists()) {
              companyData = companySnap.data() || {};
            }
            if (ownerSnap && ownerSnap.exists()) {
              ownerProfileData = ownerSnap.data() || null;
            }
          } catch (subErr) {
            console.warn(`Subcollection read notice for org ${orgDoc.id}:`, subErr);
          }

          const mergedOrg = {
            ...companyData,
            ...baseData,
            id: orgDoc.id,
            name: baseData.name || companyData.name || 'Unnamed Organization',
            ownerUid: baseData.ownerUid || ownerProfileData?.uid || orgDoc.id,
            ownerEmail: baseData.ownerEmail || ownerProfileData?.email || companyData.email || '',
            ownerName: baseData.ownerName || ownerProfileData?.displayName || '',
            createdAt: normalizeDateValue(baseData.createdAt) || normalizeDateValue(companyData.createdAt),
            updatedAt: normalizeDateValue(baseData.updatedAt) || normalizeDateValue(companyData.updatedAt),
            lastLoginAt: normalizeDateValue(baseData.lastLoginAt) || normalizeDateValue(ownerProfileData?.lastLoginAt),
          };

          if (ownerProfileData) {
            ownerProfilesFromOrgs.push({
              ...ownerProfileData,
              uid: ownerProfileData.uid || mergedOrg.ownerUid || orgDoc.id,
              orgId: orgDoc.id,
              orgName: mergedOrg.name,
              createdAt: normalizeDateValue(ownerProfileData.createdAt) || mergedOrg.createdAt,
              lastLoginAt: normalizeDateValue(ownerProfileData.lastLoginAt) || mergedOrg.lastLoginAt,
            });
          }

          return mergedOrg;
        })
      );

      // Sort organizations newest first
      orgsList.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });

      setAllOrganizations(orgsList);

      // 2. Fetch all registered users from /users collection (best effort, merged with org owners)
      const userMap = new Map();

      const upsertUser = (u) => {
        if (!u) return;
        const key = (u.uid || u.email || '').toLowerCase();
        if (!key) return;
        const existing = userMap.get(key) || {};
        userMap.set(key, {
          ...existing,
          ...u,
          createdAt: normalizeDateValue(u.createdAt) || existing.createdAt || null,
          lastLoginAt: normalizeDateValue(u.lastLoginAt) || existing.lastLoginAt || null,
        });
      };

      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        usersSnap.docs.forEach((uDoc) => {
          const data = uDoc.data() || {};
          upsertUser({
            ...data,
            uid: data.uid || uDoc.id,
            source: 'users_collection',
          });
        });
      } catch (usersErr) {
        console.warn('Firestore /users collection read skipped/denied (falling back to org owner records):', usersErr.message);
      }

      // Merge ownerProfile docs stored inside organizations/{orgId}/settings/ownerProfile
      ownerProfilesFromOrgs.forEach((op) => upsertUser(op));

      // Also derive user entries from organizations docs for accounts created before ownerProfile tracking
      orgsList.forEach((org) => {
        const candidateUid = org.ownerUid || org.id;
        const candidateEmail = org.ownerEmail || org.email || '';
        const existingByUid = candidateUid ? userMap.get(candidateUid.toLowerCase()) : null;
        const existingByEmail = candidateEmail
          ? Array.from(userMap.values()).find(
              (u) => u.email && u.email.toLowerCase() === candidateEmail.toLowerCase()
            )
          : null;

        if (!existingByUid && !existingByEmail) {
          const isSuper = candidateEmail?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();
          upsertUser({
            uid: candidateUid,
            email: candidateEmail || `${candidateUid}@registered.user`,
            displayName: org.ownerName || org.name || 'Organization User',
            role: isSuper ? 'superadmin' : 'user',
            orgId: org.id,
            orgName: org.name,
            photoURL: org.ownerPhotoUrl || null,
            createdAt: org.createdAt,
            lastLoginAt: org.lastLoginAt,
            source: 'organization_record',
          });
        } else {
          const target = existingByUid || existingByEmail;
          if (!target.orgName && org.name) target.orgName = org.name;
          if (!target.orgId && org.id) target.orgId = org.id;
        }
      });

      const mergedUsers = Array.from(userMap.values()).sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });

      setAllUsers(mergedUsers);
    } catch (err) {
      console.error('Failed to load admin directory from Firestore:', err);
    } finally {
      setDirectoryLoading(false);
    }
  };

  // First-time Startup Seeding (Offline / Demo mode ONLY when Firebase is not configured)
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      return;
    }

    // 1. Seed Super Admin & Default Demo Users in registry if first time
    const rawRegistry = localStorage.getItem(LOCAL_STORAGE_KEY_USERS_REGISTRY);
    let registry = [];
    if (rawRegistry) {
      try {
        registry = JSON.parse(rawRegistry);
      } catch (e) {
        registry = [];
      }
    }

    const DEFAULT_SEED_USERS = [
      {
        uid: 'superadmin-master',
        email: SUPERADMIN_EMAIL,
        password: SUPERADMIN_PASSWORD,
        displayName: 'Polas (Super Admin)',
        role: 'superadmin',
        orgId: 'superadmin-hq',
        orgName: 'Super Admin Production HQ',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        uid: 'demo-org-owner',
        email: 'admin@acmeacademy.edu.bd',
        password: 'Password123*',
        displayName: 'Acme Admin',
        role: 'user',
        orgId: 'demo-org-owner',
        orgName: 'Acme Global Academy',
        createdAt: '2026-01-15T08:00:00.000Z',
      },
      {
        uid: 'user-health-01',
        email: 'admin@centralhospital.org',
        password: 'Password123*',
        displayName: 'Dr. Rafiqul Islam (Hospital HR)',
        role: 'user',
        orgId: 'org-health-01',
        orgName: 'Central Specialized Hospital',
        createdAt: '2026-02-10T10:30:00.000Z',
      },
      {
        uid: 'user-edu-02',
        email: 'registrar@modelcollege.edu.bd',
        password: 'Password123*',
        displayName: 'Registrar Office',
        role: 'user',
        orgId: 'org-edu-02',
        orgName: 'Model College & University',
        createdAt: '2026-03-01T12:00:00.000Z',
      },
    ];

    DEFAULT_SEED_USERS.forEach((seed) => {
      if (!registry.some((u) => u.email.toLowerCase() === seed.email.toLowerCase())) {
        registry.push(seed);
      }
    });

    setAllUsers(registry);
    localStorage.setItem(LOCAL_STORAGE_KEY_USERS_REGISTRY, JSON.stringify(registry));

    // 2. Seed default organizations if not present
    const savedOrgs = localStorage.getItem(LOCAL_STORAGE_KEY_ALL_ORGS);
    if (savedOrgs) {
      try {
        setAllOrganizations(JSON.parse(savedOrgs));
      } catch (e) {
        setAllOrganizations(INITIAL_MOCK_ORGS);
      }
    } else {
      setAllOrganizations(INITIAL_MOCK_ORGS);
      localStorage.setItem(LOCAL_STORAGE_KEY_ALL_ORGS, JSON.stringify(INITIAL_MOCK_ORGS));
    }
  }, []);

  // Sync user profile to /users/{uid} and /organizations/{uid}/settings/ownerProfile
  const syncUserProfileInFirestore = async (user, orgData, provider = 'password') => {
    if (!isFirebaseConfigured || !db || !user?.uid || user.uid === 'superadmin-master') return;

    const isSuper =
      user.role === 'superadmin' || user.email?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();

    const safePhotoUrl =
      typeof user.photoURL === 'string' && /^https?:\/\//i.test(user.photoURL)
        ? user.photoURL
        : null;

    const profilePayload = {
      uid: user.uid,
      email: user.email || '',
      displayName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
      photoURL: safePhotoUrl,
      role: isSuper ? 'superadmin' : 'user',
      orgId: orgData?.id || user.uid,
      orgName: (orgData?.name || '').slice(0, 200),
      provider: (provider || user.providerData?.[0]?.providerId || 'password').slice(0, 64),
      isActive: true,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // 1. Write inside organizations/{uid}/settings/ownerProfile (already covered by org rules)
    if (!isSuper) {
      try {
        await setDoc(doc(db, 'organizations', user.uid, 'settings', 'ownerProfile'), profilePayload, {
          merge: true,
        });
      } catch (e) {
        console.warn('OwnerProfile sync notice:', e.message);
      }
    }

    // 2. Write to top-level /users/{uid} collection
    try {
      const userRef = doc(db, 'users', user.uid);
      const existingSnap = await getDoc(userRef);
      if (existingSnap.exists()) {
        await setDoc(userRef, profilePayload, { merge: true });
      } else {
        await setDoc(userRef, {
          ...profilePayload,
          createdAt: serverTimestamp(),
        });
      }
    } catch (e) {
      console.warn('/users collection sync notice:', e.message);
    }
  };

  // Ensure organization profile & starter templates are loaded
  const ensureOrganizationInitialized = async (user, options = {}) => {
    const isSuper =
      user.role === 'superadmin' || user.email?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();

    if (isSuper) {
      let adminOrg = {
        id: 'superadmin-hq',
        name: 'Super Admin Production HQ',
        ownerUid: user.uid,
        ownerEmail: user.email,
        designerEnabled: true,
      };
      if (isFirebaseConfigured && db && user.uid && user.uid !== 'superadmin-master') {
        try {
          const [orgSnap, companySnap] = await Promise.all([
            getDoc(doc(db, 'organizations', user.uid)).catch(() => null),
            getDoc(doc(db, 'organizations', user.uid, 'settings', 'companyInfo')).catch(() => null),
          ]);
          const companyData = companySnap?.exists() ? companySnap.data() || {} : {};
          const orgData = orgSnap?.exists() ? orgSnap.data() || {} : {};
          adminOrg = {
            ...companyData,
            ...orgData,
            ...adminOrg,
            name: orgData.name || companyData.name || adminOrg.name,
            logoUrl: orgData.logoUrl || companyData.logoUrl || '',
            signatorySignatureUrl:
              orgData.signatorySignatureUrl || companyData.signatorySignatureUrl || '',
            signatoryName: orgData.signatoryName || companyData.signatoryName || '',
            signatoryTitle: orgData.signatoryTitle || companyData.signatoryTitle || '',
          };
        } catch (e) {}
      }
      setOrganization(adminOrg);
      await syncUserProfileInFirestore(user, adminOrg, options.authProvider);
      await refreshAdminDirectory();
      return adminOrg;
    }

    if (!isFirebaseConfigured || !db) {
      const storedOrg = localStorage.getItem(LOCAL_STORAGE_KEY_ORG);
      if (storedOrg) {
        try {
          const parsed = JSON.parse(storedOrg);
          setOrganization(parsed);
          return parsed;
        } catch (e) {}
      }
      const defaultOrg = {
        id: user.uid,
        name:
          options.explicitOrgName ||
          (user.displayName ? `${user.displayName}'s Organization` : 'My Organization'),
        ownerUid: user.uid,
        ownerEmail: user.email || '',
        designerEnabled: true,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(LOCAL_STORAGE_KEY_ORG, JSON.stringify(defaultOrg));
      setOrganization(defaultOrg);
      return defaultOrg;
    }

    try {
      const orgRef = doc(db, 'organizations', user.uid);
      const orgSnap = await getDoc(orgRef);

      if (orgSnap.exists()) {
        const existingData = orgSnap.data() || {};
        let companyData = {};
        try {
          const companySnap = await getDoc(
            doc(db, 'organizations', user.uid, 'settings', 'companyInfo')
          ).catch(() => null);
          if (companySnap?.exists()) {
            companyData = companySnap.data() || {};
          }
        } catch (e) {}
        // Keep owner metadata fresh on login
        const ownerPatch = {
          ownerUid: user.uid,
          ownerEmail: user.email || existingData.ownerEmail || '',
          ownerName: user.displayName || existingData.ownerName || '',
          ownerPhotoUrl: user.photoURL || existingData.ownerPhotoUrl || null,
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(orgRef, ownerPatch, { merge: true }).catch(() => {});

        const orgData = {
          id: orgSnap.id,
          ...companyData,
          ...existingData,
          ...ownerPatch,
        };
        setOrganization(orgData);
        await syncUserProfileInFirestore(user, orgData, options.authProvider);
        return orgData;
      } else {
        const initialOrg = {
          name:
            options.explicitOrgName ||
            (user.displayName ? `${user.displayName}'s Organization` : 'My Organization'),
          ownerUid: user.uid,
          ownerEmail: user.email || '',
          ownerName: user.displayName || user.email?.split('@')[0] || '',
          ownerPhotoUrl: user.photoURL || null,
          designerEnabled: true,
          logoUrl: null,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(orgRef, initialOrg);

        // Provision default starter template
        const templatesCol = collection(db, 'organizations', user.uid, 'templates');
        const starterTemplateRef = doc(templatesCol, 'default');
        await setDoc(starterTemplateRef, {
          ...DEFAULT_TEMPLATE,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const orgData = { id: user.uid, ...initialOrg };
        setOrganization(orgData);
        await syncUserProfileInFirestore(user, orgData, options.authProvider);
        return orgData;
      }
    } catch (err) {
      console.warn('Organization init error, using local fallback:', err);
      const fallbackOrg = {
        id: user.uid,
        name: options.explicitOrgName || 'My Organization',
        ownerUid: user.uid,
        ownerEmail: user.email || '',
        designerEnabled: true,
      };
      setOrganization(fallbackOrg);
      return fallbackOrg;
    }
  };

  // Restore authenticated session on mount
  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (user) {
          const isSuper = user.email?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();
          const userWithRole = {
            ...user,
            role: isSuper ? 'superadmin' : 'user',
            displayName: isSuper ? 'Polas (Super Admin)' : user.displayName || user.email?.split('@')[0],
          };
          setCurrentUser(userWithRole);
          await ensureOrganizationInitialized(userWithRole);
        } else {
          setCurrentUser(null);
          setOrganization(null);
        }
        setLoading(false);
      });
      return unsubscribe;
    } else {
      const savedUser = localStorage.getItem(LOCAL_STORAGE_KEY_USER);
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          setCurrentUser(parsed);
          ensureOrganizationInitialized(parsed);
        } catch (e) {
          localStorage.removeItem(LOCAL_STORAGE_KEY_USER);
        }
      }
      setLoading(false);
    }
  }, []);

  /**
   * Authenticate with email & password
   */
  const loginWithEmail = async (rawEmail, password) => {
    const email = rawEmail.trim().toLowerCase();

    // 1. SUPER ADMIN AUTHENTICATION
    if (email === SUPERADMIN_EMAIL.toLowerCase()) {
      if (password !== SUPERADMIN_PASSWORD) {
        throw new Error('Incorrect password for Super Administrator.');
      }

      let firebaseUid = 'superadmin-master';
      // If Firebase is configured, ensure account exists in Firebase Auth
      if (isFirebaseConfigured && auth) {
        try {
          const cred = await signInWithEmailAndPassword(auth, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD);
          firebaseUid = cred.user.uid;
        } catch (firebaseErr) {
          if (
            firebaseErr.code === 'auth/user-not-found' ||
            firebaseErr.code === 'auth/invalid-credential'
          ) {
            try {
              const cred = await createUserWithEmailAndPassword(
                auth,
                SUPERADMIN_EMAIL,
                SUPERADMIN_PASSWORD
              );
              await updateProfile(cred.user, { displayName: 'Polas (Super Admin)' });
              firebaseUid = cred.user.uid;
            } catch (createErr) {
              console.warn('Firebase Super Admin auto-provision notice:', createErr.message);
            }
          }
        }
      }

      const superUser = {
        uid: firebaseUid,
        email: SUPERADMIN_EMAIL,
        displayName: 'Polas (Super Admin)',
        role: 'superadmin',
      };

      localStorage.setItem(LOCAL_STORAGE_KEY_USER, JSON.stringify(superUser));
      setCurrentUser(superUser);
      await ensureOrganizationInitialized(superUser, { authProvider: 'password' });
      return superUser;
    }

    // 2. REGULAR ORGANIZATION USER AUTHENTICATION
    if (isFirebaseConfigured && auth) {
      const res = await signInWithEmailAndPassword(auth, email, password);
      const userWithRole = {
        uid: res.user.uid,
        email: res.user.email,
        displayName: res.user.displayName || email.split('@')[0],
        role: 'user',
      };
      setCurrentUser(userWithRole);
      await ensureOrganizationInitialized(userWithRole, { authProvider: 'password' });
      return userWithRole;
    } else {
      // Local Registry Lookup
      const rawRegistry = localStorage.getItem(LOCAL_STORAGE_KEY_USERS_REGISTRY);
      let registry = [];
      if (rawRegistry) {
        try {
          registry = JSON.parse(rawRegistry);
        } catch (e) {}
      }

      const found = registry.find((u) => u.email.toLowerCase() === email);
      if (!found) {
        throw new Error('No account found with this email. Please click "Create Account".');
      }

      if (found.password !== password) {
        throw new Error('Invalid email or password.');
      }

      const activeUser = {
        uid: found.uid,
        email: found.email,
        displayName: found.displayName || email.split('@')[0],
        role: found.role || 'user',
      };

      localStorage.setItem(LOCAL_STORAGE_KEY_USER, JSON.stringify(activeUser));
      setCurrentUser(activeUser);
      await ensureOrganizationInitialized(activeUser);
      return activeUser;
    }
  };

  /**
   * Register a new organization user
   */
  const registerWithEmail = async (rawEmail, password, orgName = '') => {
    const email = rawEmail.trim().toLowerCase();

    if (email === SUPERADMIN_EMAIL.toLowerCase()) {
      throw new Error('This email is reserved for Super Administrator. Please sign in instead.');
    }

    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    if (isFirebaseConfigured && auth) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (orgName) {
        await updateProfile(cred.user, { displayName: orgName });
      }
      const userObj = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: orgName || email.split('@')[0],
        role: 'user',
      };
      setCurrentUser(userObj);
      await ensureOrganizationInitialized(userObj, {
        explicitOrgName: orgName || undefined,
        authProvider: 'password',
      });
      return userObj;
    } else {
      // Local Registry Registration
      const rawRegistry = localStorage.getItem(LOCAL_STORAGE_KEY_USERS_REGISTRY);
      let registry = [];
      if (rawRegistry) {
        try {
          registry = JSON.parse(rawRegistry);
        } catch (e) {}
      }

      if (registry.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('An account with this email already exists. Please sign in.');
      }

      const newUser = {
        uid: 'user-' + Date.now(),
        email,
        password,
        displayName: orgName || email.split('@')[0],
        role: 'user',
        createdAt: new Date().toISOString(),
      };

      registry.push(newUser);
      setAllUsers(registry);
      localStorage.setItem(LOCAL_STORAGE_KEY_USERS_REGISTRY, JSON.stringify(registry));

      const newOrg = {
        id: newUser.uid,
        name: orgName || 'My Organization',
        ownerUid: newUser.uid,
        ownerEmail: email,
        designerEnabled: true,
        recordsCount: 0,
        createdAt: new Date().toISOString(),
      };

      const updatedOrgs = [newOrg, ...allOrganizations];
      setAllOrganizations(updatedOrgs);
      localStorage.setItem(LOCAL_STORAGE_KEY_ALL_ORGS, JSON.stringify(updatedOrgs));

      localStorage.setItem(LOCAL_STORAGE_KEY_USER, JSON.stringify(newUser));
      setCurrentUser(newUser);
      await ensureOrganizationInitialized(newUser, { explicitOrgName: orgName || undefined });
      return newUser;
    }
  };

  /**
   * Google Sign-In
   */
  const loginWithGoogle = async () => {
    if (isFirebaseConfigured && auth && googleProvider) {
      const res = await signInWithPopup(auth, googleProvider);
      const isSuper = res.user.email?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();
      const userObj = {
        uid: res.user.uid,
        email: res.user.email,
        displayName: res.user.displayName,
        photoURL: res.user.photoURL,
        role: isSuper ? 'superadmin' : 'user',
      };
      setCurrentUser(userObj);
      await ensureOrganizationInitialized(userObj, { authProvider: 'google' });
      return userObj;
    } else {
      throw new Error('Google Sign-In requires active Firebase credentials configured in .env.');
    }
  };

  /**
   * Sign Out
   */
  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    localStorage.removeItem(LOCAL_STORAGE_KEY_USER);
    localStorage.removeItem(LOCAL_STORAGE_KEY_ORG);
    setCurrentUser(null);
    setOrganization(null);
  };

  /**
   * Update organization profile / company branding info
   */
  const updateOrganizationProfile = async (updates) => {
    if (!currentUser || !organization) return;
    const updated = { ...organization, ...updates };
    setOrganization(updated);

    // Update in allOrganizations list
    const orgId = organization.id || currentUser.uid;
    const updatedAll = allOrganizations.map((o) => (o.id === orgId ? { ...o, ...updates } : o));
    setAllOrganizations(updatedAll);
    localStorage.setItem(LOCAL_STORAGE_KEY_ALL_ORGS, JSON.stringify(updatedAll));

    if (isFirebaseConfigured && db) {
      try {
        const orgRef = doc(db, 'organizations', currentUser.uid);
        await setDoc(orgRef, updates, { merge: true });
        const settingsRef = doc(db, 'organizations', currentUser.uid, 'settings', 'companyInfo');
        await setDoc(settingsRef, updates, { merge: true });
      } catch (e) {
        console.warn('Firestore org update failed:', e);
        throw e;
      }
    } else {
      localStorage.setItem(LOCAL_STORAGE_KEY_ORG, JSON.stringify(updated));
    }
    return updated;
  };

  const updateCompanyInfo = updateOrganizationProfile;

  /**
   * Super Admin: Toggle Card Designer access for an organization
   */
  const toggleDesignerForOrg = async (orgId, enabled) => {
    const updated = allOrganizations.map((org) =>
      org.id === orgId ? { ...org, designerEnabled: enabled } : org
    );
    setAllOrganizations(updated);
    localStorage.setItem(LOCAL_STORAGE_KEY_ALL_ORGS, JSON.stringify(updated));

    if (organization?.id === orgId) {
      setOrganization((prev) => ({ ...prev, designerEnabled: enabled }));
      localStorage.setItem(
        LOCAL_STORAGE_KEY_ORG,
        JSON.stringify({ ...organization, designerEnabled: enabled })
      );
    }

    if (isFirebaseConfigured && db) {
      try {
        const orgRef = doc(db, 'organizations', orgId);
        await setDoc(orgRef, { designerEnabled: enabled }, { merge: true });
      } catch (err) {
        console.warn('Failed to update org designer flag in firestore:', err);
      }
    }
  };

  /**
   * Super Admin: Update visible/enabled data entry fields list for a specific organization
   */
  const updateEnabledFieldsForOrg = async (orgId, enabledFields) => {
    const sanitized = Array.isArray(enabledFields) ? Array.from(new Set(enabledFields)) : [];
    const updated = allOrganizations.map((org) =>
      org.id === orgId ? { ...org, enabledFields: sanitized } : org
    );
    setAllOrganizations(updated);
    localStorage.setItem(LOCAL_STORAGE_KEY_ALL_ORGS, JSON.stringify(updated));

    if (organization?.id === orgId) {
      const nextOrg = { ...organization, enabledFields: sanitized };
      setOrganization(nextOrg);
      localStorage.setItem(LOCAL_STORAGE_KEY_ORG, JSON.stringify(nextOrg));
    }

    if (isFirebaseConfigured && db) {
      try {
        const orgRef = doc(db, 'organizations', orgId);
        await setDoc(
          orgRef,
          { enabledFields: sanitized, updatedAt: serverTimestamp() },
          { merge: true }
        );
      } catch (err) {
        console.warn('Failed to update enabledFields in firestore:', err);
        throw err;
      }
    }
  };

  const isSuperAdmin =
    currentUser?.role === 'superadmin' ||
    currentUser?.email?.toLowerCase() === SUPERADMIN_EMAIL.toLowerCase();

  const value = {
    currentUser,
    organization,
    allOrganizations,
    allUsers,
    directoryLoading,
    refreshAdminDirectory,
    isSuperAdmin,
    isFirebaseConfigured,
    loading,
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    logout,
    updateOrganizationProfile,
    updateCompanyInfo,
    toggleDesignerForOrg,
    updateEnabledFieldsForOrg,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
