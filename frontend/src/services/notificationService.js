import { apiClient } from './apiClient';

export const notificationService = {
  getNotifications: async (params = {}) => {
    const response = await apiClient.get('/notifications', { params });
    return response.data;
  },

  getUnreadCount: async () => {
    const response = await apiClient.get('/notifications/unread-count');
    return response.data;
  },

  markAsRead: async (id) => {
    const response = await apiClient.patch(`/notifications/${id}/read`);
    return response.data;
  },

  markAllAsRead: async () => {
    const response = await apiClient.patch('/notifications/read-all');
    return response.data;
  },

  deleteNotification: async (id) => {
    const response = await apiClient.delete(`/notifications/${id}`);
    return response.data;
  },

  sendAnnouncement: async ({ title, body, department = undefined }) => {
    const response = await apiClient.post('/notifications/announce', {
      title,
      body,
      ...(department ? { department } : {}),
    });
    return response.data;
  },
};
