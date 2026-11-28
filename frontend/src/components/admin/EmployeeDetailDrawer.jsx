import React, { useMemo, useState } from 'react';
import {
  X,
  User,
  Briefcase,
  Wallet,
  FileText,
  Edit3,
  Save,
  Loader2,
  Mail,
} from 'lucide-react';
import { employeeService } from '../../services/employeeService';
import {
  buildJobFormState,
  buildPersonalFormState,
  buildSalaryFormState,
  extractApiError,
  formatDisplayDate,
  validatePersonalForm,
} from '../../lib/profileValidation';
import { formatCurrencyINR } from '../../lib/utils';
import { AvatarUpload } from '../common/AvatarUpload';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { DocumentsSection } from '../profile/DocumentsSection';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DatePicker } from '../ui/DatePicker';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Select } from '../ui/Select';
import { StatusBadge } from '../ui/StatusBadge';
import { Tabs } from '../ui/Tabs';
import { useToast } from '../../hooks/useToast';

const TABS = [
  { id: 'personal', label: 'Personal', icon: User },
  { id: 'job', label: 'Job', icon: Briefcase },
  { id: 'salary', label: 'Salary Summary', icon: Wallet },
  { id: 'documents', label: 'Documents', icon: FileText },
];

function DrawerReadField({ label, value }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium text-surface-400">{label}</p>
      <p className="text-sm font-medium text-surface-900 break-words">{value || '—'}</p>
    </div>
  );
}

function DrawerInner({ employee, loading, onClose, onEdit, onUpdated }) {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('personal');
  const [editingTab, setEditingTab] = useState(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const [personalForm, setPersonalForm] = useState(() =>
    buildPersonalFormState(employee, { includeIdentity: true })
  );
  const [jobForm, setJobForm] = useState(() => buildJobFormState(employee));
  const [salaryForm, setSalaryForm] = useState(() => buildSalaryFormState(employee));
  const [pendingAction, setPendingAction] = useState(null);

  const syncFormsFromEmployee = (emp) => {
    setPersonalForm(buildPersonalFormState(emp, { includeIdentity: true }));
    setJobForm(buildJobFormState(emp));
    setSalaryForm(buildSalaryFormState(emp));
    setFieldErrors({});
  };

  const isEditingDirty = useMemo(() => {
    if (!employee || !editingTab) return false;
    if (editingTab === 'personal') {
      const saved = buildPersonalFormState(employee, { includeIdentity: true });
      return Object.keys(saved).some((k) => personalForm[k] !== saved[k]);
    }
    if (editingTab === 'job') {
      const saved = buildJobFormState(employee);
      return Object.keys(saved).some((k) => jobForm[k] !== saved[k]);
    }
    if (editingTab === 'salary') {
      const saved = buildSalaryFormState(employee);
      return Object.keys(saved).some((k) => String(salaryForm[k]) !== String(saved[k]));
    }
    return false;
  }, [employee, editingTab, personalForm, jobForm, salaryForm]);

  const user = employee?.user || {};
  const userId = user.id || employee?.userId;
  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Employee';

  const requestGuardedAction = (action) => {
    if (isEditingDirty) {
      setPendingAction(() => action);
      return;
    }
    action();
  };

  const handleTabClick = (nextTab) => {
    if (nextTab === activeTab) return;
    requestGuardedAction(() => {
      setEditingTab(null);
      syncFormsFromEmployee(employee);
      setActiveTab(nextTab);
    });
  };

  const handleCloseDrawer = () => {
    requestGuardedAction(() => {
      setEditingTab(null);
      onClose?.();
    });
  };

  const handleStartEdit = (tab) => {
    syncFormsFromEmployee(employee);
    setEditingTab(tab);
  };

  const handleCancelEdit = () => {
    requestGuardedAction(() => {
      setEditingTab(null);
      syncFormsFromEmployee(employee);
    });
  };

  const handleSaveTab = async (e) => {
    e.preventDefault();
    if (!employee || !userId) return;

    let payload = {};
    const errors = {};

    if (activeTab === 'personal') {
      Object.assign(errors, validatePersonalForm(personalForm, { includeIdentity: true }));
      payload = Object.fromEntries(
        Object.entries(personalForm).map(([k, v]) => [k, v === '' ? null : v])
      );
    } else if (activeTab === 'job') {
      payload = Object.fromEntries(
        Object.entries(jobForm).map(([k, v]) => [k, v === '' ? null : v])
      );
    } else if (activeTab === 'salary') {
      ['basicSalary', 'allowances', 'deductions'].forEach((field) => {
        const val = salaryForm[field];
        if (val !== '' && val !== null) {
          const num = Number(val);
          if (!Number.isFinite(num) || num < 0) {
            errors[field] = 'Must be a non-negative number';
          }
        }
      });
      payload = {
        basicSalary: salaryForm.basicSalary === '' ? null : Number(salaryForm.basicSalary),
        allowances: salaryForm.allowances === '' ? null : Number(salaryForm.allowances),
        deductions: salaryForm.deductions === '' ? null : Number(salaryForm.deductions),
        salaryEffectiveDate: salaryForm.salaryEffectiveDate || null,
      };
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error('Please correct the validation errors.', 'Validation Error');
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const res = await employeeService.updateEmployee(userId, payload);
      setEditingTab(null);
      syncFormsFromEmployee(res.data);
      onUpdated?.(res.data);
      toast.success('Employee profile updated.', 'Changes Saved');
    } catch (err) {
      const { message, fieldErrors: serverErrors } = extractApiError(
        err,
        'Failed to update employee profile.'
      );
      if (serverErrors) {
        setFieldErrors(serverErrors);
      }
      toast.error(message, 'Update Failed');
    } finally {
      setSaving(false);
    }
  };

  const liveSalaryPreview =
    Number(
      editingTab === 'salary' ? salaryForm.basicSalary || 0 : employee?.basicSalary || 0
    ) +
    Number(
      editingTab === 'salary' ? salaryForm.allowances || 0 : employee?.allowances || 0
    ) -
    Number(
      editingTab === 'salary' ? salaryForm.deductions || 0 : employee?.deductions || 0
    );

  const tabItems = TABS.map((t) => ({
    ...t,
    count: t.id === 'documents' ? employee?.documents?.length || 0 : undefined,
  }));

  return (
    <>
      <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-surface-100 bg-surface-50/50">
        <div className="flex items-center gap-4 min-w-0">
          <AvatarUpload
            src={employee?.profilePicture}
            name={fullName}
            size="lg"
            editable={false}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-surface-900 truncate">{fullName}</h2>
              {employee?.employeeId && (
                <Badge variant="primary">{employee.employeeId}</Badge>
              )}
              <StatusBadge status={user.isActive !== false ? 'ACTIVE' : 'INACTIVE'} />
            </div>
            <p className="text-xs font-medium text-surface-500 mt-0.5 truncate">
              {employee?.designation || 'Employee'}
              {employee?.department ? ` · ${employee.department}` : ''}
            </p>
            <p className="text-xs text-surface-500 flex items-center gap-1 mt-1 truncate">
              <Mail size={12} aria-hidden="true" /> {user.email || '—'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onEdit && employee && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                requestGuardedAction(() => {
                  setEditingTab(null);
                  onEdit(employee);
                })
              }
              className="hidden sm:inline-flex bg-white text-xs h-8 px-3"
            >
              Full Modal
            </Button>
          )}
          <button
            type="button"
            onClick={handleCloseDrawer}
            className="p-2 rounded-full text-surface-400 hover:bg-surface-100 hover:text-surface-700 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500"
            aria-label="Close drawer"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="px-6 bg-white shrink-0">
        <Tabs
          items={tabItems}
          activeKey={activeTab}
          onChange={handleTabClick}
          ariaLabel="Employee details tabs"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading || !employee ? (
          <div className="flex items-center justify-center py-16 text-surface-500 gap-2 text-sm">
            <Loader2 size={18} className="animate-spin text-brand-600" />
            Loading employee details...
          </div>
        ) : (
          <>
            {activeTab === 'personal' && (
              <form onSubmit={handleSaveTab} className="space-y-5" noValidate>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-surface-500">
                    Personal &amp; Emergency Details
                  </h3>
                  {editingTab !== 'personal' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleStartEdit('personal')}
                      className="gap-1.5 h-8 bg-white"
                    >
                      <Edit3 size={13} /> Edit Personal
                    </Button>
                  )}
                </div>

                {editingTab === 'personal' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="drawer-firstName">First Name</Label>
                      <Input
                        id="drawer-firstName"
                        value={personalForm.firstName}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, firstName: e.target.value }))
                        }
                      />
                      {fieldErrors.firstName && (
                        <p className="text-xs text-red-600">{fieldErrors.firstName}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-lastName">Last Name</Label>
                      <Input
                        id="drawer-lastName"
                        value={personalForm.lastName}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, lastName: e.target.value }))
                        }
                      />
                      {fieldErrors.lastName && (
                        <p className="text-xs text-red-600">{fieldErrors.lastName}</p>
                      )}
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="drawer-email">Work Email</Label>
                      <Input
                        id="drawer-email"
                        type="email"
                        value={personalForm.email}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, email: e.target.value }))
                        }
                      />
                      {fieldErrors.email && (
                        <p className="text-xs text-red-600">{fieldErrors.email}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-phone">Phone</Label>
                      <Input
                        id="drawer-phone"
                        type="tel"
                        value={personalForm.phone}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, phone: e.target.value }))
                        }
                      />
                      {fieldErrors.phone && (
                        <p className="text-xs text-red-600">{fieldErrors.phone}</p>
                      )}
                    </div>
                    <DatePicker
                      id="drawer-dob"
                      label="Date of Birth"
                      value={personalForm.dateOfBirth}
                      onChange={(e) =>
                        setPersonalForm((p) => ({ ...p, dateOfBirth: e.target.value }))
                      }
                      error={fieldErrors.dateOfBirth}
                    />
                    <Select
                      id="drawer-gender"
                      label="Gender"
                      value={personalForm.gender}
                      onChange={(e) =>
                        setPersonalForm((p) => ({ ...p, gender: e.target.value }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </Select>
                    <Select
                      id="drawer-maritalStatus"
                      label="Marital Status"
                      value={personalForm.maritalStatus}
                      onChange={(e) =>
                        setPersonalForm((p) => ({ ...p, maritalStatus: e.target.value }))
                      }
                    >
                      <option value="">Select</option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widowed">Widowed</option>
                    </Select>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="drawer-address">Address</Label>
                      <Input
                        id="drawer-address"
                        value={personalForm.address}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, address: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-city">City</Label>
                      <Input
                        id="drawer-city"
                        value={personalForm.city}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, city: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-state">State</Label>
                      <Input
                        id="drawer-state"
                        value={personalForm.state}
                        onChange={(e) =>
                          setPersonalForm((p) => ({ ...p, state: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-ecName">Emergency Contact Name</Label>
                      <Input
                        id="drawer-ecName"
                        value={personalForm.emergencyContactName}
                        onChange={(e) =>
                          setPersonalForm((p) => ({
                            ...p,
                            emergencyContactName: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-ecPhone">Emergency Contact Phone</Label>
                      <Input
                        id="drawer-ecPhone"
                        type="tel"
                        value={personalForm.emergencyContactPhone}
                        onChange={(e) =>
                          setPersonalForm((p) => ({
                            ...p,
                            emergencyContactPhone: e.target.value,
                          }))
                        }
                      />
                      {fieldErrors.emergencyContactPhone && (
                        <p className="text-xs text-red-600">
                          {fieldErrors.emergencyContactPhone}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="drawer-ecEmail">Emergency Contact Email</Label>
                      <Input
                        id="drawer-ecEmail"
                        type="email"
                        value={personalForm.emergencyContactEmail}
                        onChange={(e) =>
                          setPersonalForm((p) => ({
                            ...p,
                            emergencyContactEmail: e.target.value,
                          }))
                        }
                      />
                      {fieldErrors.emergencyContactEmail && (
                        <p className="text-xs text-red-600">
                          {fieldErrors.emergencyContactEmail}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-surface-100">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancelEdit}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={saving} className="gap-1.5">
                        {saving ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Save size={14} />
                        )}
                        Save Personal
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 rounded-2xl border border-surface-100 bg-surface-50/40 p-5">
                    <DrawerReadField label="Full Name" value={fullName} />
                    <DrawerReadField label="Email" value={user.email} />
                    <DrawerReadField label="Phone" value={employee.phone} />
                    <DrawerReadField
                      label="Date of Birth"
                      value={formatDisplayDate(employee.dateOfBirth)}
                    />
                    <DrawerReadField label="Gender" value={employee.gender} />
                    <DrawerReadField label="Marital Status" value={employee.maritalStatus} />
                    <div className="sm:col-span-2">
                      <DrawerReadField
                        label="Address"
                        value={[employee.address, employee.city, employee.state]
                          .filter(Boolean)
                          .join(', ')}
                      />
                    </div>
                    <DrawerReadField
                      label="Emergency Contact"
                      value={employee.emergencyContactName}
                    />
                    <DrawerReadField
                      label="Emergency Phone"
                      value={employee.emergencyContactPhone}
                    />
                    <div className="sm:col-span-2">
                      <DrawerReadField
                        label="Emergency Email"
                        value={employee.emergencyContactEmail}
                      />
                    </div>
                  </div>
                )}
              </form>
            )}

            {activeTab === 'job' && (
              <form onSubmit={handleSaveTab} className="space-y-5" noValidate>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-surface-500">
                    Job &amp; Role Assignment
                  </h3>
                  {editingTab !== 'job' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleStartEdit('job')}
                      className="gap-1.5 h-8 bg-white"
                    >
                      <Edit3 size={13} /> Edit Job Details
                    </Button>
                  )}
                </div>

                {editingTab === 'job' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="drawer-empId">Employee Code</Label>
                      <Input
                        id="drawer-empId"
                        value={jobForm.employeeId}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, employeeId: e.target.value }))
                        }
                      />
                    </div>
                    <Select
                      id="drawer-role"
                      label="System Role"
                      value={jobForm.role}
                      onChange={(e) => setJobForm((p) => ({ ...p, role: e.target.value }))}
                    >
                      <option value="EMPLOYEE">Employee</option>
                      <option value="HR">HR Administrator</option>
                    </Select>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-dept">Department</Label>
                      <Input
                        id="drawer-dept"
                        value={jobForm.department}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, department: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-desig">Designation</Label>
                      <Input
                        id="drawer-desig"
                        value={jobForm.designation}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, designation: e.target.value }))
                        }
                      />
                    </div>
                    <Select
                      id="drawer-empType"
                      label="Employment Type"
                      value={jobForm.employmentType}
                      onChange={(e) =>
                        setJobForm((p) => ({ ...p, employmentType: e.target.value }))
                      }
                    >
                      <option value="">Select type</option>
                      <option value="Full-Time">Full-Time</option>
                      <option value="Part-Time">Part-Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Intern">Intern</option>
                    </Select>
                    <DatePicker
                      id="drawer-joiningDate"
                      label="Joining Date"
                      value={jobForm.joiningDate}
                      onChange={(e) =>
                        setJobForm((p) => ({ ...p, joiningDate: e.target.value }))
                      }
                    />
                    <div className="space-y-1">
                      <Label htmlFor="drawer-manager">Reporting Manager</Label>
                      <Input
                        id="drawer-manager"
                        value={jobForm.manager}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, manager: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-location">Work Location</Label>
                      <Input
                        id="drawer-location"
                        value={jobForm.location}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, location: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-probation">Probation Period</Label>
                      <Input
                        id="drawer-probation"
                        value={jobForm.probationPeriod}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, probationPeriod: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-notice">Notice Period</Label>
                      <Input
                        id="drawer-notice"
                        value={jobForm.noticePeriod}
                        onChange={(e) =>
                          setJobForm((p) => ({ ...p, noticePeriod: e.target.value }))
                        }
                      />
                    </div>

                    <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-surface-100">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancelEdit}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={saving} className="gap-1.5">
                        {saving ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Save size={14} />
                        )}
                        Save Job Details
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 rounded-2xl border border-surface-100 bg-surface-50/40 p-5">
                    <DrawerReadField label="Employee ID" value={employee.employeeId} />
                    <DrawerReadField label="Role" value={user.role} />
                    <DrawerReadField label="Department" value={employee.department} />
                    <DrawerReadField label="Designation" value={employee.designation} />
                    <DrawerReadField label="Employment Type" value={employee.employmentType} />
                    <DrawerReadField
                      label="Joining Date"
                      value={formatDisplayDate(employee.joiningDate)}
                    />
                    <DrawerReadField label="Manager" value={employee.manager} />
                    <DrawerReadField label="Location" value={employee.location} />
                    <DrawerReadField label="Probation Period" value={employee.probationPeriod} />
                    <DrawerReadField label="Notice Period" value={employee.noticePeriod} />
                  </div>
                )}
              </form>
            )}

            {activeTab === 'salary' && (
              <form onSubmit={handleSaveTab} className="space-y-5" noValidate>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-surface-500">
                    Compensation Structure
                  </h3>
                  {editingTab !== 'salary' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleStartEdit('salary')}
                      className="gap-1.5 h-8 bg-white"
                    >
                      <Edit3 size={13} /> Edit Salary
                    </Button>
                  )}
                </div>

                {editingTab === 'salary' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="drawer-basic">Basic Salary (INR)</Label>
                      <Input
                        id="drawer-basic"
                        type="number"
                        min="0"
                        step="0.01"
                        value={salaryForm.basicSalary}
                        onChange={(e) =>
                          setSalaryForm((p) => ({ ...p, basicSalary: e.target.value }))
                        }
                      />
                      {fieldErrors.basicSalary && (
                        <p className="text-xs text-red-600">{fieldErrors.basicSalary}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-allowances">Allowances (INR)</Label>
                      <Input
                        id="drawer-allowances"
                        type="number"
                        min="0"
                        step="0.01"
                        value={salaryForm.allowances}
                        onChange={(e) =>
                          setSalaryForm((p) => ({ ...p, allowances: e.target.value }))
                        }
                      />
                      {fieldErrors.allowances && (
                        <p className="text-xs text-red-600">{fieldErrors.allowances}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="drawer-deductions">Fixed Deductions (INR)</Label>
                      <Input
                        id="drawer-deductions"
                        type="number"
                        min="0"
                        step="0.01"
                        value={salaryForm.deductions}
                        onChange={(e) =>
                          setSalaryForm((p) => ({ ...p, deductions: e.target.value }))
                        }
                      />
                      {fieldErrors.deductions && (
                        <p className="text-xs text-red-600">{fieldErrors.deductions}</p>
                      )}
                    </div>
                    <DatePicker
                      id="drawer-salEff"
                      label="Effective Date"
                      value={salaryForm.salaryEffectiveDate}
                      onChange={(e) =>
                        setSalaryForm((p) => ({
                          ...p,
                          salaryEffectiveDate: e.target.value,
                        }))
                      }
                    />

                    <div className="sm:col-span-2 rounded-xl bg-brand-50/70 border border-brand-200 px-4 py-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-brand-700">
                        Calculated Net Monthly Structure
                      </span>
                      <span className="text-lg font-bold text-brand-900">
                        {formatCurrencyINR(liveSalaryPreview)}
                      </span>
                    </div>

                    <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-surface-100">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancelEdit}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={saving} className="gap-1.5">
                        {saving ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Save size={14} />
                        )}
                        Save Salary
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-surface-200 bg-surface-50/60 p-4">
                        <p className="text-xs text-surface-500">Basic Salary</p>
                        <p className="text-lg font-bold text-surface-900 mt-1">
                          {employee.basicSalary != null
                            ? formatCurrencyINR(employee.basicSalary)
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-surface-200 bg-surface-50/60 p-4">
                        <p className="text-xs text-surface-500">Allowances</p>
                        <p className="text-lg font-bold text-green-700 mt-1">
                          {employee.allowances != null
                            ? formatCurrencyINR(employee.allowances)
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-surface-200 bg-surface-50/60 p-4">
                        <p className="text-xs text-surface-500">Deductions</p>
                        <p className="text-lg font-bold text-red-600 mt-1">
                          {employee.deductions != null
                            ? formatCurrencyINR(employee.deductions)
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
                        <p className="text-xs font-semibold text-brand-700">
                          Net Monthly Salary
                        </p>
                        <p className="text-lg font-bold text-brand-900 mt-1">
                          {employee.basicSalary != null
                            ? formatCurrencyINR(employee.netSalary ?? liveSalaryPreview)
                            : '—'}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-surface-500">
                      Effective Date:{' '}
                      <strong className="text-surface-700">
                        {formatDisplayDate(employee.salaryEffectiveDate)}
                      </strong>
                    </p>
                  </div>
                )}
              </form>
            )}

            {activeTab === 'documents' && (
              <DocumentsSection
                mode="hr"
                employeeId={userId}
                documents={employee.documents || []}
                onDocumentsChange={(nextDocs) => {
                  onUpdated?.({ ...employee, documents: nextDocs });
                }}
              />
            )}
          </>
        )}
      </div>

      <ConfirmationDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={() => {
          const action = pendingAction;
          setPendingAction(null);
          action?.();
        }}
        title="Discard unsaved changes?"
        message="You have unsaved edits for this employee. Continuing will discard them."
        confirmText="Discard Changes"
        cancelText="Keep Editing"
        variant="danger"
      />
    </>
  );
}

export function EmployeeDetailDrawer({
  isOpen,
  employee,
  loading,
  onClose,
  onEdit,
  onUpdated,
}) {
  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Employee details panel"
      size="2xl"
    >
      {isOpen && (
        <DrawerInner
          key={employee?.user?.id || employee?.userId || 'loading'}
          employee={employee}
          loading={loading}
          onClose={onClose}
          onEdit={onEdit}
          onUpdated={onUpdated}
        />
      )}
    </Drawer>
  );
}
