import { extractApiError } from './errorUtils';

export { extractApiError };

export const isValidPhoneNumber = (value) => {
  if (!value) return true;
  const trimmed = String(value).trim();
  if (!/^[+]?[\d\s()-]{7,20}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
};

export const isValidEmailAddress = (value) => {
  if (!value) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim());
};

export const validateDateOfBirthValue = (value) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Must be a valid date';
  }
  const today = new Date();
  if (parsed > today) {
    return 'Date of birth cannot be in the future';
  }
  if (parsed < new Date('1900-01-01T00:00:00.000Z')) {
    return 'Date of birth must be after 1900';
  }
  return '';
};

export const toDateInputValue = (value) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().split('T')[0];
};

export const formatDisplayDate = (value) => {
  if (!value) return 'Not provided';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Not provided';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const buildPersonalFormState = (profile, { includeIdentity = false } = {}) => {
  const base = {
    phone: profile?.phone || '',
    dateOfBirth: toDateInputValue(profile?.dateOfBirth),
    gender: profile?.gender || '',
    maritalStatus: profile?.maritalStatus || '',
    address: profile?.address || '',
    city: profile?.city || '',
    state: profile?.state || '',
    emergencyContactName: profile?.emergencyContactName || '',
    emergencyContactPhone: profile?.emergencyContactPhone || '',
    emergencyContactEmail: profile?.emergencyContactEmail || '',
  };

  if (includeIdentity) {
    return {
      firstName: profile?.user?.firstName || '',
      lastName: profile?.user?.lastName || '',
      email: profile?.user?.email || '',
      ...base,
    };
  }

  return base;
};

export const validatePersonalForm = (form, { includeIdentity = false } = {}) => {
  const errors = {};

  if (includeIdentity) {
    if (!form.firstName?.trim()) errors.firstName = 'First name is required';
    if (!form.lastName?.trim()) errors.lastName = 'Last name is required';
    if (!form.email?.trim() || !isValidEmailAddress(form.email)) {
      errors.email = 'Must be a valid email address';
    }
  }

  if (!isValidPhoneNumber(form.phone)) {
    errors.phone = 'Enter a valid phone number (7-15 digits)';
  }

  const dobError = validateDateOfBirthValue(form.dateOfBirth);
  if (dobError) {
    errors.dateOfBirth = dobError;
  }

  if (!isValidPhoneNumber(form.emergencyContactPhone)) {
    errors.emergencyContactPhone = 'Enter a valid phone number (7-15 digits)';
  }

  if (form.emergencyContactEmail && !isValidEmailAddress(form.emergencyContactEmail)) {
    errors.emergencyContactEmail = 'Enter a valid email address';
  }

  return errors;
};

export const buildJobFormState = (profile) => ({
  role: profile?.user?.role || 'EMPLOYEE',
  employeeId: profile?.employeeId || '',
  department: profile?.department || '',
  designation: profile?.designation || '',
  joiningDate: toDateInputValue(profile?.joiningDate),
  employmentType: profile?.employmentType || '',
  manager: profile?.manager || '',
  location: profile?.location || '',
  probationPeriod: profile?.probationPeriod || '',
  noticePeriod: profile?.noticePeriod || '',
});

export const buildSalaryFormState = (profile) => ({
  basicSalary: profile?.basicSalary ?? '',
  allowances: profile?.allowances ?? '',
  deductions: profile?.deductions ?? '',
  salaryEffectiveDate: toDateInputValue(profile?.salaryEffectiveDate),
});
