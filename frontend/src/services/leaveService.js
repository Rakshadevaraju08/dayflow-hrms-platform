import { apiClient } from './apiClient';

export const leaveService = {
  /**
   * Apply for a new leave
   * @param {Object} leaveData - { leaveType, startDate, endDate, remarks }
   */
  applyLeave: async ({ leaveType, startDate, endDate, remarks }) => {
    const response = await apiClient.post('/leave', {
      leaveType,
      startDate,
      endDate,
      remarks,
    });
    return response.data;
  },

  /**
   * Get leave history for the current employee
   */
  getMyLeaves: async (params = {}) => {
    const response = await apiClient.get('/leave/me', { params });
    return response.data;
  },

  /**
   * Get leave balances for the current user
   */
  getMyBalance: async (year) => {
    const response = await apiClient.get('/leave/balance', {
      params: year ? { year } : {},
    });
    return response.data;
  },

  /**
   * (HR Only) Get leave balances for a specific user
   */
  getUserBalance: async (userId, year) => {
    const response = await apiClient.get(`/leave/balance/${userId}`, {
      params: year ? { year } : {},
    });
    return response.data;
  },

  /**
   * Cancel a pending or future approved leave request (owner only)
   */
  cancelLeave: async (id) => {
    const response = await apiClient.post(`/leave/${id}/cancel`);
    return response.data;
  },

  /**
   * (HR Only) Get paginated, filtered leave requests
   */
  getAllLeaves: async (params = {}) => {
    const response = await apiClient.get('/leave', { params });
    return response.data;
  },

  /**
   * (HR Only) Get aggregate leave status counts
   */
  getSummary: async (params = {}) => {
    const response = await apiClient.get('/leave/summary', { params });
    return response.data;
  },

  /**
   * Get monthly team leave calendar
   */
  getCalendar: async (month) => {
    const response = await apiClient.get('/leave/calendar', {
      params: month ? { month } : {},
    });
    return response.data;
  },

  /**
   * Get company holidays for working-day calculation
   */
  getHolidays: async (params = {}) => {
    const response = await apiClient.get('/leave/holidays', { params });
    return response.data;
  },

  /**
   * (HR Only) Approve a leave request with optional adminComment
   */
  approveLeave: async (id, adminComment) => {
    const payload =
      adminComment !== undefined && adminComment !== null
        ? { adminComment }
        : {};
    const response = await apiClient.patch(`/leave/${id}/approve`, payload);
    return response.data;
  },

  /**
   * (HR Only) Reject a leave request with adminComment
   */
  rejectLeave: async (id, adminComment) => {
    const response = await apiClient.patch(`/leave/${id}/reject`, {
      adminComment,
    });
    return response.data;
  },
};
