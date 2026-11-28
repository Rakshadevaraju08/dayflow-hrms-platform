import { apiClient } from './apiClient';

export const payrollService = {
  /**
   * Get salary structure for the current employee
   */
  getMyPayroll: async () => {
    const response = await apiClient.get('/payroll/me');
    return response.data;
  },

  /**
   * Get finalized/paid monthly payslips for the current employee
   */
  getMyPayslips: async (params = {}) => {
    const response = await apiClient.get('/payroll/me/payslips', { params });
    return response.data;
  },

  /**
   * Get details of a specific payslip (owner or HR)
   */
  getPayslipById: async (id) => {
    const response = await apiClient.get(`/payroll/payslips/${id}`);
    return response.data;
  },

  /**
   * Download a payslip PDF streamed from the backend (owner or HR)
   */
  downloadPayslipPdf: async (id, filename = null) => {
    const response = await apiClient.get(`/payroll/payslips/${id}/pdf`, {
      responseType: 'blob',
    });

    const disposition = response.headers?.['content-disposition'] || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const resolvedName = filename || match?.[1] || `payslip-${id}.pdf`;

    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: 'application/pdf' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', resolvedName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * (HR Only) Get salary structures for all active users (with search, department, pagination)
   */
  getAllPayroll: async (params = {}) => {
    const response = await apiClient.get('/payroll', { params });
    return response.data;
  },

  /**
   * (HR Only) Update an employee's salary structure
   * @param {String} employeeId - User ID of the employee
   * @param {Object} payrollData - { basicSalary, allowances, deductions, salaryEffectiveDate }
   */
  updatePayroll: async (employeeId, payrollData) => {
    const response = await apiClient.put(`/payroll/${employeeId}`, payrollData);
    return response.data;
  },

  /**
   * (HR Only) Generate monthly DRAFT payslips for a month/year
   */
  generatePayroll: async ({ month, year, userIds = undefined }) => {
    const response = await apiClient.post('/payroll/generate', {
      month,
      year,
      ...(userIds ? { userIds } : {}),
    });
    return response.data;
  },

  /**
   * (HR Only) List payslips filtered by month, year, status, userId, search, department
   */
  getPayslips: async (params = {}) => {
    const response = await apiClient.get('/payroll/payslips', { params });
    return response.data;
  },

  /**
   * (HR Only) Get monthly payroll summary totals
   */
  getSummary: async ({ month, year } = {}) => {
    const response = await apiClient.get('/payroll/summary', {
      params: {
        ...(month ? { month } : {}),
        ...(year ? { year } : {}),
      },
    });
    return response.data;
  },

  /**
   * (HR Only) Finalize a single DRAFT payslip
   */
  finalizePayslip: async (id) => {
    const response = await apiClient.patch(`/payroll/payslips/${id}/finalize`);
    return response.data;
  },

  /**
   * (HR Only) Mark a single FINALIZED payslip as PAID
   */
  payPayslip: async (id) => {
    const response = await apiClient.patch(`/payroll/payslips/${id}/pay`);
    return response.data;
  },

  /**
   * (HR Only) Finalize all DRAFT payslips for a given month and year
   */
  bulkFinalizePayslips: async ({ month, year }) => {
    const response = await apiClient.patch('/payroll/payslips/bulk/finalize', {
      month,
      year,
    });
    return response.data;
  },

  /**
   * (HR Only) Mark all FINALIZED payslips as PAID for a given month and year
   */
  bulkPayPayslips: async ({ month, year }) => {
    const response = await apiClient.patch('/payroll/payslips/bulk/pay', {
      month,
      year,
    });
    return response.data;
  },
};
