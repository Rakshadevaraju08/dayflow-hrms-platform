import { apiClient } from './apiClient';

export const reportService = {
  /**
   * Fetch JSON preview (first 50 rows) for attendance, leave, or payroll reports
   */
  getReport: async (reportType, params = {}) => {
    const response = await apiClient.get(`/reports/${reportType}`, { params });
    return response.data;
  },

  /**
   * Stream and download CSV report (?format=csv)
   */
  downloadCsv: async (reportType, params = {}) => {
    const response = await apiClient.get(`/reports/${reportType}`, {
      params: { ...params, format: 'csv' },
      responseType: 'blob',
    });

    const disposition = response.headers?.['content-disposition'] || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename =
      match?.[1] || `dayflow-${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`;

    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
