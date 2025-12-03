import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor to attach JWT token
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Auth APIs
export const auth = {
  signup: (data: { email: string; password: string; name: string }) =>
    api.post('/auth/signup', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
};

// User APIs
export const user = {
  getProfile: () => api.get('/user/profile'),
  updateProfile: (data: Record<string, unknown>) => api.patch('/user/profile', data),
  uploadResume: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/user/resume', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getApplicationProfile: () => api.get('/user/application-profile'),
  updateApplicationProfile: (data: Record<string, unknown>) =>
    api.patch('/user/application-profile', data),
};

// Job APIs
export const jobs = {
  getJobs: (limit = 20) => api.get(`/jobs?limit=${limit}`),
  swipe: (jobId: string, direction: 'LEFT' | 'RIGHT') =>
    api.post('/jobs/swipe', { jobId, direction }),
  getApplications: () => api.get('/jobs/applications'),
  getApplication: (id: string) => api.get(`/jobs/applications/${id}`),
  getApplicationDraft: (id: string) => api.get(`/jobs/applications/${id}/draft`),
  updateDraftFieldValues: (id: string, fieldUpdates: Record<string, string>) =>
    api.patch(`/jobs/applications/${id}/draft`, { fieldUpdates }),
  markApplicationOpened: (id: string) => api.post(`/jobs/applications/${id}/open`),
  markApplicationSubmitted: (id: string) => api.post(`/jobs/applications/${id}/submitted`),
  retryApplication: (id: string) => api.post(`/jobs/applications/${id}/retry`),
};

export default api;
