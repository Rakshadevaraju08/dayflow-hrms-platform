import { apiClient } from './apiClient';

export const authService = {
  /**
   * Register a new employee account
   * @param {Object} userData - { name, email, password }
   */
  signup: async (userData) => {
    const response = await apiClient.post('/auth/signup', userData);
    return response.data;
  },

  /**
   * Login an existing user
   * @param {Object} credentials - { email, password }
   */
  login: async (credentials) => {
    const response = await apiClient.post('/auth/login', credentials);
    return response.data;
  },

  /**
   * Get the current authenticated user's details
   */
  getMe: async () => {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },

  /**
   * Update current authenticated user's display name
   * @param {Object} payload - { firstName, lastName }
   */
  updateMe: async ({ firstName, lastName }) => {
    const response = await apiClient.put('/auth/me', { firstName, lastName });
    return response.data;
  },

  /**
   * Fetch current user's persisted notification preferences
   */
  getPreferences: async () => {
    const response = await apiClient.get('/auth/preferences');
    return response.data;
  },

  /**
   * Update current user's notification preferences
   */
  updatePreferences: async (preferences) => {
    const response = await apiClient.put('/auth/preferences', preferences);
    return response.data;
  },

  /**
   * Change current authenticated user's password
   * @param {Object} payload - { currentPassword, newPassword }
   */
  changePassword: async (payload) => {
    const response = await apiClient.post('/auth/change-password', payload);
    return response.data;
  },

  /**
   * Verify user email address using verification token
   * @param {string} token
   */
  verifyEmail: async (token) => {
    const response = await apiClient.post('/auth/verify-email', { token });
    return response.data;
  },

  /**
   * Resend verification email for the currently authenticated user
   */
  resendVerification: async () => {
    const response = await apiClient.post('/auth/resend-verification');
    return response.data;
  },

  /**
   * Request a password reset email
   * @param {string} email
   */
  forgotPassword: async (email) => {
    const response = await apiClient.post('/auth/forgot-password', { email });
    return response.data;
  },

  /**
   * Reset password using reset token
   * @param {Object} payload - { token, password }
   */
  resetPassword: async (payload) => {
    const response = await apiClient.post('/auth/reset-password', payload);
    return response.data;
  },

  /**
   * Logout user (Client-side token clear)
   */
  logout: () => {
    localStorage.removeItem('token');
  },
};
