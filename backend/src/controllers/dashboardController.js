const dashboardService = require('../services/dashboardService');
const { successResponse } = require('../utils/responseFormatter');

exports.getEmployeeDashboard = async (req, res, next) => {
  try {
    const data = await dashboardService.getEmployeeDashboard(req.user.id);
    return successResponse(res, 'Employee dashboard fetched successfully', data);
  } catch (error) {
    return next(error);
  }
};

exports.getAdminDashboard = async (req, res, next) => {
  try {
    const data = await dashboardService.getAdminDashboard();
    return successResponse(res, 'Admin dashboard fetched successfully', data);
  } catch (error) {
    return next(error);
  }
};
