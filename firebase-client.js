import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  collection,
  query,
  where,
  limit,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-storage.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

let app = null;
let auth = null;
let db = null;
let storage = null;
let googleProvider = null;
let firebaseConfig = null;
let currentUser = null;
let authReady = false;
let initPromise = null;

function handleFirestoreError(error, operationType, path) {
  const user = auth ? auth.currentUser : null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo:
        user && Array.isArray(user.providerData)
          ? user.providerData.map((p) => ({
              providerId: p.providerId,
              email: p.email,
            }))
          : [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function makeDocId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function isValidMediaUrl(url) {
  return typeof url === 'string' && url.length >= 1 && url.length <= 1000 && /^(https:\/\/|\.\/).+/.test(url);
}

function sanitizeText(val, maxLen, fallback = '') {
  const clean = String(val ?? '').trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

async function ensureUserProfile(user) {
  if (!user || !user.emailVerified || !db) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = sanitizeText(user.displayName || user.email || 'Phụ huynh', 100, 'Phụ huynh');
    const payload = {
      uid: user.uid,
      displayName,
      updatedAt: serverTimestamp(),
    };
    if (user.email) payload.email = sanitizeText(user.email, 254);
    if (user.photoURL) payload.photoURL = sanitizeText(user.photoURL, 500);

    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const prev = snap.data() || {};
      const changed =
        prev.displayName !== payload.displayName ||
        (payload.email && prev.email !== payload.email) ||
        (payload.photoURL && prev.photoURL !== payload.photoURL);
      if (changed) {
        const updateFields = { displayName: payload.displayName, updatedAt: serverTimestamp() };
        if (payload.email) updateFields.email = payload.email;
        if (payload.photoURL) updateFields.photoURL = payload.photoURL;
        await updateDoc(ref, updateFields);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function compressImageToWebP(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxW = 1120;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (blob) {
              resolve({ blob, mimeType: blob.type || 'image/webp', ext: blob.type === 'image/webp' ? 'webp' : 'jpg' });
            } else {
              resolve({ blob: file, mimeType: file.type || 'image/jpeg', ext: 'jpg' });
            }
          },
          'image/webp',
          0.8
        );
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        resolve({ blob: file, mimeType: file.type || 'image/jpeg', ext: 'jpg' });
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objUrl);
      reject(err);
    };
    img.src = objUrl;
  });
}

async function initFirebase(onAuthChange) {
  if (!initPromise) {
    initPromise = (async () => {
      const resp = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
      if (!resp.ok) throw new Error('Không tìm thấy firebase-applet-config.json');
      firebaseConfig = await resp.json();
      app = getApps().length ? getApp() : initializeApp(firebaseConfig);
      db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
      auth = getAuth(app);
      storage = getStorage(app);
      googleProvider = new GoogleAuthProvider();
      testConnection();
      return { app, auth, db, storage, firebaseConfig };
    })();
  }
  await initPromise;

  return new Promise((resolve) => {
    let firstResolved = false;
    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      authReady = true;
      if (user) {
        try {
          await ensureUserProfile(user);
        } catch (err) {
          console.warn('Profile sync warning:', err);
        }
      }
      if (typeof onAuthChange === 'function') {
        onAuthChange({ authReady: true, user, projectId: firebaseConfig.projectId });
      }
      if (!firstResolved) {
        firstResolved = true;
        resolve({ authReady: true, user, projectId: firebaseConfig.projectId });
      }
    });
  });
}

async function signInWithGoogle() {
  if (!auth || !googleProvider) throw new Error('Firebase chưa sẵn sàng');
  return signInWithPopup(auth, googleProvider);
}

async function logOut() {
  if (!auth) return;
  return signOut(auth);
}

async function loadMediaAssets() {
  if (!authReady || !currentUser || !db) return [];
  const path = 'mediaAssets';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', currentUser.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => {
      const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function createMediaAssetRecord({ title, kind, category, url, storagePath = '', mimeType, sizeBytes = 0 }) {
  if (!currentUser || !db) throw new Error('Vui lòng đăng nhập Google trước khi lưu.');
  const cleanTitle = sanitizeText(title, 120);
  const cleanUrl = sanitizeText(url, 1000);
  const cleanKind = kind === 'audio' ? 'audio' : 'image';
  const cleanCategory = ['story', 'animal', 'other'].includes(category) ? category : 'story';
  const cleanMime = sanitizeText(mimeType || (cleanKind === 'audio' ? 'audio/mpeg' : 'image/webp'), 80);
  const cleanSize = Math.max(0, Math.min(52428800, Number(sizeBytes) || 0));

  if (!cleanTitle) throw new Error('Vui lòng nhập tên ảnh hoặc âm thanh.');
  if (!isValidMediaUrl(cleanUrl)) {
    throw new Error('Đường dẫn phải bắt đầu bằng https:// hoặc ./');
  }

  const assetId = makeDocId(cleanKind === 'audio' ? 'aud' : 'img');
  const path = `mediaAssets/${assetId}`;
  const docData = {
    ownerId: currentUser.uid,
    title: cleanTitle,
    kind: cleanKind,
    category: cleanCategory,
    url: cleanUrl,
    mimeType: cleanMime,
    sizeBytes: cleanSize,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (storagePath) {
    docData.storagePath = sanitizeText(storagePath, 300);
  }

  try {
    await setDoc(doc(db, 'mediaAssets', assetId), docData);
    return { id: assetId, ...docData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function uploadMediaFile({ file, title, kind, category }) {
  if (!currentUser || !storage || !db) {
    throw new Error('Vui lòng đăng nhập Google để tải tệp lên Firebase.');
  }
  const cleanKind = kind === 'audio' ? 'audio' : 'image';
  let uploadBlob = file;
  let mimeType = file.type || (cleanKind === 'audio' ? 'audio/mpeg' : 'image/webp');
  let ext = (file.name.split('.').pop() || (cleanKind === 'audio' ? 'mp3' : 'webp')).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);

  if (cleanKind === 'image') {
    const compressed = await compressImageToWebP(file);
    uploadBlob = compressed.blob;
    mimeType = compressed.mimeType;
    ext = compressed.ext;
  }

  if (uploadBlob.size > 20 * 1024 * 1024) {
    throw new Error('Tệp quá lớn (tối đa 20 MB).');
  }

  const fileKey = makeDocId(cleanKind === 'audio' ? 'audio' : 'img');
  const objectPath = `users/${currentUser.uid}/media/${fileKey}.${ext}`;
  const fileRef = storageRef(storage, objectPath);

  let downloadUrl = '';
  try {
    await uploadBytes(fileRef, uploadBlob, { contentType: mimeType });
    downloadUrl = await getDownloadURL(fileRef);
  } catch (err) {
    const consoleUrl = firebaseConfig
      ? `https://console.firebase.google.com/project/${firebaseConfig.projectId}/storage`
      : 'https://console.firebase.google.com';
    const msg =
      'Chưa tải được lên Firebase Storage (có thể Storage chưa được bật trong Firebase Console). ' +
      `Bạn hãy bật Storage tại ${consoleUrl} hoặc dùng mục "Lưu bằng link URL" ngay bên cạnh nhé!`;
    const wrapped = new Error(msg);
    wrapped.storageConsoleUrl = consoleUrl;
    throw wrapped;
  }

  return createMediaAssetRecord({
    title: title || file.name.replace(/\.[^.]+$/, ''),
    kind: cleanKind,
    category,
    url: downloadUrl,
    storagePath: objectPath,
    mimeType,
    sizeBytes: uploadBlob.size,
  });
}

async function deleteMediaAsset(asset) {
  if (!currentUser || !db || !asset || !asset.id) return;
  const path = `mediaAssets/${asset.id}`;
  try {
    await deleteDoc(doc(db, 'mediaAssets', asset.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (asset.storagePath && storage) {
    try {
      await deleteObject(storageRef(storage, asset.storagePath));
    } catch (err) {
      // Ignore storage cleanup errors if already removed
    }
  }
}

async function syncStarterCatalogToFirestore() {
  if (!currentUser || !db) throw new Error('Vui lòng đăng nhập Google trước.');
  const existing = await loadMediaAssets();
  const existingUrls = new Set(existing.map((item) => item.url));

  const starterItems = [
    {
      title: 'Bìa truyện Mèo Mướp Tìm Chiếc Chuông Nhỏ',
      kind: 'image',
      category: 'story',
      url: './src/assets/images/story_cat_0.webp',
      mimeType: 'image/webp',
      sizeBytes: 26600,
    },
    {
      title: 'Bìa truyện Gấu Nhỏ Trồng Hoa Hướng Dương',
      kind: 'image',
      category: 'story',
      url: './src/assets/images/story_bear_0.webp',
      mimeType: 'image/webp',
      sizeBytes: 27600,
    },
    {
      title: 'Bìa truyện Cánh Diều Nhỏ Của Cáo Con',
      kind: 'image',
      category: 'story',
      url: './src/assets/images/story_fox_0.webp',
      mimeType: 'image/webp',
      sizeBytes: 24500,
    },
    {
      title: 'Giọng Miền Tây · Mèo Mướp trang 1',
      kind: 'audio',
      category: 'story',
      url: './audio/s2_cat_0.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 132813,
    },
    {
      title: 'Giọng Miền Tây · Gấu Nhỏ trang 1',
      kind: 'audio',
      category: 'story',
      url: './audio/s2_bear_0.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 129069,
    },
  ];

  let added = 0;
  for (const item of starterItems) {
    if (existingUrls.has(item.url)) continue;
    await createMediaAssetRecord(item);
    added += 1;
  }
  return added;
}

async function loadCloudStories() {
  if (!authReady || !currentUser || !db) return [];
  const storiesPath = 'stories';
  let storyDocs = [];
  try {
    const q = query(
      collection(db, storiesPath),
      where('ownerId', '==', currentUser.uid),
      limit(20)
    );
    const snap = await getDocs(q);
    storyDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, storiesPath);
  }

  const results = [];
  for (const st of storyDocs) {
    const pagesPath = `stories/${st.id}/pages`;
    let pages = [];
    try {
      const pq = query(
        collection(db, 'stories', st.id, 'pages'),
        where('ownerId', '==', currentUser.uid),
        limit(20)
      );
      const psnap = await getDocs(pq);
      pages = psnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.pageOrder || 0) - (b.pageOrder || 0));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, pagesPath);
    }

    results.push({
      id: `cloud_${st.id}`,
      cloudDocId: st.id,
      isCloud: true,
      title: st.title,
      theme: st.theme || 'Truyện trên Firebase',
      durationText: `${Math.max(1, pages.length)} trang · Đám mây`,
      cover: st.coverUrl,
      accentBg: 'from-violet-100 to-amber-50',
      summary: st.summary,
      pages: pages.map((p) => ({
        id: p.id,
        heading: p.heading,
        image: p.imageUrl,
        alt: p.heading,
        audioUrl: p.audioUrl || '',
        text: p.text,
      })),
    });
  }
  return results;
}

async function createCloudStoryWithPage({ title, theme, summary, coverUrl, heading, text, imageUrl, audioUrl }) {
  if (!currentUser || !db) throw new Error('Vui lòng đăng nhập Google trước.');
  const storyId = makeDocId('story');
  const cleanCover = sanitizeText(coverUrl || imageUrl, 1000);
  const cleanPageImg = sanitizeText(imageUrl || coverUrl, 1000);
  const cleanAudio = sanitizeText(audioUrl || '', 1000);

  if (!isValidMediaUrl(cleanCover) || !isValidMediaUrl(cleanPageImg)) {
    throw new Error('URL ảnh phải bắt đầu bằng https:// hoặc ./');
  }
  if (cleanAudio && !isValidMediaUrl(cleanAudio)) {
    throw new Error('URL âm thanh phải bắt đầu bằng https:// hoặc ./');
  }

  const storyPath = `stories/${storyId}`;
  try {
    await setDoc(doc(db, 'stories', storyId), {
      ownerId: currentUser.uid,
      title: sanitizeText(title, 120, 'Truyện mới của bé'),
      theme: sanitizeText(theme, 80, 'Truyện gia đình'),
      summary: sanitizeText(summary, 300, 'Câu chuyện nhỏ lưu trên Firebase dành riêng cho bé.'),
      coverUrl: cleanCover,
      pageCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, storyPath);
  }

  const pageId = makeDocId('page');
  const pagePath = `stories/${storyId}/pages/${pageId}`;
  const pagePayload = {
    ownerId: currentUser.uid,
    storyId,
    pageOrder: 0,
    heading: sanitizeText(heading, 120, 'Trang 1'),
    text: sanitizeText(text, 600, 'Câu chuyện bắt đầu từ đây...'),
    imageUrl: cleanPageImg,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanAudio) pagePayload.audioUrl = cleanAudio;

  try {
    await setDoc(doc(db, 'stories', storyId, 'pages', pageId), pagePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, pagePath);
  }

  return storyId;
}

async function addCloudStoryPage({ storyDocId, pageOrder, heading, text, imageUrl, audioUrl }) {
  if (!currentUser || !db) throw new Error('Vui lòng đăng nhập Google trước.');
  const cleanImg = sanitizeText(imageUrl, 1000);
  const cleanAudio = sanitizeText(audioUrl || '', 1000);
  if (!isValidMediaUrl(cleanImg)) throw new Error('URL ảnh phải bắt đầu bằng https:// hoặc ./');
  if (cleanAudio && !isValidMediaUrl(cleanAudio)) throw new Error('URL âm thanh phải bắt đầu bằng https:// hoặc ./');

  const safeOrder = Math.max(0, Math.min(20, Number(pageOrder) || 0));
  const pageId = makeDocId('page');
  const pagePath = `stories/${storyDocId}/pages/${pageId}`;
  const pagePayload = {
    ownerId: currentUser.uid,
    storyId: storyDocId,
    pageOrder: safeOrder,
    heading: sanitizeText(heading, 120, `Trang ${safeOrder + 1}`),
    text: sanitizeText(text, 600, 'Nội dung trang mới...'),
    imageUrl: cleanImg,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanAudio) pagePayload.audioUrl = cleanAudio;

  try {
    await setDoc(doc(db, 'stories', storyDocId, 'pages', pageId), pagePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, pagePath);
  }

  try {
    await updateDoc(doc(db, 'stories', storyDocId), {
      pageCount: Math.min(20, safeOrder + 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${storyDocId}`);
  }
}

async function deleteCloudStory(storyDocId, pageIds = []) {
  if (!currentUser || !db || !storyDocId) return;
  for (const pid of pageIds) {
    try {
      await deleteDoc(doc(db, 'stories', storyDocId, 'pages', pid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stories/${storyDocId}/pages/${pid}`);
    }
  }
  try {
    await deleteDoc(doc(db, 'stories', storyDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyDocId}`);
  }
}

window.FirebaseMediaHub = {
  OperationType,
  initFirebase,
  signInWithGoogle,
  logOut,
  loadMediaAssets,
  createMediaAssetRecord,
  uploadMediaFile,
  deleteMediaAsset,
  syncStarterCatalogToFirestore,
  loadCloudStories,
  createCloudStoryWithPage,
  addCloudStoryPage,
  deleteCloudStory,
  getProjectId: () => (firebaseConfig ? firebaseConfig.projectId : ''),
  getUser: () => currentUser,
  isReady: () => authReady,
};

window.dispatchEvent(new CustomEvent('firebase-hub-ready'));

