const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

async function getJson(path) {
  const baseUrl = API_BASE_URL.replace(/\/$/, '');
  const response = await fetch(`${baseUrl}${path}`);
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || `Server returned HTTP ${response.status}`);
  }

  return result;
}

export function getHealth() {
  return getJson('/health');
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
