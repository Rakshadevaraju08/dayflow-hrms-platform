const attendanceService = require('../services/attendanceService');
const { successResponse } = require('../utils/responseFormatter');

exports.checkIn = async (req, res, next) => {
  try {
    const attendance = await attendanceService.checkIn(req.user.id);
    return successResponse(res, 'Checked in successfully', attendance, 201);
  } catch (error) {
    return next(error);
  }
};

exports.checkOut = async (req, res, next) => {
  try {
    const attendance = await attendanceService.checkOut(req.user.id);
    return successResponse(res, 'Checked out successfully', attendance);
  } catch (error) {
    return next(error);
  }
};

exports.getToday = async (req, res, next) => {
  try {
    const todayData = await attendanceService.getToday(req.user.id);
    return successResponse(res, "Today's attendance fetched successfully", todayData);
  } catch (error) {
    return next(error);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const result = await attendanceService.getMyAttendance(req.user.id, req.query);
    return successResponse(res, 'Attendance records fetched successfully', result);
  } catch (error) {
    return next(error);
  }
};

exports.getAllAttendance = async (req, res, next) => {
  try {
    const { records, meta } = await attendanceService.getAllAttendance(req.query);
    return successResponse(res, 'Attendance records fetched successfully', records, 200, meta);
  } catch (error) {
    return next(error);
  }
};

exports.getSummary = async (req, res, next) => {
  try {
    const summary = await attendanceService.getSummary(req.query);
    return successResponse(res, 'Attendance summary fetched successfully', summary);
  } catch (error) {
    return next(error);
  }
};

exports.upsertManual = async (req, res, next) => {
  try {
    const record = await attendanceService.upsertManualAttendance(req.body, req.user.id);
    return successResponse(res, 'Attendance record saved successfully', record);
  } catch (error) {
    return next(error);
  }
};

exports.deleteAttendance = async (req, res, next) => {
  try {
    const result = await attendanceService.deleteAttendance(req.params.id, req.user.id);
    return successResponse(res, 'Attendance record deleted successfully', result);
  } catch (error) {
    return next(error);
  }
};

exports.exportCsv = async (req, res, next) => {
  try {
    const csv = await attendanceService.exportAttendanceCsv(req.query);
    const filename = `attendance-export-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  } catch (error) {
    return next(error);
  }
};

exports.runMarkAbsentJob = async (req, res, next) => {
  try {
    const date = (req.body && req.body.date) || req.query.date || null;
    const actorId = req.user ? req.user.id : null;
    const result = await attendanceService.markAbsentForDate(date, actorId);
    return successResponse(res, 'Mark-absent job completed', result);
  } catch (error) {
    return next(error);
  }
};
