const leaveService = require('../services/leaveService');
const { successResponse } = require('../utils/responseFormatter');

exports.applyLeave = async (req, res, next) => {
  try {
    const leave = await leaveService.applyLeave(req.user.id, req.body);
    return successResponse(res, 'Leave request created successfully', leave, 201);
  } catch (error) {
    return next(error);
  }
};

exports.getMyLeaves = async (req, res, next) => {
  try {
    const leaves = await leaveService.getMyLeaves(req.user.id, req.query);
    return successResponse(res, 'Leave requests fetched successfully', leaves);
  } catch (error) {
    return next(error);
  }
};

exports.getMyBalance = async (req, res, next) => {
  try {
    const balance = await leaveService.getBalance(req.user.id, req.query.year);
    return successResponse(res, 'Leave balance fetched successfully', balance);
  } catch (error) {
    return next(error);
  }
};

exports.getUserBalance = async (req, res, next) => {
  try {
    const balance = await leaveService.getBalance(req.params.userId, req.query.year);
    return successResponse(res, 'Employee leave balance fetched successfully', balance);
  } catch (error) {
    return next(error);
  }
};

exports.getLeaves = async (req, res, next) => {
  try {
    const { leaves, meta } = await leaveService.getAllLeaves(req.query);
    return successResponse(res, 'Leave requests fetched successfully', leaves, 200, meta);
  } catch (error) {
    return next(error);
  }
};

exports.getSummary = async (req, res, next) => {
  try {
    const summary = await leaveService.getSummary(req.query);
    return successResponse(res, 'Leave summary fetched successfully', summary);
  } catch (error) {
    return next(error);
  }
};

exports.getCalendar = async (req, res, next) => {
  try {
    const calendar = await leaveService.getCalendar({
      month: req.query.month,
      isHr: req.user.role === 'HR',
    });
    return successResponse(res, 'Leave calendar fetched successfully', calendar);
  } catch (error) {
    return next(error);
  }
};

exports.getHolidays = async (req, res, next) => {
  try {
    const holidays = await leaveService.getHolidays(req.query);
    return successResponse(res, 'Holidays fetched successfully', holidays);
  } catch (error) {
    return next(error);
  }
};

exports.approveLeave = async (req, res, next) => {
  try {
    const adminComment =
      typeof req.body?.adminComment === 'string' && req.body.adminComment.trim()
        ? req.body.adminComment.trim()
        : null;
    const leave = await leaveService.approveLeave(req.params.id, req.user.id, adminComment);
    return successResponse(res, 'Leave request approved successfully', leave);
  } catch (error) {
    return next(error);
  }
};

exports.rejectLeave = async (req, res, next) => {
  try {
    const adminComment =
      typeof req.body?.adminComment === 'string' && req.body.adminComment.trim()
        ? req.body.adminComment.trim()
        : null;
    const leave = await leaveService.rejectLeave(req.params.id, req.user.id, adminComment);
    return successResponse(res, 'Leave request rejected successfully', leave);
  } catch (error) {
    return next(error);
  }
};

exports.cancelLeave = async (req, res, next) => {
  try {
    const leave = await leaveService.cancelLeave(req.params.id, req.user.id);
    return successResponse(res, 'Leave request cancelled successfully', leave);
  } catch (error) {
    return next(error);
  }
};
