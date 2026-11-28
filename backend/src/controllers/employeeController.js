const crypto = require('crypto');
const path = require('path');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { successResponse } = require('../utils/responseFormatter');
const { logAudit } = require('../utils/audit');
const mailService = require('../services/mailService');
const { ensureLeaveBalancesForYear } = require('../services/leaveService');
const { getLocalParts } = require('../utils/dateTimezone');
const { notify } = require('../utils/notify');
const {
  UPLOADS_ROOT,
  AVATARS_DIR,
  DOCUMENTS_DIR,
  safeUnlink,
} = require('../middleware/upload');

const getFrontendOrigin = () =>
  env.FRONTEND_URL.split(',')[0].trim().replace(/\/+$/, '') || 'http://localhost:5173';

const getUtcDayBounds = () => {
  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const endOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );
  const startOfMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  return { startOfToday, endOfToday, startOfMonth };
};

// Self-service editable fields (excludes salary, job, employeeId, and profilePicture)
const selfProfileFields = [
  'phone',
  'address',
  'city',
  'state',
  'dateOfBirth',
  'gender',
  'maritalStatus',
  'emergencyContactName',
  'emergencyContactPhone',
  'emergencyContactEmail',
];

// HR editable profile fields (all personal, contact, job, and salary fields)
const hrProfileFields = [
  ...selfProfileFields,
  'employeeId',
  'department',
  'designation',
  'joiningDate',
  'employmentType',
  'manager',
  'location',
  'probationPeriod',
  'noticePeriod',
  'basicSalary',
  'allowances',
  'deductions',
  'salaryEffectiveDate',
];

const userEditableFields = ['firstName', 'lastName', 'email', 'role'];
const salaryFields = ['basicSalary', 'allowances', 'deductions'];
const dateFields = ['dateOfBirth', 'joiningDate', 'salaryEffectiveDate'];
const numberFields = ['basicSalary', 'allowances', 'deductions'];
const phoneFields = ['phone', 'emergencyContactPhone'];

const FORBIDDEN_DIRECT_FILE_FIELDS = ['documents', 'fileUrl', 'profilePicture'];
const SELF_ALLOWED_DOCUMENT_TYPES = [
  'ID_PROOF',
  'ADDRESS_PROOF',
  'EDUCATION',
  'OFFER_LETTER',
  'OTHER',
];
const SELF_DELETABLE_DOCUMENT_TYPES = [
  'ID_PROOF',
  'ADDRESS_PROOF',
  'EDUCATION',
  'OTHER',
];
const HR_ALLOWED_DOCUMENT_TYPES = [
  'ID_PROOF',
  'ADDRESS_PROOF',
  'EDUCATION',
  'OFFER_LETTER',
  'PAYSLIP',
  'OTHER',
];

const isValidPhone = (value) => {
  if (!/^[+]?[\d\s()-]{7,20}$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

const rejectDirectFileFields = (body) => {
  const forbidden = FORBIDDEN_DIRECT_FILE_FIELDS.filter((field) => field in body);
  if (forbidden.length > 0) {
    const details = {};
    forbidden.forEach((field) => {
      details[field] = 'Use the dedicated avatar or document upload endpoints instead';
    });
    throw new AppError(
      'File URLs, documents, and profile pictures cannot be modified directly',
      400,
      details
    );
  }
};

const formatDocumentRecord = (doc) => ({
  id: doc.id,
  profileId: doc.profileId,
  documentType: doc.documentType,
  fileName: doc.fileName,
  fileUrl: doc.storageKey ? `/api/files/${doc.id}` : doc.fileUrl,
  mimeType: doc.mimeType ?? null,
  size: doc.size ?? null,
  uploadedById: doc.uploadedById ?? null,
  uploadedAt: doc.uploadedAt,
});

const resolveStoredAvatarPath = (profilePicture) => {
  if (typeof profilePicture !== 'string') return null;
  const trimmed = profilePicture.trim();
  if (!trimmed.startsWith('/uploads/avatars/')) return null;
  const fileName = path.basename(trimmed);
  if (!fileName) return null;
  const resolved = path.resolve(AVATARS_DIR, fileName);
  const avatarsPrefix = `${AVATARS_DIR}${path.sep}`;
  if (!resolved.startsWith(avatarsPrefix)) return null;
  return resolved;
};

const resolveStoredDocumentPath = (storageKey) => {
  if (typeof storageKey !== 'string' || !storageKey.trim()) return null;
  const resolved = path.resolve(UPLOADS_ROOT, storageKey);
  const docsPrefix = `${DOCUMENTS_DIR}${path.sep}`;
  if (!resolved.startsWith(docsPrefix)) return null;
  return resolved;
};

const ensureEmployeeProfile = async (tx, userId) => {
  const existing = await tx.employeeProfile.findUnique({
    where: { userId },
    select: { id: true, profilePicture: true },
  });
  if (existing) return existing;
  return tx.employeeProfile.create({
    data: { userId },
    select: { id: true, profilePicture: true },
  });
};

const isValidUuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const generateTemporaryPassword = () => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%!&*';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  for (let i = 0; i < 8; i += 1) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

const generateNextEmployeeCode = async (tx) => {
  // Advisory transaction lock prevents race conditions on concurrent employee creation
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(742910)`;

  const existingCodes = await tx.employeeProfile.findMany({
    where: {
      employeeId: {
        startsWith: 'DF-',
      },
    },
    select: {
      employeeId: true,
    },
  });

  let maxNumber = 0;
  for (const row of existingCodes) {
    const match = /^DF-(\d+)$/i.exec(row.employeeId || '');
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }

  return `DF-${String(maxNumber + 1).padStart(4, '0')}`;
};

const formatEmployeeRecord = (userRecord, attendanceMap = null, leaveSet = null) => {
  const profile = userRecord.profile;
  const base = {
    id: profile?.id || userRecord.id,
    userId: userRecord.id,
    phone: profile?.phone ?? null,
    address: profile?.address ?? null,
    city: profile?.city ?? null,
    state: profile?.state ?? null,
    dateOfBirth: profile?.dateOfBirth ?? null,
    gender: profile?.gender ?? null,
    maritalStatus: profile?.maritalStatus ?? null,
    profilePicture: profile?.profilePicture ?? null,
    emergencyContactName: profile?.emergencyContactName ?? null,
    emergencyContactPhone: profile?.emergencyContactPhone ?? null,
    emergencyContactEmail: profile?.emergencyContactEmail ?? null,
    employeeId: profile?.employeeId ?? null,
    department: profile?.department ?? null,
    designation: profile?.designation ?? null,
    joiningDate: profile?.joiningDate ?? null,
    employmentType: profile?.employmentType ?? null,
    manager: profile?.manager ?? null,
    location: profile?.location ?? null,
    probationPeriod: profile?.probationPeriod ?? null,
    noticePeriod: profile?.noticePeriod ?? null,
    basicSalary: profile?.basicSalary ?? null,
    allowances: profile?.allowances ?? null,
    deductions: profile?.deductions ?? null,
    netSalary: profile?.netSalary ?? null,
    salaryEffectiveDate: profile?.salaryEffectiveDate ?? null,
    documents: [...(profile?.documents || [])]
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      .map(formatDocumentRecord),
    createdAt: profile?.createdAt || userRecord.createdAt,
    updatedAt: profile?.updatedAt || userRecord.updatedAt,
    user: {
      id: userRecord.id,
      firstName: userRecord.firstName,
      lastName: userRecord.lastName,
      email: userRecord.email,
      role: userRecord.role,
      isActive: userRecord.isActive,
      isVerified: userRecord.isVerified,
      deactivatedAt: userRecord.deactivatedAt,
      createdAt: userRecord.createdAt,
    },
  };

  if (attendanceMap) {
    base.todayAttendanceStatus = attendanceMap.get(userRecord.id) || null;
  }
  if (leaveSet) {
    base.onLeaveToday = leaveSet.has(userRecord.id);
  }

  return base;
};

const getTodayStatusMaps = async (userIds) => {
  const attendanceMap = new Map();
  const leaveSet = new Set();

  if (!userIds.length) {
    return { attendanceMap, leaveSet };
  }

  const { startOfToday, endOfToday } = getUtcDayBounds();

  const [todayAttendances, activeLeaves] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        employeeId: { in: userIds },
        date: startOfToday,
      },
      select: {
        employeeId: true,
        status: true,
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId: { in: userIds },
        status: 'APPROVED',
        startDate: { lte: endOfToday },
        endDate: { gte: startOfToday },
      },
      select: {
        userId: true,
      },
    }),
  ]);

  todayAttendances.forEach((a) => attendanceMap.set(a.employeeId, a.status));
  activeLeaves.forEach((l) => leaveSet.add(l.userId));

  return { attendanceMap, leaveSet };
};

const buildProfileData = (body, allowedFields, { rejectUnknown = false } = {}) => {
  const data = {};
  const errors = {};

  if (rejectUnknown) {
    const permittedFields = [...allowedFields, ...userEditableFields];
    Object.keys(body).forEach((field) => {
      if (!permittedFields.includes(field)) {
        errors[field] = 'This field cannot be updated';
      }
    });
  }

  allowedFields.forEach((field) => {
    if (!(field in body)) {
      return;
    }

    const value = body[field];

    if (value === null || value === '') {
      data[field] = null;
      return;
    }

    if (dateFields.includes(field)) {
      const parsedDate = new Date(value);
      if (Number.isNaN(parsedDate.getTime())) {
        errors[field] = 'Must be a valid date';
        return;
      }
      if (field === 'dateOfBirth') {
        const now = new Date();
        if (parsedDate > now) {
          errors[field] = 'Date of birth cannot be in the future';
          return;
        }
        if (parsedDate < new Date('1900-01-01T00:00:00.000Z')) {
          errors[field] = 'Date of birth must be after 1900';
          return;
        }
      }
      data[field] = parsedDate;
      return;
    }

    if (numberFields.includes(field)) {
      const parsedNumber = Number(value);
      if (!Number.isFinite(parsedNumber) || parsedNumber < 0) {
        errors[field] = 'Must be a non-negative number';
        return;
      }
      data[field] = parsedNumber;
      return;
    }

    if (typeof value !== 'string') {
      errors[field] = 'Must be a string';
      return;
    }

    const trimmed = value.trim();

    if (phoneFields.includes(field) && !isValidPhone(trimmed)) {
      errors[field] = 'Must be a valid phone number (7-15 digits)';
      return;
    }

    if (field === 'emergencyContactEmail') {
      if (!isValidEmail(trimmed)) {
        errors[field] = 'Must be a valid email address';
        return;
      }
      data[field] = trimmed.toLowerCase();
      return;
    }

    data[field] = trimmed;
  });

  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed', 400, errors);
  }

  return data;
};

const buildUserUpdateData = (body) => {
  const userData = {};
  const errors = {};

  if ('firstName' in body) {
    if (typeof body.firstName !== 'string' || !body.firstName.trim()) {
      errors.firstName = 'firstName must be a non-empty string';
    } else {
      userData.firstName = body.firstName.trim();
    }
  }

  if ('lastName' in body) {
    if (typeof body.lastName !== 'string' || !body.lastName.trim()) {
      errors.lastName = 'lastName must be a non-empty string';
    } else {
      userData.lastName = body.lastName.trim();
    }
  }

  if ('email' in body) {
    if (
      typeof body.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
    ) {
      errors.email = 'Must be a valid email address';
    } else {
      userData.email = body.email.trim().toLowerCase();
    }
  }

  if ('role' in body) {
    if (!['EMPLOYEE', 'HR'].includes(body.role)) {
      errors.role = 'role must be EMPLOYEE or HR';
    } else {
      userData.role = body.role;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed', 400, errors);
  }

  return userData;
};

// POST /api/employees (HR only)
exports.createEmployee = async (req, res, next) => {
  try {
    const {
      firstName,
      lastName,
      email,
      role = 'EMPLOYEE',
      department,
      designation,
      joiningDate,
      employmentType,
      manager,
      location,
      basicSalary,
      allowances,
      deductions,
    } = req.body;

    const normalizedEmail = String(email).trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return next(new AppError('An account with this email already exists', 409));
    }

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const isProvidedNum = (val) => val !== undefined && val !== null && val !== '';
    const basic = isProvidedNum(basicSalary) ? Number(basicSalary) : 0;
    const allow = isProvidedNum(allowances) ? Number(allowances) : 0;
    const deduct = isProvidedNum(deductions) ? Number(deductions) : 0;
    const hasAnySalary =
      isProvidedNum(basicSalary) || isProvidedNum(allowances) || isProvidedNum(deductions);
    const netSalary = hasAnySalary ? basic + allow - deduct : null;
    const parsedJoiningDate = joiningDate ? new Date(joiningDate) : new Date();

    const createdUser = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateNextEmployeeCode(tx);

      const user = await tx.user.create({
        data: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: normalizedEmail,
          passwordHash,
          role,
          isVerified: true,
          isActive: true,
          profile: {
            create: {
              employeeId: employeeCode,
              department: department || null,
              designation: designation || null,
              joiningDate: parsedJoiningDate,
              employmentType: employmentType || null,
              manager: manager || null,
              location: location || null,
              basicSalary: hasAnySalary ? basic : null,
              allowances: hasAnySalary ? allow : null,
              deductions: hasAnySalary ? deduct : null,
              netSalary,
              salaryEffectiveDate: hasAnySalary ? parsedJoiningDate : null,
            },
          },
        },
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
      });

      await ensureLeaveBalancesForYear(
        user.id,
        getLocalParts(new Date(), env.APP_TIMEZONE).year,
        tx
      );

      await logAudit(
        {
          actorId: req.user.id,
          action: 'EMPLOYEE_CREATED',
          entity: 'User',
          entityId: user.id,
          meta: {
            employeeId: employeeCode,
            email: user.email,
            role: user.role,
            department: department || null,
          },
        },
        tx
      );

      if (hasAnySalary) {
        await logAudit(
          {
            actorId: req.user.id,
            action: 'SALARY_CHANGED',
            entity: 'EmployeeProfile',
            entityId: user.id,
            meta: {
              basicSalary: basic,
              allowances: allow,
              deductions: deduct,
              netSalary,
            },
          },
          tx
        );
      }

      return user;
    });

    await mailService.sendWelcomeCredentialsEmail({
      to: createdUser.email,
      name: `${createdUser.firstName} ${createdUser.lastName}`.trim(),
      employeeId: createdUser.profile.employeeId,
      tempPassword,
      loginUrl: `${getFrontendOrigin()}/login`,
    });

    await notify(createdUser.id, {
      type: 'WELCOME',
      title: 'Welcome to Dayflow',
      body: `Your employee profile (${createdUser.profile.employeeId}) is ready. Complete your details in My Profile.`,
      link: '/profile',
    });

    return successResponse(
      res,
      'Employee created successfully',
      formatEmployeeRecord(createdUser),
      201
    );
  } catch (error) {
    return next(error);
  }
};

// GET /api/employees/me
exports.getMyProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        profile: {
          include: {
            documents: true,
          },
        },
      },
    });

    if (!user) {
      return next(new AppError('Employee profile not found', 404));
    }

    return successResponse(
      res,
      'Employee profile fetched successfully',
      formatEmployeeRecord(user)
    );
  } catch (error) {
    return next(error);
  }
};

// PUT /api/employees/me
exports.updateMyProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const body = req.body || {};

    rejectDirectFileFields(body);

    // Strip/ignore salary, job, and employeeId fields — only self-service fields are accepted
    const profileData = buildProfileData(body, selfProfileFields, { rejectUnknown: false });

    if (Object.keys(profileData).length === 0) {
      return next(new AppError('No valid editable profile fields provided', 400));
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.employeeProfile.upsert({
        where: { userId },
        update: profileData,
        create: {
          ...profileData,
          userId,
        },
      });

      await logAudit(
        {
          actorId: userId,
          action: 'EMPLOYEE_UPDATED',
          entity: 'EmployeeProfile',
          entityId: userId,
          meta: { updatedFields: Object.keys(profileData), selfService: true },
        },
        tx
      );

      return tx.user.findUnique({
        where: { id: userId },
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
      });
    });

    return successResponse(
      res,
      'Employee profile updated successfully',
      formatEmployeeRecord(updatedUser)
    );
  } catch (error) {
    return next(error);
  }
};

// GET /api/employees/directory
exports.getDirectory = async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        profile: {
          select: {
            department: true,
            designation: true,
            location: true,
            profilePicture: true,
          },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    const directory = users.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      department: user.profile?.department || null,
      designation: user.profile?.designation || null,
      location: user.profile?.location || null,
      profilePicture: user.profile?.profilePicture || null,
    }));

    return successResponse(res, 'Employee directory fetched successfully', directory);
  } catch (error) {
    return next(error);
  }
};

// GET /api/employees/stats (HR only)
exports.getStats = async (req, res, next) => {
  try {
    const { endOfToday, startOfMonth } = getUtcDayBounds();

    const [
      total,
      active,
      inactive,
      approvedLeavesToday,
      newThisMonth,
      deptGroups,
      typeGroups,
      locationGroups,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { isActive: false } }),
      prisma.leaveRequest.findMany({
        where: {
          status: 'APPROVED',
          startDate: { lte: endOfToday },
          endDate: { gte: endOfToday },
        },
        distinct: ['userId'],
        select: { userId: true },
      }),
      prisma.user.count({
        where: {
          OR: [
            {
              profile: {
                is: {
                  joiningDate: {
                    gte: startOfMonth,
                    lte: endOfToday,
                  },
                },
              },
            },
            {
              profile: { is: null },
              createdAt: { gte: startOfMonth },
            },
          ],
        },
      }),
      prisma.employeeProfile.groupBy({
        by: ['department'],
        where: { department: { not: null } },
        _count: { _all: true },
      }),
      prisma.employeeProfile.groupBy({
        by: ['employmentType'],
        where: { employmentType: { not: null } },
        _count: { _all: true },
      }),
      prisma.employeeProfile.groupBy({
        by: ['location'],
        where: { location: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const byDepartment = deptGroups
      .map((g) => ({ department: g.department, count: g._count._all }))
      .sort((a, b) => b.count - a.count);

    const byEmploymentType = typeGroups
      .map((g) => ({ employmentType: g.employmentType, count: g._count._all }))
      .sort((a, b) => b.count - a.count);

    const byLocation = locationGroups
      .map((g) => ({ location: g.location, count: g._count._all }))
      .sort((a, b) => b.count - a.count);

    return successResponse(res, 'Employee statistics fetched successfully', {
      total,
      active,
      inactive,
      onLeaveToday: approvedLeavesToday.length,
      newThisMonth,
      byDepartment,
      byEmploymentType,
      byLocation,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/employees (HR only)
exports.getAllEmployees = async (req, res, next) => {
  try {
    const {
      search,
      department,
      employmentType,
      role,
      status,
      location,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const where = {};
    const andConditions = [];

    if (search && String(search).trim()) {
      const tokens = String(search).trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        andConditions.push({
          OR: [
            { firstName: { contains: token, mode: 'insensitive' } },
            { lastName: { contains: token, mode: 'insensitive' } },
            { email: { contains: token, mode: 'insensitive' } },
            { profile: { is: { employeeId: { contains: token, mode: 'insensitive' } } } },
          ],
        });
      }
    }

    const profileWhere = {};
    if (department) {
      profileWhere.department = { equals: String(department), mode: 'insensitive' };
    }
    if (employmentType) {
      profileWhere.employmentType = { equals: String(employmentType), mode: 'insensitive' };
    }
    if (location) {
      profileWhere.location = { equals: String(location), mode: 'insensitive' };
    }
    if (Object.keys(profileWhere).length > 0) {
      andConditions.push({ profile: { is: profileWhere } });
    }

    if (role) {
      where.role = role;
    }

    if (status === 'active') {
      where.isActive = true;
    } else if (status === 'inactive') {
      where.isActive = false;
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const dir = sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy;
    switch (sortBy) {
      case 'name':
        orderBy = [{ firstName: dir }, { lastName: dir }];
        break;
      case 'email':
        orderBy = { email: dir };
        break;
      case 'role':
        orderBy = { role: dir };
        break;
      case 'status':
        orderBy = { isActive: dir };
        break;
      case 'employeeId':
        orderBy = { profile: { employeeId: dir } };
        break;
      case 'department':
        orderBy = { profile: { department: dir } };
        break;
      case 'joiningDate':
        orderBy = { profile: { joiningDate: dir } };
        break;
      case 'createdAt':
      default:
        orderBy = { createdAt: dir };
        break;
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
    ]);

    const userIds = users.map((u) => u.id);
    const { attendanceMap, leaveSet } = await getTodayStatusMaps(userIds);

    const employees = users.map((u) => formatEmployeeRecord(u, attendanceMap, leaveSet));
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return successResponse(res, 'Employees fetched successfully', employees, 200, {
      total,
      page,
      limit,
      totalPages,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/employees/:userId (HR only; :userId is the User id)
exports.getEmployeeById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidUuid(id)) {
      return next(new AppError('Invalid user id', 400));
    }

    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        profile: {
          include: {
            documents: true,
          },
        },
      },
    });

    if (!user) {
      return next(new AppError('Employee not found', 404));
    }

    const { attendanceMap, leaveSet } = await getTodayStatusMaps([user.id]);

    return successResponse(
      res,
      'Employee profile fetched successfully',
      formatEmployeeRecord(user, attendanceMap, leaveSet)
    );
  } catch (error) {
    return next(error);
  }
};

// PUT /api/employees/:userId (HR only; :userId is the User id)
exports.updateEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidUuid(id)) {
      return next(new AppError('Invalid user id', 400));
    }

    const body = req.body || {};
    rejectDirectFileFields(body);

    const userData = buildUserUpdateData(body);
    const profileData = buildProfileData(body, hrProfileFields, { rejectUnknown: true });

    if (
      Object.keys(userData).length === 0 &&
      Object.keys(profileData).length === 0
    ) {
      return next(new AppError('No valid employee fields provided', 400));
    }

    if (id === req.user.id && userData.role && userData.role !== 'HR') {
      return next(new AppError('You cannot demote your own HR role', 403));
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
      },
    });

    if (!targetUser) {
      return next(new AppError('Employee user not found', 404));
    }

    if (userData.email && userData.email !== targetUser.email) {
      const emailOwner = await prisma.user.findUnique({
        where: { email: userData.email },
        select: { id: true },
      });
      if (emailOwner && emailOwner.id !== id) {
        return next(new AppError('Email is already in use by another employee', 409));
      }
    }

    const existingProfile = targetUser.profile;
    const hasSalaryChange = salaryFields.some((field) => field in profileData);
    if (hasSalaryChange) {
      const basic =
        'basicSalary' in profileData
          ? profileData.basicSalary ?? 0
          : existingProfile?.basicSalary || 0;
      const allowances =
        'allowances' in profileData
          ? profileData.allowances ?? 0
          : existingProfile?.allowances || 0;
      const deductions =
        'deductions' in profileData
          ? profileData.deductions ?? 0
          : existingProfile?.deductions || 0;

      profileData.netSalary = basic + allowances - deductions;
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      if (Object.keys(userData).length > 0) {
        await tx.user.update({
          where: { id },
          data: userData,
        });
      }

      if (Object.keys(profileData).length > 0 || !existingProfile) {
        await tx.employeeProfile.upsert({
          where: { userId: id },
          update: profileData,
          create: {
            ...profileData,
            userId: id,
          },
        });
      }

      await logAudit(
        {
          actorId: req.user.id,
          action: 'EMPLOYEE_UPDATED',
          entity: 'EmployeeProfile',
          entityId: id,
          meta: {
            updatedFields: [...Object.keys(userData), ...Object.keys(profileData)],
          },
        },
        tx
      );

      const result = await tx.user.findUnique({
        where: { id },
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
      });

      if (hasSalaryChange && result?.profile) {
        await logAudit(
          {
            actorId: req.user.id,
            action: 'SALARY_CHANGED',
            entity: 'EmployeeProfile',
            entityId: id,
            meta: {
              basicSalary: result.profile.basicSalary,
              allowances: result.profile.allowances,
              deductions: result.profile.deductions,
              netSalary: result.profile.netSalary,
            },
          },
          tx
        );
      }

      return result;
    });

    const { attendanceMap, leaveSet } = await getTodayStatusMaps([id]);

    return successResponse(
      res,
      'Employee profile updated successfully',
      formatEmployeeRecord(updatedUser, attendanceMap, leaveSet)
    );
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/employees/:userId/status (HR only; soft deactivate/reactivate)
exports.updateEmployeeStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!isValidUuid(id)) {
      return next(new AppError('Invalid user id', 400));
    }

    if (id === req.user.id && isActive === false) {
      return next(new AppError('You cannot deactivate your own account', 403));
    }

    const existingUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });

    if (!existingUser) {
      return next(new AppError('Employee not found', 404));
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          isActive,
          deactivatedAt: isActive ? null : new Date(),
        },
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
      });

      await logAudit(
        {
          actorId: req.user.id,
          action: isActive ? 'EMPLOYEE_REACTIVATED' : 'EMPLOYEE_DEACTIVATED',
          entity: 'User',
          entityId: id,
          meta: { isActive },
        },
        tx
      );

      return user;
    });

    const { attendanceMap, leaveSet } = await getTodayStatusMaps([id]);

    return successResponse(
      res,
      isActive ? 'Employee reactivated successfully' : 'Employee deactivated successfully',
      formatEmployeeRecord(updatedUser, attendanceMap, leaveSet)
    );
  } catch (error) {
    return next(error);
  }
};

const handleDocumentList = async ({ res, next, targetUserId }) => {
  try {
    if (!isValidUuid(targetUserId)) {
      return next(new AppError('Invalid user id', 400));
    }

    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        profile: {
          include: {
            documents: {
              orderBy: { uploadedAt: 'desc' },
            },
          },
        },
      },
    });

    if (!user) {
      return next(new AppError('Employee not found', 404));
    }

    const documents = (user.profile?.documents || []).map(formatDocumentRecord);

    return successResponse(res, 'Documents fetched successfully', documents);
  } catch (error) {
    return next(error);
  }
};

const handleDocumentUpload = async ({
  req,
  res,
  next,
  targetUserId,
  allowedTypes,
  isHr,
}) => {
  try {
    if (!isValidUuid(targetUserId)) {
      safeUnlink(req.file?.path);
      return next(new AppError('Invalid user id', 400));
    }

    if (!req.file) {
      return next(
        new AppError('Please choose a document file (PDF, JPEG, PNG, or DOCX) to upload', 400)
      );
    }

    const documentType = String(req.body?.documentType || '').trim().toUpperCase();
    if (!allowedTypes.includes(documentType)) {
      safeUnlink(req.file.path);
      return next(
        new AppError(`documentType must be one of: ${allowedTypes.join(', ')}`, 400)
      );
    }

    const originalName =
      String(req.file.originalname || 'document')
        .replace(/[\r\n]/g, '')
        .trim() || 'document';

    const createdDoc = await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      });

      if (!targetUser) {
        throw new AppError('Employee not found', 404);
      }

      const profile = await ensureEmployeeProfile(tx, targetUserId);
      const docId = crypto.randomUUID();
      const storageKey = path.posix.join('documents', req.file.filename);

      const doc = await tx.document.create({
        data: {
          id: docId,
          profileId: profile.id,
          documentType,
          fileName: originalName,
          fileUrl: `/api/files/${docId}`,
          mimeType: req.file.mimetype,
          size: req.file.size,
          storageKey,
          uploadedById: req.user.id,
        },
      });

      await logAudit(
        {
          actorId: req.user.id,
          action: 'DOCUMENT_UPLOADED',
          entity: 'Document',
          entityId: docId,
          meta: {
            targetUserId,
            documentType,
            fileName: doc.fileName,
            size: doc.size,
            mimeType: doc.mimeType,
            hrUpload: isHr,
          },
        },
        tx
      );

      return doc;
    });

    return successResponse(
      res,
      'Document uploaded successfully',
      formatDocumentRecord(createdDoc),
      201
    );
  } catch (error) {
    safeUnlink(req.file?.path);
    return next(error);
  }
};

const handleDocumentDelete = async ({
  req,
  res,
  next,
  targetUserId,
  docId,
  isHr,
}) => {
  try {
    if (!isValidUuid(targetUserId) || !isValidUuid(docId)) {
      return next(new AppError('Invalid identifier', 400));
    }

    const doc = await prisma.document.findUnique({
      where: { id: docId },
      include: {
        profile: {
          select: { userId: true },
        },
      },
    });

    if (!doc) {
      return next(new AppError('Document not found', 404));
    }

    const docOwnerId = doc.profile?.userId;

    if (isHr) {
      if (docOwnerId !== targetUserId) {
        return next(new AppError('Document not found for this employee', 404));
      }
    } else {
      if (docOwnerId !== targetUserId) {
        return next(new AppError('Forbidden. You do not own this document.', 403));
      }

      if (!SELF_DELETABLE_DOCUMENT_TYPES.includes(doc.documentType)) {
        return next(
          new AppError(
            'Employees cannot delete HR-issued documents such as Offer Letters or Payslips',
            403
          )
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.document.delete({ where: { id: docId } });

      await logAudit(
        {
          actorId: req.user.id,
          action: 'DOCUMENT_DELETED',
          entity: 'Document',
          entityId: docId,
          meta: {
            targetUserId,
            documentType: doc.documentType,
            fileName: doc.fileName,
            hrDelete: isHr,
          },
        },
        tx
      );
    });

    safeUnlink(resolveStoredDocumentPath(doc.storageKey));

    return successResponse(res, 'Document deleted successfully', { id: docId });
  } catch (error) {
    return next(error);
  }
};

// POST /api/employees/me/avatar
exports.uploadMyAvatar = async (req, res, next) => {
  try {
    if (!req.file) {
      return next(
        new AppError('Please choose an image file (JPEG, PNG, or WEBP) to upload', 400)
      );
    }

    const userId = req.user.id;
    const nextAvatarUrl = `/uploads/avatars/${req.file.filename}`;
    let previousAvatarPath = null;

    const updatedUser = await prisma.$transaction(async (tx) => {
      const existing = await tx.employeeProfile.findUnique({
        where: { userId },
        select: { id: true, profilePicture: true },
      });

      previousAvatarPath = resolveStoredAvatarPath(existing?.profilePicture);

      await tx.employeeProfile.upsert({
        where: { userId },
        update: { profilePicture: nextAvatarUrl },
        create: {
          userId,
          profilePicture: nextAvatarUrl,
        },
      });

      await logAudit(
        {
          actorId: userId,
          action: 'AVATAR_UPDATED',
          entity: 'EmployeeProfile',
          entityId: userId,
          meta: { fileName: req.file.filename, size: req.file.size },
        },
        tx
      );

      return tx.user.findUnique({
        where: { id: userId },
        include: {
          profile: {
            include: {
              documents: true,
            },
          },
        },
      });
    });

    const newAvatarPath = path.resolve(AVATARS_DIR, req.file.filename);
    if (previousAvatarPath && previousAvatarPath !== newAvatarPath) {
      safeUnlink(previousAvatarPath);
    }

    return successResponse(
      res,
      'Profile photo updated successfully',
      formatEmployeeRecord(updatedUser)
    );
  } catch (error) {
    safeUnlink(req.file?.path);
    return next(error);
  }
};

// GET /api/employees/me/documents
exports.getMyDocuments = (req, res, next) =>
  handleDocumentList({ res, next, targetUserId: req.user.id });

// POST /api/employees/me/documents
exports.uploadMyDocument = (req, res, next) =>
  handleDocumentUpload({
    req,
    res,
    next,
    targetUserId: req.user.id,
    allowedTypes: SELF_ALLOWED_DOCUMENT_TYPES,
    isHr: false,
  });

// DELETE /api/employees/me/documents/:docId
exports.deleteMyDocument = (req, res, next) =>
  handleDocumentDelete({
    req,
    res,
    next,
    targetUserId: req.user.id,
    docId: req.params.docId,
    isHr: false,
  });

// GET /api/employees/:id/documents (HR only)
exports.getEmployeeDocuments = (req, res, next) =>
  handleDocumentList({ res, next, targetUserId: req.params.id });

// POST /api/employees/:id/documents (HR only)
exports.uploadEmployeeDocument = (req, res, next) =>
  handleDocumentUpload({
    req,
    res,
    next,
    targetUserId: req.params.id,
    allowedTypes: HR_ALLOWED_DOCUMENT_TYPES,
    isHr: true,
  });

// DELETE /api/employees/:id/documents/:docId (HR only)
exports.deleteEmployeeDocument = (req, res, next) =>
  handleDocumentDelete({
    req,
    res,
    next,
    targetUserId: req.params.id,
    docId: req.params.docId,
    isHr: true,
  });
