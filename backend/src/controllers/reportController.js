const reportService = require('../services/reportService');
const { successResponse } = require('../utils/responseFormatter');

const sendReport = async (fetcher, req, res, next) => {
  try {
    const result = await fetcher(req.query);
    if (result.isCsv) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      return res.status(200).send(result.csv);
    }
    return successResponse(res, 'Report generated successfully', {
      reportType: result.reportType,
      columns: result.columns,
      rows: result.rows,
      totalCount: result.totalCount,
    });
  } catch (error) {
    return next(error);
  }
};

exports.attendanceReport = (req, res, next) =>
  sendReport(reportService.getAttendanceReport, req, res, next);

exports.leaveReport = (req, res, next) =>
  sendReport(reportService.getLeaveReport, req, res, next);

exports.payrollReport = (req, res, next) =>
  sendReport(reportService.getPayrollReport, req, res, next);
