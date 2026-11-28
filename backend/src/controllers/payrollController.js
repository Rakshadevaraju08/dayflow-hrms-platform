const payrollService = require('../services/payrollService');
const { successResponse } = require('../utils/responseFormatter');
const { streamPayslipPdf } = require('../utils/payslipPdf');

exports.getMe = async (req, res, next) => {
  try {
    const payroll = await payrollService.getMe(req.user.id);
    return successResponse(res, 'Payroll fetched successfully', payroll);
  } catch (error) {
    return next(error);
  }
};

exports.getAllPayroll = async (req, res, next) => {
  try {
    const { payrolls, meta } = await payrollService.getAllPayroll(req.query);
    return successResponse(res, 'Payrolls fetched successfully', payrolls, 200, meta);
  } catch (error) {
    return next(error);
  }
};

exports.updatePayroll = async (req, res, next) => {
  try {
    const updated = await payrollService.updatePayroll(
      req.params.employeeId,
      req.body,
      req.user.id
    );
    return successResponse(res, 'Payroll updated successfully', updated);
  } catch (error) {
    return next(error);
  }
};

exports.generatePayroll = async (req, res, next) => {
  try {
    const month = Number.parseInt(req.body.month, 10);
    const year = Number.parseInt(req.body.year, 10);
    const userIds = Array.isArray(req.body.userIds) ? req.body.userIds : null;

    const summary = await payrollService.generatePayroll(
      { month, year, userIds },
      req.user.id
    );
    return successResponse(res, 'Monthly payroll generated successfully', summary, 201);
  } catch (error) {
    return next(error);
  }
};

exports.finalizePayslip = async (req, res, next) => {
  try {
    const payslip = await payrollService.finalizePayslip(req.params.id, req.user.id);
    return successResponse(res, 'Payslip finalized successfully', payslip);
  } catch (error) {
    return next(error);
  }
};

exports.payPayslip = async (req, res, next) => {
  try {
    const payslip = await payrollService.payPayslip(req.params.id, req.user.id);
    return successResponse(res, 'Payslip marked as paid successfully', payslip);
  } catch (error) {
    return next(error);
  }
};

exports.bulkFinalize = async (req, res, next) => {
  try {
    const month = Number.parseInt(req.body.month, 10);
    const year = Number.parseInt(req.body.year, 10);
    const result = await payrollService.bulkFinalize({ month, year }, req.user.id);
    return successResponse(res, 'Payslips finalized successfully', result);
  } catch (error) {
    return next(error);
  }
};

exports.bulkPay = async (req, res, next) => {
  try {
    const month = Number.parseInt(req.body.month, 10);
    const year = Number.parseInt(req.body.year, 10);
    const result = await payrollService.bulkPay({ month, year }, req.user.id);
    return successResponse(res, 'Payslips marked as paid successfully', result);
  } catch (error) {
    return next(error);
  }
};

exports.getPayslips = async (req, res, next) => {
  try {
    const { payslips, meta } = await payrollService.getPayslips(req.query);
    return successResponse(res, 'Payslips fetched successfully', payslips, 200, meta);
  } catch (error) {
    return next(error);
  }
};

exports.getMyPayslips = async (req, res, next) => {
  try {
    const payslips = await payrollService.getMyPayslips(req.user.id, req.query);
    return successResponse(res, 'My payslips fetched successfully', payslips);
  } catch (error) {
    return next(error);
  }
};

exports.getPayslipById = async (req, res, next) => {
  try {
    const payslip = await payrollService.getPayslipByIdAuthorized(req.params.id, req.user);
    return successResponse(res, 'Payslip fetched successfully', payslip);
  } catch (error) {
    return next(error);
  }
};

exports.downloadPayslipPdf = async (req, res, next) => {
  try {
    const payslip = await payrollService.getPayslipByIdAuthorized(req.params.id, req.user);
    return streamPayslipPdf(payslip, res);
  } catch (error) {
    return next(error);
  }
};

exports.getSummary = async (req, res, next) => {
  try {
    const summary = await payrollService.getSummary(req.query);
    return successResponse(res, 'Payroll summary fetched successfully', summary);
  } catch (error) {
    return next(error);
  }
};
