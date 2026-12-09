/**
 * Storage Service for ID Card Studio
 * Supports:
 * 1. Cloudflare R2 (via Cloudflare Worker / Presigned Endpoint) - Primary Picture Storage
 * 2. Google Firebase Storage - Fallback Cloud Storage
 * 3. Local Base64 Data URL - Client-side fallback
 */

import { storage, isFirebaseConfigured } from '../config/firebase';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';

// Support both standard env names, truncated Cloudflare UI variable names, and same-origin worker fallback
const getWorkerUploadUrl = () => {
  const envUrl =
    import.meta.env.VITE_CLOUDFLARE_WORKER_UPLOAD_URL ||
    import.meta.env.VITE_CLOUDFLARE_WORKE ||
    import.meta.env.VITE_CLOUDFLARE_WORKER_URL;

  if (envUrl && !envUrl.includes('placeholder') && !envUrl.includes('your-worker')) {
    return envUrl;
  }

  // Automatic origin fallback when hosted on Cloudflare Worker / Custom Domain
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    if (host.includes('idcard') || host.includes('workers.dev')) {
      return `${window.location.origin}/upload`;
    }
  }

  return 'https://employeeidcard.srpolas-bd.workers.dev/upload';
};

const getR2PublicUrl = () => {
  const envUrl =
    import.meta.env.VITE_CLOUDFLARE_R2_PUBLIC_URL ||
    import.meta.env.VITE_CLOUDFLARE_R2_PUB ||
    import.meta.env.VITE_CLOUDFLARE_PUBLIC_URL;

  if (envUrl && !envUrl.includes('placeholder') && !envUrl.includes('your-account')) {
    return envUrl;
  }

  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    if (host.includes('idcard') || host.includes('workers.dev')) {
      return window.location.origin;
    }
  }

  return 'https://employeeidcard.srpolas-bd.workers.dev';
};

const CF_WORKER_UPLOAD_URL = getWorkerUploadUrl();
const CF_R2_PUBLIC_URL = getR2PublicUrl();
const CF_UPLOAD_SECRET =
  import.meta.env.VITE_CLOUDFLARE_UPLOAD_SECRET ||
  import.meta.env.VITE_CLOUDFLARE_UPLOAD_S ||
  '';

/**
 * Checks if Cloudflare R2 storage is configured
 */
export const isCloudflareStorageConfigured = Boolean(
  CF_WORKER_UPLOAD_URL &&
  !CF_WORKER_UPLOAD_URL.includes('your-worker') &&
  !CF_WORKER_UPLOAD_URL.includes('placeholder')
);

/**
 * Returns the current active storage provider name
 */
export function getActiveStorageProvider() {
  if (isCloudflareStorageConfigured) return 'Cloudflare R2';
  if (isFirebaseConfigured && storage) return 'Google Firebase Storage';
  return 'Local Client-Side (Base64)';
}

/**
 * Upload a portrait photo to the configured storage backend
 * @param {Blob} blob - Compressed JPEG image blob (300x360px < 40KB)
 * @param {string} dataUrl - Fallback base64 data url
 * @param {string} recordId - Unique ID of the cardholder
 * @param {string} orgId - Organization ID
 * @returns {Promise<{ url: string, provider: string }>}
 */
export async function uploadPortraitPhoto({ blob, dataUrl, recordId = 'temp', orgId = 'default' }) {
  const isPng = blob?.type === 'image/png';
  const ext = isPng ? 'png' : 'jpg';
  const contentType = isPng ? 'image/png' : 'image/jpeg';
  const safeFilename = `${orgId}_${recordId}_${Date.now()}.${ext}`;

  // 1. Cloudflare R2 Storage (Direct or via Cloudflare Worker)
  if (isCloudflareStorageConfigured && blob) {
    try {
      const formData = new FormData();
      formData.append('file', blob, safeFilename);
      formData.append('recordId', recordId);
      formData.append('orgId', orgId);

      const headers = {};
      if (CF_UPLOAD_SECRET) {
        headers['X-Upload-Secret'] = CF_UPLOAD_SECRET;
      }

      const response = await fetch(CF_WORKER_UPLOAD_URL, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Cloudflare upload failed with status ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const photoUrl = data.url || (CF_R2_PUBLIC_URL ? `${CF_R2_PUBLIC_URL}/${safeFilename}` : null);

      if (photoUrl) {
        return {
          url: photoUrl,
          provider: 'Cloudflare R2',
        };
      }
    } catch (err) {
      console.warn('Cloudflare R2 upload error, attempting fallback:', err);
    }
  }

  // 2. Google Firebase Storage
  if (isFirebaseConfigured && storage && blob && recordId) {
    try {
      const photoRef = ref(storage, `organizations/${orgId}/photos/${safeFilename}`);
      await uploadBytes(photoRef, blob, {
        contentType,
        cacheControl: 'public, max-age=31536000',
      });
      const downloadUrl = await getDownloadURL(photoRef);
      return {
        url: downloadUrl,
        provider: 'Google Firebase Storage',
      };
    } catch (err) {
      console.warn('Firebase Storage upload error, falling back to dataUrl:', err);
    }
  }

  // 3. Local Data URL Fallback
  return {
    url: dataUrl,
    provider: 'Local Storage',
  };
}

/**
 * Delete a portrait photo from Cloudflare R2 or Firebase Storage
 * @param {string} photoUrl - Full URL of the photo to delete
 * @returns {Promise<boolean>}
 */
export async function deletePortraitPhoto(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return false;

  // Skip base64 / data: urls (they are only in localStorage/database)
  if (photoUrl.startsWith('data:')) return true;

  // 1. Cloudflare R2 Storage Deletion
  if (isCloudflareStorageConfigured && photoUrl.includes('/photos/')) {
    try {
      const deleteEndpoint = CF_WORKER_UPLOAD_URL
        ? CF_WORKER_UPLOAD_URL.replace(/\/upload\/?$/, '/delete')
        : '/delete';

      const headers = { 'Content-Type': 'application/json' };
      if (CF_UPLOAD_SECRET) {
        headers['X-Upload-Secret'] = CF_UPLOAD_SECRET;
      }

      await fetch(deleteEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ photoUrl }),
      });
      return true;
    } catch (err) {
      console.warn('Cloudflare R2 photo deletion warning:', err);
    }
  }

  // 2. Google Firebase Storage Deletion
  if (isFirebaseConfigured && storage && photoUrl.includes('firebasestorage.app')) {
    try {
      const storageRef = ref(storage, photoUrl);
      await deleteObject(storageRef);
      return true;
    } catch (err) {
      console.warn('Firebase Storage photo deletion warning:', err);
    }
  }

  return true;
}
