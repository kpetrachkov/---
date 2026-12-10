const API_URL = import.meta.env.VITE_API_URL || window.location.origin;
export const TOKEN_STORAGE_KEY = 'crosswords-mongo-token';

export function normalizePuzzle(puzzle) {
  const columns = puzzle?.gridSize?.columns ?? puzzle?.gridSize?.cols;

  if (
    !puzzle ||
    typeof puzzle.title !== 'string' ||
    !Number.isInteger(puzzle.gridSize?.rows) ||
    !Number.isInteger(columns)
  ) {
    throw new Error('Сервер вернул головоломку в неизвестном формате.');
  }

  return {
    ...puzzle,
    gridSize: {
      rows: puzzle.gridSize.rows,
      columns,
    },
  };
}

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);

  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Не удалось связаться с сервером приложения. Проверьте, что REST API запущен.');
  }

  if (response.status === 204) return null;

  const responseBody = await response.json().catch(() => null);
  if (!response.ok) {
    const details = Array.isArray(responseBody?.details)
      ? `: ${responseBody.details.join('; ')}`
      : '';
    const error = new Error(
      `${responseBody?.error || response.statusText || 'Ошибка запроса'}${details}`,
    );
    error.status = response.status;
    throw error;
  }

  return responseBody;
}

export async function fetchPuzzles({ signal } = {}) {
  const result = await request('/puzzles', { signal });
  if (!Array.isArray(result?.data)) {
    throw new Error('Сервер вернул список головоломок в неизвестном формате.');
  }
  return result.data.map(normalizePuzzle);
}

export function addPuzzle(puzzle) {
  return request('/puzzles', { method: 'POST', body: puzzle });
}

export function generatePuzzle(puzzle) {
  return request('/puzzles/generate', { method: 'POST', body: puzzle });
}

export function fetchGeneratorTopics() {
  return request('/puzzles/generator/topics');
}

export function generateTopicEntries(options) {
  return request('/puzzles/generator/entries', { method: 'POST', body: options });
}

export function fetchPuzzle(id, { edit = false } = {}) {
  const query = edit ? '?mode=edit' : '';
  return request(`/puzzles/${encodeURIComponent(id)}${query}`);
}

export function regeneratePuzzle(id, puzzle) {
  return request(`/puzzles/${encodeURIComponent(id)}/regenerate`, {
    method: 'PUT',
    body: puzzle,
  });
}

export function fetchPuzzleProgress(id) {
  return request(`/puzzles/${encodeURIComponent(id)}/progress`);
}

export function savePuzzleProgressDraft(id, draftCells) {
  return request(`/puzzles/${encodeURIComponent(id)}/progress`, {
    method: 'PUT',
    body: { draftCells },
  });
}

export function submitPuzzleAnswer(id, answer) {
  return request(`/puzzles/${encodeURIComponent(id)}/answers`, {
    method: 'POST',
    body: answer,
  });
}

export function editPuzzle(id, puzzle) {
  return request(`/puzzles/${id}`, { method: 'PUT', body: puzzle });
}

export function removePuzzle(id) {
  return request(`/puzzles/${id}`, { method: 'DELETE' });
}

export function registerAccount(credentials) {
  return request('/auth/register', { method: 'POST', body: credentials });
}

export function loginAccount(credentials) {
  return request('/auth/login', { method: 'POST', body: credentials });
}

export function fetchProfile() {
  return request('/profile');
}

export function updateProfile(profile) {
  return request('/profile', { method: 'PATCH', body: profile });
}

export async function fetchAdminUsers() {
  return request('/admin/users');
}

export async function setAdminUserActive(id, isActive) {
  return request(`/admin/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { isActive },
  });
}

export async function fetchAdminPuzzles(status = 'all') {
  const result = await request(`/admin/puzzles?status=${encodeURIComponent(status)}`);
  if (!Array.isArray(result?.data)) {
    throw new Error('Сервер вернул список для модерации в неизвестном формате.');
  }
  return { ...result, data: result.data.map(normalizePuzzle) };
}

export function reviewAdminPuzzle(id, decision, note = '') {
  return request(`/admin/puzzles/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    body: { decision, note },
  });
}
