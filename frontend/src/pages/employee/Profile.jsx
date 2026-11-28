import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  Briefcase,
  Wallet,
  FileText,
  Mail,
  Save,
  RotateCcw,
  AlertTriangle,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { employeeService } from '../../services/employeeService';
import {
  buildPersonalFormState,
  extractApiError,
  formatDisplayDate,
  validatePersonalForm,
} from '../../lib/profileValidation';
import { formatCurrencyINR } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { AvatarUpload } from '../../components/common/AvatarUpload';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { DocumentsSection } from '../../components/profile/DocumentsSection';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { DatePicker } from '../../components/ui/DatePicker';
import { Input } from '../../components/ui/Input';
import { Label } from '../../components/ui/Label';
import { Select } from '../../components/ui/Select';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Tabs } from '../../components/ui/Tabs';

const TABS = [
  { id: 'personal', label: 'Personal', icon: User },
  { id: 'job', label: 'Job', icon: Briefcase },
  { id: 'salary', label: 'Salary Summary', icon: Wallet },
  { id: 'documents', label: 'Documents', icon: FileText },
];

function ReadOnlyField({ label, value }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-surface-400">{label}</p>
      <p className="text-sm font-medium text-surface-900">{value || '—'}</p>
    </div>
  );
}

export function Profile() {
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('personal');
  const [pendingTab, setPendingTab] = useState(null);

  const [personalForm, setPersonalForm] = useState(() => buildPersonalFormState(null));
  const [savedForm, setSavedForm] = useState(() => buildPersonalFormState(null));
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const applyProfilePayload = useCallback((data) => {
    setProfile(data);
    const initial = buildPersonalFormState(data);
    setPersonalForm(initial);
    setSavedForm(initial);
    setFieldErrors({});
  }, []);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setError('');
    employeeService
      .getMyProfile()
      .then((res) => applyProfilePayload(res.data))
      .catch((err) => setError(extractApiError(err, 'Failed to load profile.').message))
      .finally(() => setLoading(false));
  }, [applyProfilePayload]);

  useEffect(() => {
    let active = true;
    employeeService
      .getMyProfile()
      .then((res) => {
        if (active) {
          applyProfilePayload(res.data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(extractApiError(err, 'Failed to load profile.').message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyProfilePayload]);

  const isDirty = useMemo(() => {
    return Object.keys(savedForm).some((key) => personalForm[key] !== savedForm[key]);
  }, [personalForm, savedForm]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleFieldChange = (field, value) => {
    setPersonalForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleResetPersonal = () => {
    setPersonalForm(savedForm);
    setFieldErrors({});
  };

  const handleSavePersonal = async (e) => {
    e.preventDefault();
    const validationErrors = validatePersonalForm(personalForm);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      toast.error('Please fix the highlighted fields before saving.', 'Validation Error');
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const payload = Object.fromEntries(
        Object.entries(personalForm).map(([k, v]) => [k, v === '' ? null : v])
      );
      const res = await employeeService.updateMyProfile(payload);
      applyProfilePayload(res.data);
      toast.success('Personal information updated successfully.', 'Profile Saved');
    } catch (err) {
      const { message, fieldErrors: serverErrors } = extractApiError(
        err,
        'Failed to update profile.'
      );
      if (serverErrors) {
        setFieldErrors(serverErrors);
      }
      toast.error(message, 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTabSwitch = (nextTab) => {
    if (nextTab === activeTab) return;
    if (activeTab === 'personal' && isDirty) {
      setPendingTab(nextTab);
      return;
    }
    setActiveTab(nextTab);
  };

  const confirmDiscardAndSwitch = () => {
    setPersonalForm(savedForm);
    setFieldErrors({});
    if (pendingTab) {
      setActiveTab(pendingTab);
    }
    setPendingTab(null);
  };

  const handleAvatarUpload = async (file, onProgress) => {
    const res = await employeeService.uploadMyAvatar(file, onProgress);
    setProfile(res.data);
    await refreshUser().catch(() => {});
    toast.success('Profile photo updated successfully.', 'Photo Updated');
  };

  if (loading) {
    return <LoadingState message="Loading your profile..." />;
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto py-8">
        <ErrorState message={error} onRetry={retryLoad} />
      </div>
    );
  }

  const user = profile?.user || {};
  const fullName =
    `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Dayflow Employee';
  const netSalary =
    profile?.netSalary ??
    Number(profile?.basicSalary || 0) +
      Number(profile?.allowances || 0) -
      Number(profile?.deductions || 0);

  const tabItems = TABS.map((tab) => ({
    ...tab,
    dirty: tab.id === 'personal' && isDirty,
    count: tab.id === 'documents' ? profile?.documents?.length || 0 : undefined,
  }));

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-500 pb-12">
      {/* Header Summary + Avatar */}
      <Card>
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <AvatarUpload
                src={profile?.profilePicture}
                name={fullName}
                size="xl"
                editable
                onUpload={handleAvatarUpload}
              />
            </div>

            <div className="flex-1 lg:border-l lg:border-surface-100 lg:pl-6 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-surface-900">{fullName}</h1>
                <StatusBadge status={user.isActive !== false ? 'ACTIVE' : 'INACTIVE'} />
                {profile?.employeeId && (
                  <Badge variant="primary">{profile.employeeId}</Badge>
                )}
              </div>
              <p className="text-sm font-medium text-surface-600">
                {profile?.designation || 'Employee'}
                {profile?.department ? ` · ${profile.department}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-surface-500 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={14} className="text-surface-400" aria-hidden="true" />
                  {user.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-brand-600" aria-hidden="true" />
                  {user.role === 'HR' ? 'HR Administrator' : 'Employee'}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs Navigation */}
      <Tabs
        items={tabItems}
        activeKey={activeTab}
        onChange={handleTabSwitch}
        ariaLabel="Profile sections"
      />

      {/* PERSONAL TAB (Editable) */}
      {activeTab === 'personal' && (
        <form onSubmit={handleSavePersonal} className="space-y-6" noValidate>
          {isDirty && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <AlertTriangle size={16} className="text-amber-600 shrink-0" aria-hidden="true" />
                <span>You have unsaved changes to your personal details.</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetPersonal}
                  disabled={saving}
                  className="bg-white h-8 gap-1.5"
                >
                  <RotateCcw size={13} /> Discard
                </Button>
                <Button type="submit" size="sm" disabled={saving} className="h-8 gap-1.5">
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Save Now
                </Button>
              </div>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Personal &amp; Contact Information</CardTitle>
              <CardDescription>
                Keep your phone number, address, and personal particulars up to date.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={personalForm.phone}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    className={fieldErrors.phone ? 'border-red-500' : ''}
                  />
                  {fieldErrors.phone && (
                    <p className="text-xs text-red-600 font-medium">{fieldErrors.phone}</p>
                  )}
                </div>

                <DatePicker
                  id="dateOfBirth"
                  label="Date of Birth"
                  value={personalForm.dateOfBirth}
                  disabled={saving}
                  onChange={(e) => handleFieldChange('dateOfBirth', e.target.value)}
                  error={fieldErrors.dateOfBirth}
                />

                <Select
                  id="gender"
                  label="Gender"
                  value={personalForm.gender}
                  disabled={saving}
                  onChange={(e) => handleFieldChange('gender', e.target.value)}
                >
                  <option value="">Select gender</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </Select>

                <Select
                  id="maritalStatus"
                  label="Marital Status"
                  value={personalForm.maritalStatus}
                  disabled={saving}
                  onChange={(e) => handleFieldChange('maritalStatus', e.target.value)}
                >
                  <option value="">Select status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </Select>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="address">Residential Address</Label>
                  <Input
                    id="address"
                    placeholder="Street address, apartment, landmark"
                    value={personalForm.address}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('address', e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    placeholder="Bengaluru"
                    value={personalForm.city}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('city', e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="state">State / Region</Label>
                  <Input
                    id="state"
                    placeholder="Karnataka"
                    value={personalForm.state}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('state', e.target.value)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Emergency Contact</CardTitle>
              <CardDescription>
                Person to notify in case of an urgent workplace or medical emergency.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="emergencyContactName">Contact Name</Label>
                  <Input
                    id="emergencyContactName"
                    placeholder="Full name"
                    value={personalForm.emergencyContactName}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('emergencyContactName', e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="emergencyContactPhone">Contact Phone</Label>
                  <Input
                    id="emergencyContactPhone"
                    type="tel"
                    placeholder="+91 98765 00000"
                    value={personalForm.emergencyContactPhone}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('emergencyContactPhone', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.emergencyContactPhone)}
                    className={fieldErrors.emergencyContactPhone ? 'border-red-500' : ''}
                  />
                  {fieldErrors.emergencyContactPhone && (
                    <p className="text-xs text-red-600 font-medium">
                      {fieldErrors.emergencyContactPhone}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="emergencyContactEmail">Contact Email</Label>
                  <Input
                    id="emergencyContactEmail"
                    type="email"
                    placeholder="contact@example.com"
                    value={personalForm.emergencyContactEmail}
                    disabled={saving}
                    onChange={(e) => handleFieldChange('emergencyContactEmail', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.emergencyContactEmail)}
                    className={fieldErrors.emergencyContactEmail ? 'border-red-500' : ''}
                  />
                  {fieldErrors.emergencyContactEmail && (
                    <p className="text-xs text-red-600 font-medium">
                      {fieldErrors.emergencyContactEmail}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-surface-100 flex flex-wrap items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetPersonal}
                  disabled={!isDirty || saving}
                >
                  Reset
                </Button>
                <Button type="submit" disabled={!isDirty || saving} className="gap-2">
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  {saving ? 'Saving Changes...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* JOB TAB (Read-Only) */}
      {activeTab === 'job' && (
        <Card>
          <CardHeader>
            <CardTitle>Employment &amp; Job Details</CardTitle>
            <CardDescription>
              Managed by HR. Contact Human Resources if any role or reporting details need updates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <ReadOnlyField label="Employee ID" value={profile?.employeeId} />
              <ReadOnlyField label="Work Email" value={user.email} />
              <ReadOnlyField
                label="Account Role"
                value={user.role === 'HR' ? 'HR Administrator' : 'Employee'}
              />
              <ReadOnlyField label="Department" value={profile?.department} />
              <ReadOnlyField label="Designation" value={profile?.designation} />
              <ReadOnlyField label="Employment Type" value={profile?.employmentType} />
              <ReadOnlyField label="Joining Date" value={formatDisplayDate(profile?.joiningDate)} />
              <ReadOnlyField label="Reporting Manager" value={profile?.manager} />
              <ReadOnlyField label="Work Location" value={profile?.location} />
              <ReadOnlyField label="Probation Period" value={profile?.probationPeriod} />
              <ReadOnlyField label="Notice Period" value={profile?.noticePeriod} />
              <ReadOnlyField
                label="Verification Status"
                value={user.isVerified ? 'Verified Account' : 'Pending Verification'}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* SALARY SUMMARY TAB (Read-Only) */}
      {activeTab === 'salary' && (
        <Card>
          <CardHeader>
            <CardTitle>Compensation Summary</CardTitle>
            <CardDescription>
              Read-only breakdown of your monthly salary structure set by HR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-surface-200 bg-surface-50/70 p-4">
                <p className="text-xs font-medium text-surface-500">Basic Salary</p>
                <p className="text-xl font-bold text-surface-900 mt-1">
                  {profile?.basicSalary != null ? formatCurrencyINR(profile.basicSalary) : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-surface-200 bg-surface-50/70 p-4">
                <p className="text-xs font-medium text-surface-500">Allowances</p>
                <p className="text-xl font-bold text-green-700 mt-1">
                  {profile?.allowances != null ? `+ ${formatCurrencyINR(profile.allowances)}` : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-surface-200 bg-surface-50/70 p-4">
                <p className="text-xs font-medium text-surface-500">Fixed Deductions</p>
                <p className="text-xl font-bold text-red-600 mt-1">
                  {profile?.deductions != null ? `- ${formatCurrencyINR(profile.deductions)}` : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
                <p className="text-xs font-semibold text-brand-700">Monthly Net Structure</p>
                <p className="text-xl font-bold text-brand-900 mt-1">
                  {profile?.basicSalary != null ? formatCurrencyINR(netSalary) : '—'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-surface-100 flex flex-wrap items-center justify-between gap-2 text-xs text-surface-500">
              <span>
                Effective Date:{' '}
                <strong className="text-surface-700">
                  {formatDisplayDate(profile?.salaryEffectiveDate)}
                </strong>
              </span>
              <span>
                Visit the Salary &amp; Payslips page for monthly finalized payslip PDFs and LOP deductions.
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* DOCUMENTS TAB */}
      {activeTab === 'documents' && (
        <Card>
          <CardHeader>
            <CardTitle>Employee Documents</CardTitle>
            <CardDescription>
              Upload verification documents or download HR-issued offer letters and payslips.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DocumentsSection
              mode="self"
              documents={profile?.documents || []}
              onDocumentsChange={(nextDocs) =>
                setProfile((prev) => ({ ...prev, documents: nextDocs }))
              }
            />
          </CardContent>
        </Card>
      )}

      <ConfirmationDialog
        isOpen={Boolean(pendingTab)}
        onClose={() => setPendingTab(null)}
        onConfirm={confirmDiscardAndSwitch}
        title="Discard unsaved changes?"
        message="You have unsaved edits in your Personal tab. Switching tabs will discard them."
        confirmText="Discard Changes"
        cancelText="Keep Editing"
        variant="danger"
      />
    </div>
  );
}
