import apiClient from '../api/client';

const SESSION_STORAGE_KEY = 'learnhub-local-session';
const PROFILE_STORAGE_PREFIX = 'learnhub-profile-details-';

function profileStorageKey(userId) {
  return `${PROFILE_STORAGE_PREFIX}${userId}`;
}

export function readLocalProfile(userId) {
  if (!userId) return {};
  try {
    const profile = JSON.parse(window.localStorage.getItem(profileStorageKey(userId)) || '{}');
    return profile && typeof profile === 'object' && !Array.isArray(profile) ? profile : {};
  } catch (error) {
    console.error('Unable to restore the Learn Hub profile:', error);
    return {};
  }
}

export function saveLocalProfile(userId, profile) {
  if (!userId) throw new Error('A signed-in Learn Hub account is required.');
  const savedProfile = { ...profile };
  window.localStorage.setItem(profileStorageKey(userId), JSON.stringify(savedProfile));

  const storedUser = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (storedUser) {
    const user = JSON.parse(storedUser);
    if (user.id === userId) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...user, ...savedProfile }));
    }
  }
  return savedProfile;
}

export function updateLocalSessionUser(userData) {
  const storedUser = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (!storedUser) return;
  const currentUser = JSON.parse(storedUser);
  if (currentUser.id === userData?.id) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...currentUser, ...userData }));
  }
}

function withLocalProfile(user) {
  return user
    ? {
        ...user,
        ...readLocalProfile(user.id),
        role: user.role,
        isVerified: Boolean(user.isVerified),
      }
    : user;
}

function responseUser(response) {
  if (!response?.data?.user?.id) throw new Error('The backend returned an invalid account response.');
  return response.data.user;
}

function getApiErrorMessage(error) {
  return error?.error || error?.message || 'Unable to connect to the Learn Hub backend. Make sure it is running and try again.';
}

export async function createLocalAccount({ name, email, password, role = 'Student' }) {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = name.trim();
  if (!normalizedName || !normalizedEmail || !password) {
    throw new Error('Enter your name, email address, and password.');
  }
  try {
    const response = await apiClient.post('/auth/register', {
      name: normalizedName,
      email: normalizedEmail,
      password,
      role,
    });
    const user = responseUser(response);
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    return user;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export async function signInLocalAccount({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const response = await apiClient.post('/auth/login', {
      email: normalizedEmail,
      password,
    });
    const user = withLocalProfile(responseUser(response));
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    return user;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export async function signInAdminAccount({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const response = await apiClient.post('/auth/admin/login', {
      email: normalizedEmail,
      password,
    });
    const user = responseUser(response);
    if (user.role !== 'Admin') throw new Error('The Admin portal requires an Admin account.');
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    return user;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export async function requestPasswordReset(email) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const response = await apiClient.post('/auth/password/forgot', { email: normalizedEmail });
    return response.data;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export async function resetLocalPassword({ token, password }) {
  try {
    const response = await apiClient.post('/auth/password/reset', { token, password });
    return response.data;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export function restoreLocalSession() {
  try {
    const storedUser = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!storedUser) return null;
    const user = JSON.parse(storedUser);
    if (!user?.id || !user?.email) throw new Error('Saved backend session data is invalid.');
    return withLocalProfile(user);
  } catch (error) {
    console.error('Unable to restore the Learn Hub backend session:', error);
    return null;
  }
}

export async function refreshLocalSession() {
  const response = await apiClient.get('/auth/me');
  const user = withLocalProfile(responseUser(response));
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
  return user;
}

export function clearLocalSession() {
  const hadSession = Boolean(window.localStorage.getItem(SESSION_STORAGE_KEY));
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  if (!hadSession) return;
  void apiClient.post('/auth/logout').catch((error) => {
    console.error('Unable to end the Learn Hub backend session:', error);
  });
}
