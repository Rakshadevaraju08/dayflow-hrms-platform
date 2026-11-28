import { apiClient } from './apiClient';

export const attendanceService = {
  /**
   * Get today's attendance status + server timestamp for the current user
   */
  getToday: async () => {
    const response = await apiClient.get('/attendance/today');
    return response.data;
  },

  /**
   * Check in the current user for today
   */
  checkIn: async () => {
    const response = await apiClient.post('/attendance/check-in');
    return response.data;
  },

  /**
   * Check out the current user for today
   */
  checkOut: async () => {
    const response = await apiClient.post('/attendance/check-out');
    return response.data;
  },

  /**
   * Get attendance records, summary, and calendar grid for the current user
   * @param {Object} params - { month: 'YYYY-MM' } or { from, to }
   */
  getMyAttendance: async (params = {}) => {
    const response = await apiClient.get('/attendance/me', { params });
    return response.data;
  },

  /**
   * (HR Only) Get daily attendance summary counts
   * @param {string} date - Optional YYYY-MM-DD
   */
  getSummary: async (date) => {
    const response = await apiClient.get('/attendance/summary', {
      params: date ? { date } : {},
    });
    return response.data;
  },

  /**
   * (HR Only) Get paginated, filtered attendance records
   * @param {Object} params - { date, from, to, employeeId, department, status, search, page, limit }
   */
  getAllAttendance: async (params = {}) => {
    const response = await apiClient.get('/attendance', { params });
    return response.data;
  },

  /**
   * (HR Only) Manually create or override an attendance record
   */
  upsertManual: async (payload) => {
    const response = await apiClient.post('/attendance/manual', payload);
    return response.data;
  },

  /**
   * (HR Only) Delete an attendance record
   */
  deleteRecord: async (id) => {
    const response = await apiClient.delete(`/attendance/${id}`);
    return response.data;
  },

  /**
   * (HR Only) Download attendance records as CSV
   */
  exportCsv: async (params = {}) => {
    const response = await apiClient.get('/attendance/export', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance-export-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
