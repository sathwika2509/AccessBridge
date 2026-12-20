const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

async function requestJson(path, options = {}) {
  const baseUrl = API_BASE_URL.replace(/\/$/, '');
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    credentials: 'include',
  });
  const result = await response.json();

  if (!response.ok) {
    const error = new Error(result.error || `Server returned HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return result;
}

function getJson(path) {
  return requestJson(path);
}

function postJson(path, body) {
  return requestJson(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function putJson(path, body) {
  return requestJson(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function getHealth() {
  return getJson('/health');
}

export function getCurrentUser() {
  return getJson('/auth/me');
}

export function registerUser(email, password) {
  return postJson('/auth/register', { email, password });
}

export function loginUser(email, password) {
  return postJson('/auth/login', { email, password });
}

export function logoutUser() {
  return postJson('/auth/logout', {});
}

export function getAccessibilityProfile() {
  return getJson('/accessibility-profile');
}

export function updateAccessibilityProfile(preferences) {
  return putJson('/accessibility-profile', preferences);
}

export function getLearningMaterials() {
  return getJson('/learning-materials');
}

export function getLearningMaterial(id) {
  return getJson(`/learning-materials/${encodeURIComponent(id)}`);
}

export function getLearningMaterialExercises(id) {
  return getJson(`/learning-materials/${encodeURIComponent(id)}/exercises`);
}
