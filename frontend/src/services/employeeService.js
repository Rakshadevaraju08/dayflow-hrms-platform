import { apiClient } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/**
 * Resolve backend-relative paths (e.g. /uploads/avatars/abc.jpg) against backend origin
 * @param {string|null|undefined} assetUrl
 * @returns {string|null}
 */
export const resolveAssetUrl = (assetUrl) => {
  if (!assetUrl || typeof assetUrl !== 'string') return null;
  const trimmed = assetUrl.trim();
  if (!trimmed) return null;
  if (/^(https?:|blob:|data:)/i.test(trimmed)) return trimmed;
  return `${BACKEND_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

export const employeeService = {
  /**
   * Get the current authenticated employee's profile
   */
  getMyProfile: async () => {
    const response = await apiClient.get('/employees/me');
    return response.data;
  },

  /**
   * Update the current authenticated employee's self-service profile fields
   * @param {Object} data - Allowed profile fields (e.g. phone, address)
   */
  updateMyProfile: async (data) => {
    const response = await apiClient.put('/employees/me', data);
    return response.data;
  },

  /**
   * Get limited-field employee directory
   */
  getDirectory: async () => {
    const response = await apiClient.get('/employees/directory');
    return response.data;
  },

  /**
   * (HR Only) Get employee workforce statistics
   */
  getStats: async () => {
    const response = await apiClient.get('/employees/stats');
    return response.data;
  },

  /**
   * (HR Only) Get paginated, filtered employees list
   * @param {Object} params - { search, department, employmentType, role, status, location, sortBy, sortOrder, page, limit }
   */
  getAllEmployees: async (params = {}) => {
    const response = await apiClient.get('/employees', { params });
    return response.data;
  },

  /**
   * (HR Only) Create a new employee (auto-generates employeeId & temp password)
   * @param {Object} data
   */
  createEmployee: async (data) => {
    const response = await apiClient.post('/employees', data);
    return response.data;
  },

  /**
   * (HR Only) Get a specific employee by User ID
   * @param {string} userId - User ID
   */
  getEmployeeById: async (userId) => {
    const response = await apiClient.get(`/employees/${userId}`);
    return response.data;
  },

  /**
   * (HR Only) Update a specific employee by User ID
   * @param {string} userId - User ID
   * @param {Object} data - Full HR editable profile fields
   */
  updateEmployee: async (userId, data) => {
    const response = await apiClient.put(`/employees/${userId}`, data);
    return response.data;
  },

  /**
   * (HR Only) Activate or deactivate an employee account
   * @param {string} userId - User ID
   * @param {boolean} isActive
   */
  updateEmployeeStatus: async (userId, isActive) => {
    const response = await apiClient.patch(`/employees/${userId}/status`, { isActive });
    return response.data;
  },

  /**
   * Upload or replace the current employee's avatar
   * @param {File} file
   * @param {Function} [onUploadProgress]
   */
  uploadMyAvatar: async (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const response = await apiClient.post('/employees/me/avatar', formData, {
      onUploadProgress,
    });
    return response.data;
  },

  /**
   * Get the current employee's uploaded documents
   */
  getMyDocuments: async () => {
    const response = await apiClient.get('/employees/me/documents');
    return response.data;
  },

  /**
   * Upload a document for the current employee
   * @param {{ file: File, documentType: string }} payload
   * @param {Function} [onUploadProgress]
   */
  uploadMyDocument: async ({ file, documentType }, onUploadProgress) => {
    const formData = new FormData();
    formData.append('documentType', documentType);
    formData.append('file', file);
    const response = await apiClient.post('/employees/me/documents', formData, {
      onUploadProgress,
    });
    return response.data;
  },

  /**
   * Delete an employee-owned document
   * @param {string} docId
   */
  deleteMyDocument: async (docId) => {
    const response = await apiClient.delete(`/employees/me/documents/${docId}`);
    return response.data;
  },

  /**
   * (HR Only) List documents for a specific employee
   * @param {string} userId
   */
  getEmployeeDocuments: async (userId) => {
    const response = await apiClient.get(`/employees/${userId}/documents`);
    return response.data;
  },

  /**
   * (HR Only) Upload a document (including OFFER_LETTER / PAYSLIP) for an employee
   * @param {string} userId
   * @param {{ file: File, documentType: string }} payload
   * @param {Function} [onUploadProgress]
   */
  uploadEmployeeDocument: async (userId, { file, documentType }, onUploadProgress) => {
    const formData = new FormData();
    formData.append('documentType', documentType);
    formData.append('file', file);
    const response = await apiClient.post(`/employees/${userId}/documents`, formData, {
      onUploadProgress,
    });
    return response.data;
  },

  /**
   * (HR Only) Delete any document belonging to an employee
   * @param {string} userId
   * @param {string} docId
   */
  deleteEmployeeDocument: async (userId, docId) => {
    const response = await apiClient.delete(`/employees/${userId}/documents/${docId}`);
    return response.data;
  },

  /**
   * Fetch a protected document file as a Blob (authenticated via JWT)
   * @param {string} docId
   * @param {{ download?: boolean }} [options]
   */
  fetchDocumentBlob: async (docId, { download = false } = {}) => {
    const response = await apiClient.get(`/files/${docId}`, {
      params: download ? { download: '1' } : undefined,
      responseType: 'blob',
    });
    return response.data;
  },
};
