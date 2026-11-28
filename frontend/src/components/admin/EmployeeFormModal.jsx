import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { DatePicker } from '../ui/DatePicker';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { extractApiError } from '../../lib/errorUtils';
import {
  isValidEmailAddress,
  isValidPhoneNumber,
  validateDateOfBirthValue,
} from '../../lib/profileValidation';

const toDateInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
};

const toNumInput = (val) => (val === null || val === undefined ? '' : String(val));

const buildInitialForm = (mode, employee) => {
  if (mode === 'edit' && employee) {
    return {
      firstName: employee.user?.firstName || '',
      lastName: employee.user?.lastName || '',
      email: employee.user?.email || '',
      role: employee.user?.role || 'EMPLOYEE',
      department: employee.department || '',
      designation: employee.designation || '',
      joiningDate: toDateInput(employee.joiningDate),
      employmentType: employee.employmentType || '',
      manager: employee.manager || '',
      location: employee.location || '',
      probationPeriod: employee.probationPeriod || '',
      noticePeriod: employee.noticePeriod || '',
      phone: employee.phone || '',
      address: employee.address || '',
      city: employee.city || '',
      state: employee.state || '',
      dateOfBirth: toDateInput(employee.dateOfBirth),
      gender: employee.gender || '',
      maritalStatus: employee.maritalStatus || '',
      emergencyContactName: employee.emergencyContactName || '',
      emergencyContactPhone: employee.emergencyContactPhone || '',
      emergencyContactEmail: employee.emergencyContactEmail || '',
      basicSalary: toNumInput(employee.basicSalary),
      allowances: toNumInput(employee.allowances),
      deductions: toNumInput(employee.deductions),
      salaryEffectiveDate: toDateInput(employee.salaryEffectiveDate),
    };
  }

  return {
    firstName: '',
    lastName: '',
    email: '',
    role: 'EMPLOYEE',
    department: '',
    designation: '',
    joiningDate: new Date().toISOString().split('T')[0],
    employmentType: 'Full-time',
    manager: '',
    location: '',
    probationPeriod: '',
    noticePeriod: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    dateOfBirth: '',
    gender: '',
    maritalStatus: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactEmail: '',
    basicSalary: '',
    allowances: '',
    deductions: '',
    salaryEffectiveDate: '',
  };
};

export function EmployeeFormModal({
  isOpen,
  mode = 'create',
  employee = null,
  currentUserId = null,
  onClose,
  onSubmit,
  isSubmitting = false,
}) {
  const [form, setForm] = useState(() => buildInitialForm(mode, employee));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  const isEditingSelf = mode === 'edit' && employee?.user?.id === currentUserId;

  const validate = () => {
    const nextErrors = {};
    if (!form.firstName.trim()) nextErrors.firstName = 'First name is required';
    if (!form.lastName.trim()) nextErrors.lastName = 'Last name is required';
    if (!form.email.trim() || !isValidEmailAddress(form.email)) {
      nextErrors.email = 'Valid email is required';
    }
    if (!isValidPhoneNumber(form.phone)) {
      nextErrors.phone = 'Enter a valid phone number (7-15 digits)';
    }
    const dobErr = validateDateOfBirthValue(form.dateOfBirth);
    if (dobErr) nextErrors.dateOfBirth = dobErr;
    if (!isValidPhoneNumber(form.emergencyContactPhone)) {
      nextErrors.emergencyContactPhone = 'Enter a valid phone number (7-15 digits)';
    }
    if (form.emergencyContactEmail && !isValidEmailAddress(form.emergencyContactEmail)) {
      nextErrors.emergencyContactEmail = 'Valid email is required';
    }
    ['basicSalary', 'allowances', 'deductions'].forEach((field) => {
      if (form[field] !== '' && (Number.isNaN(Number(form[field])) || Number(form[field]) < 0)) {
        nextErrors[field] = 'Must be a non-negative number';
      }
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim().toLowerCase(),
      role: form.role,
      department: form.department.trim() || null,
      designation: form.designation.trim() || null,
      joiningDate: form.joiningDate || null,
      employmentType: form.employmentType.trim() || null,
      manager: form.manager.trim() || null,
      location: form.location.trim() || null,
    };

    if (mode === 'edit') {
      payload.probationPeriod = form.probationPeriod.trim() || null;
      payload.noticePeriod = form.noticePeriod.trim() || null;
      payload.phone = form.phone.trim() || null;
      payload.address = form.address.trim() || null;
      payload.city = form.city.trim() || null;
      payload.state = form.state.trim() || null;
      payload.dateOfBirth = form.dateOfBirth || null;
      payload.gender = form.gender.trim() || null;
      payload.maritalStatus = form.maritalStatus.trim() || null;
      payload.emergencyContactName = form.emergencyContactName.trim() || null;
      payload.emergencyContactPhone = form.emergencyContactPhone.trim() || null;
      payload.emergencyContactEmail = form.emergencyContactEmail.trim() || null;
      if (form.salaryEffectiveDate) {
        payload.salaryEffectiveDate = form.salaryEffectiveDate;
      }
    }

    if (form.basicSalary !== '') payload.basicSalary = Number(form.basicSalary);
    if (form.allowances !== '') payload.allowances = Number(form.allowances);
    if (form.deductions !== '') payload.deductions = Number(form.deductions);

    try {
      await onSubmit(payload);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to save employee.');
      setSubmitError(parsed.message);
      if (parsed.fieldErrors) {
        setErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
      }
    }
  };

  const previewNet =
    (Number(form.basicSalary) || 0) +
    (Number(form.allowances) || 0) -
    (Number(form.deductions) || 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isSubmitting}
      size="xl"
      title={mode === 'edit' ? 'Edit Employee' : 'Add Employee'}
      description={
        mode === 'edit'
          ? `${employee?.employeeId || 'Employee'} • Update profile, role, and compensation`
          : 'Auto-generates an Employee ID and emails temporary login credentials.'
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-6" noValidate>
        {submitError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm font-medium"
          >
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="emp-firstName">
              First Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="emp-firstName"
              value={form.firstName}
              onChange={(e) => handleChange('firstName', e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors.firstName)}
              className={errors.firstName ? 'border-red-500' : ''}
            />
            {errors.firstName && <p className="text-xs text-red-600">{errors.firstName}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-lastName">
              Last Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="emp-lastName"
              value={form.lastName}
              onChange={(e) => handleChange('lastName', e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors.lastName)}
              className={errors.lastName ? 'border-red-500' : ''}
            />
            {errors.lastName && <p className="text-xs text-red-600">{errors.lastName}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-email">
              Email Address <span className="text-red-500">*</span>
            </Label>
            <Input
              id="emp-email"
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors.email)}
              className={errors.email ? 'border-red-500' : ''}
            />
            {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
          </div>

          <div className="space-y-1.5">
            <Select
              id="emp-role"
              label="Role"
              value={form.role}
              onChange={(e) => handleChange('role', e.target.value)}
              disabled={isSubmitting || isEditingSelf}
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="HR">HR</option>
            </Select>
            {isEditingSelf && (
              <p className="text-xs text-surface-500">You cannot change your own HR role.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-department">Department</Label>
            <Input
              id="emp-department"
              placeholder="Engineering"
              value={form.department}
              onChange={(e) => handleChange('department', e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-designation">Job Title / Designation</Label>
            <Input
              id="emp-designation"
              placeholder="Software Engineer"
              value={form.designation}
              onChange={(e) => handleChange('designation', e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <Select
            id="emp-employmentType"
            label="Employment Type"
            value={form.employmentType}
            onChange={(e) => handleChange('employmentType', e.target.value)}
            disabled={isSubmitting}
          >
            <option value="">Select type</option>
            <option value="Full-time">Full-time</option>
            <option value="Part-time">Part-time</option>
            <option value="Contract">Contract</option>
            <option value="Intern">Intern</option>
          </Select>

          <DatePicker
            id="emp-joiningDate"
            label="Joining Date"
            value={form.joiningDate}
            onChange={(e) => handleChange('joiningDate', e.target.value)}
            disabled={isSubmitting}
          />

          <div className="space-y-1.5">
            <Label htmlFor="emp-manager">Manager</Label>
            <Input
              id="emp-manager"
              placeholder="Priya Nair"
              value={form.manager}
              onChange={(e) => handleChange('manager', e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-location">Location</Label>
            <Input
              id="emp-location"
              placeholder="Bengaluru"
              value={form.location}
              onChange={(e) => handleChange('location', e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          {mode === 'edit' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="emp-probationPeriod">Probation Period</Label>
                <Input
                  id="emp-probationPeriod"
                  placeholder="3 months"
                  value={form.probationPeriod}
                  onChange={(e) => handleChange('probationPeriod', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-noticePeriod">Notice Period</Label>
                <Input
                  id="emp-noticePeriod"
                  placeholder="60 days"
                  value={form.noticePeriod}
                  onChange={(e) => handleChange('noticePeriod', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </>
          )}
        </div>

        {mode === 'edit' && (
          <div className="border-t border-surface-100 pt-5 space-y-4">
            <h3 className="text-sm font-bold text-surface-800 uppercase tracking-wider">
              Personal &amp; Contact Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="emp-phone">Phone</Label>
                <Input
                  id="emp-phone"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(errors.phone)}
                  className={errors.phone ? 'border-red-500' : ''}
                />
                {errors.phone && <p className="text-xs text-red-600">{errors.phone}</p>}
              </div>
              <DatePicker
                id="emp-dateOfBirth"
                label="Date of Birth"
                value={form.dateOfBirth}
                onChange={(e) => handleChange('dateOfBirth', e.target.value)}
                disabled={isSubmitting}
                error={errors.dateOfBirth}
              />
              <div className="space-y-1.5">
                <Label htmlFor="emp-gender">Gender</Label>
                <Input
                  id="emp-gender"
                  value={form.gender}
                  onChange={(e) => handleChange('gender', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-maritalStatus">Marital Status</Label>
                <Input
                  id="emp-maritalStatus"
                  value={form.maritalStatus}
                  onChange={(e) => handleChange('maritalStatus', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-city">City</Label>
                <Input
                  id="emp-city"
                  value={form.city}
                  onChange={(e) => handleChange('city', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-state">State</Label>
                <Input
                  id="emp-state"
                  value={form.state}
                  onChange={(e) => handleChange('state', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="emp-address">Address</Label>
                <Input
                  id="emp-address"
                  value={form.address}
                  onChange={(e) => handleChange('address', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-emergencyName">Emergency Contact Name</Label>
                <Input
                  id="emp-emergencyName"
                  value={form.emergencyContactName}
                  onChange={(e) => handleChange('emergencyContactName', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-emergencyPhone">Emergency Contact Phone</Label>
                <Input
                  id="emp-emergencyPhone"
                  value={form.emergencyContactPhone}
                  onChange={(e) => handleChange('emergencyContactPhone', e.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(errors.emergencyContactPhone)}
                  className={errors.emergencyContactPhone ? 'border-red-500' : ''}
                />
                {errors.emergencyContactPhone && (
                  <p className="text-xs text-red-600">{errors.emergencyContactPhone}</p>
                )}
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="emp-emergencyEmail">Emergency Contact Email</Label>
                <Input
                  id="emp-emergencyEmail"
                  type="email"
                  value={form.emergencyContactEmail}
                  onChange={(e) => handleChange('emergencyContactEmail', e.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(errors.emergencyContactEmail)}
                  className={errors.emergencyContactEmail ? 'border-red-500' : ''}
                />
                {errors.emergencyContactEmail && (
                  <p className="text-xs text-red-600">{errors.emergencyContactEmail}</p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-surface-100 pt-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-surface-800 uppercase tracking-wider">
              Compensation (Monthly INR)
            </h3>
            <span className="text-sm font-semibold text-brand-700">
              Net: ₹{previewNet.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="emp-basicSalary">Basic Salary</Label>
              <Input
                id="emp-basicSalary"
                type="number"
                min="0"
                placeholder="60000"
                value={form.basicSalary}
                onChange={(e) => handleChange('basicSalary', e.target.value)}
                disabled={isSubmitting}
                className={errors.basicSalary ? 'border-red-500' : ''}
              />
              {errors.basicSalary && (
                <p className="text-xs text-red-600">{errors.basicSalary}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-allowances">Allowances</Label>
              <Input
                id="emp-allowances"
                type="number"
                min="0"
                placeholder="15000"
                value={form.allowances}
                onChange={(e) => handleChange('allowances', e.target.value)}
                disabled={isSubmitting}
                className={errors.allowances ? 'border-red-500' : ''}
              />
              {errors.allowances && (
                <p className="text-xs text-red-600">{errors.allowances}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-deductions">Deductions</Label>
              <Input
                id="emp-deductions"
                type="number"
                min="0"
                placeholder="5000"
                value={form.deductions}
                onChange={(e) => handleChange('deductions', e.target.value)}
                disabled={isSubmitting}
                className={errors.deductions ? 'border-red-500' : ''}
              />
              {errors.deductions && (
                <p className="text-xs text-red-600">{errors.deductions}</p>
              )}
            </div>

            {mode === 'edit' && (
              <div className="sm:col-span-3">
                <DatePicker
                  id="emp-salaryEffectiveDate"
                  label="Salary Effective Date"
                  value={form.salaryEffectiveDate}
                  onChange={(e) => handleChange('salaryEffectiveDate', e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-3 pt-4 border-t border-surface-100">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={isSubmitting}>
            {isSubmitting
              ? 'Saving...'
              : mode === 'edit'
              ? 'Save Changes'
              : 'Create Employee'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
