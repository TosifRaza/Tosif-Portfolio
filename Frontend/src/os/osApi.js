// TOSIF OS — private OS API client (all routes require auth)
import { osFetch, getToken, clearSession } from './osAuth.js';
import { apiUrl } from '../utils/api.js';

export const osApi = {
  // Goals → Milestones → Tasks
  goals: {
    list: () => osFetch('/goals'),
    get: (id) => osFetch(`/goals/${id}`),
    create: (data) => osFetch('/goals', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/goals/${id}`, { method: 'DELETE' }),
    recalc: (id) => osFetch(`/goals/${id}/progress`, { method: 'PATCH' }),
  },
  milestones: {
    list: (goalId) => osFetch(`/milestones${goalId ? `?goalId=${goalId}` : ''}`),
    create: (data) => osFetch('/milestones', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/milestones/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/milestones/${id}`, { method: 'DELETE' }),
  },
  tasks: {
    list: (params = '') => osFetch(`/tasks${params}`),
    get: (id) => osFetch(`/tasks/${id}`),
    create: (data) => osFetch('/tasks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    toggle: (id) => osFetch(`/tasks/${id}/complete`, { method: 'PATCH' }),
    remove: (id) => osFetch(`/tasks/${id}`, { method: 'DELETE' }),
  },

  // Daily log
  activities: {
    list: (params = '') => osFetch(`/activities${params}`),
    create: (data) => osFetch('/activities', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/activities/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/activities/${id}`, { method: 'DELETE' }),
  },

  // Time
  time: {
    list: (params = '') => osFetch(`/time${params}`),
    create: (data) => osFetch('/time', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/time/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/time/${id}`, { method: 'DELETE' }),
    start: (data) => osFetch('/time/start', { method: 'POST', body: JSON.stringify(data) }),
    stop: (id) => osFetch(`/time/stop/${id}`, { method: 'POST' }),
    running: () => osFetch('/time/running'),
    summary: (params = '') => osFetch(`/time/summary${params}`),
  },

  // Learning
  learning: {
    list: (params = '') => osFetch(`/learning${params}`),
    create: (data) => osFetch('/learning', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/learning/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/learning/${id}`, { method: 'DELETE' }),
    skills: () => osFetch('/learning/skills'),
    stats: (params = '') => osFetch(`/learning/stats${params}`),
    topics: (skillId) => osFetch(`/learning/topics${skillId ? `?skillId=${skillId}` : ''}`),
    createTopic: (data) => osFetch('/learning/topics', { method: 'POST', body: JSON.stringify(data) }),
    toggleTopic: (id) => osFetch(`/learning/topics/${id}/toggle`, { method: 'PATCH' }),
    removeTopic: (id) => osFetch(`/learning/topics/${id}`, { method: 'DELETE' }),
  },

  // Dashboard & analytics
  dashboard: () => osFetch('/dashboard'),
  analytics: (params = '') => osFetch(`/analytics${params}`),
  plan: () => osFetch('/analytics/plan'),
  updatePlan: (data) => osFetch('/analytics/plan', { method: 'PUT', body: JSON.stringify(data) }),
  trajectories: () => osFetch('/analytics/trajectories'),

  // Products (founder lab)
  products: {
    list: () => osFetch('/products'),
    get: (id) => osFetch(`/products/${id}`),
    create: (data) => osFetch('/products', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/products/${id}`, { method: 'DELETE' }),
  },

  // Skills (shared with public)
  skills: {
    list: () => osFetch('/skills?all=1'),
    update: (id, data) => osFetch(`/skills/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },

  // Habits / journal
  habits: {
    list: () => osFetch('/habits'),
    create: (data) => osFetch('/habits', { method: 'POST', body: JSON.stringify(data) }),
    toggle: (id, date) => osFetch(`/habits/${id}/toggle?date=${date}`, { method: 'PATCH' }),
    remove: (id) => osFetch(`/habits/${id}`, { method: 'DELETE' }),
  },
  journal: {
    list: () => osFetch('/journal'),
    create: (data) => osFetch('/journal', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => osFetch(`/journal/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/journal/${id}`, { method: 'DELETE' }),
  },

  // Documents Vault (strictly private, MongoDB GridFS)
  documents: {
    list: (params = '') => osFetch(`/documents${params}`),
    upload: async (formData) => {
      const token = getToken();
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(apiUrl('/api/documents'), {
        method: 'POST',
        headers,
        body: formData,
      });
      if (res.status === 401) {
        clearSession();
        window.location.href = '/os/login';
        throw new Error('Session expired — please log in again');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Document upload failed' }));
        throw new Error(err.message || 'Document upload failed');
      }
      return res.json();
    },
    update: (id, data) => osFetch(`/documents/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    remove: (id) => osFetch(`/documents/${id}`, { method: 'DELETE' }),
    fetchFile: async (id, { inline = false } = {}) => {
      const token = getToken();
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(apiUrl(`/api/documents/${id}/download${inline ? '?inline=1' : ''}`), {
        headers,
      });
      if (res.status === 401) {
        clearSession();
        window.location.href = '/os/login';
        throw new Error('Session expired — please log in again');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Failed to load document' }));
        throw new Error(err.message || 'Failed to load document');
      }
      return {
        blob: await res.blob(),
        contentType: res.headers.get('content-type') || 'application/octet-stream',
      };
    },
  },

  // Upload
  uploadImage: async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const token = getToken();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl('/api/upload'), {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Image upload failed' }));
      throw new Error(err.message || 'Image upload failed');
    }
    return res.json();
  },

  // Auth
  me: () => osFetch('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    osFetch('/auth/change-password', { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) }),
};
