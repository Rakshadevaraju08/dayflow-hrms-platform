import { apiClient } from './apiClient';

export const dashboardService = {
  getEmployeeDashboard: async () => {
    const response = await apiClient.get('/dashboard/employee');
    return response.data;
  },

  getAdminDashboard: async () => {
    const response = await apiClient.get('/dashboard/admin');
    return response.data;
  },
};
