import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Lock,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Label } from '../../components/ui/Label';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authService } from '../../services/authService';
import { extractApiError } from '../../lib/errorUtils';

const DEFAULT_PREFERENCES = {
  leaveApprovals: true,
  attendanceReminders: true,
  payrollUpdates: true,
  companyAnnouncements: true,
};

const NOTIFICATION_ITEMS = [
  {
    key: 'leaveApprovals',
    title: 'Leave Approvals & Requests',
    desc: 'Receive alerts when leave requests are submitted, approved, rejected, or cancelled.',
  },
  {
    key: 'attendanceReminders',
    title: 'Attendance Updates',
    desc: 'Notifications when HR updates or overrides your attendance records.',
  },
  {
    key: 'payrollUpdates',
    title: 'Payroll & Payslip Updates',
    desc: 'Get notified when monthly payslips are finalized or marked as paid.',
  },
  {
    key: 'companyAnnouncements',
    title: 'Company Announcements',
    desc: 'Important updates and announcements broadcast by HR.',
  },
];

function ProfileNameForm({ user, onSaved }) {
  const toast = useToast();
  const [nameForm, setNameForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    if (!nameForm.firstName.trim()) {
      setFieldErrors({ firstName: 'First name is required.' });
      return;
    }

    setSavingProfile(true);
    try {
      await authService.updateMe({
        firstName: nameForm.firstName.trim(),
        lastName: nameForm.lastName.trim(),
      });
      await onSaved();
      toast.success('Account name updated successfully.');
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to update profile.');
      if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="settings-firstName">First Name</Label>
          <Input
            id="settings-firstName"
            value={nameForm.firstName}
            onChange={(e) => {
              setNameForm((prev) => ({ ...prev, firstName: e.target.value }));
              if (fieldErrors.firstName) setFieldErrors((p) => ({ ...p, firstName: undefined }));
            }}
            disabled={savingProfile}
            aria-invalid={Boolean(fieldErrors.firstName)}
            className={fieldErrors.firstName ? 'border-red-500' : ''}
            required
          />
          {fieldErrors.firstName && (
            <p className="text-xs text-red-600 font-medium">{fieldErrors.firstName}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-lastName">Last Name</Label>
          <Input
            id="settings-lastName"
            value={nameForm.lastName}
            onChange={(e) => setNameForm((prev) => ({ ...prev, lastName: e.target.value }))}
            disabled={savingProfile}
          />
        </div>
      </div>

      <Button type="submit" disabled={savingProfile}>
        {savingProfile ? 'Saving...' : 'Save Name'}
      </Button>
    </form>
  );
}

export function Settings() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('profile');
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  // Security tab
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPassword, setSavingPassword] = useState(false);

  // Preferences tab
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [preferencesSaved, setPreferencesSaved] = useState(false);

  useEffect(() => {
    let active = true;
    authService
      .getPreferences()
      .then((res) => {
        if (active) {
          setPreferences({
            ...DEFAULT_PREFERENCES,
            ...(res.data || {}),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPrefs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const TABS = [
    { id: 'profile', label: 'Profile Settings', icon: User },
    { id: 'security', label: 'Security', icon: Lock },
    { id: 'notifications', label: 'Notification Preferences', icon: Bell },
  ];

  const hasMinLength = pwForm.newPassword.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pwForm.newPassword);
  const hasNumber = /\d/.test(pwForm.newPassword);
  const passwordsMatch =
    Boolean(pwForm.newPassword) && pwForm.newPassword === pwForm.confirmPassword;
  const canSubmitPassword =
    Boolean(pwForm.currentPassword) &&
    hasMinLength &&
    hasLetter &&
    hasNumber &&
    passwordsMatch;

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwErrors({});
    if (!canSubmitPassword) return;

    setSavingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed successfully.');
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to change password.');
      if (parsed.fieldErrors) setPwErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const handlePreferenceToggle = (key) => {
    setPreferences((current) => ({ ...current, [key]: !current[key] }));
    setPreferencesSaved(false);
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    setPreferencesSaved(false);
    try {
      const res = await authService.updatePreferences(preferences);
      setPreferences({
        ...DEFAULT_PREFERENCES,
        ...(res.data || {}),
      });
      setPreferencesSaved(true);
      toast.success('Notification preferences saved.');
    } catch (err) {
      toast.error(err.message || 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
          Settings
        </h1>
        <p className="text-surface-500 font-medium">
          Manage your account name, password security, and notification preferences.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="w-full lg:w-64 shrink-0 space-y-6">
          <Card className="border-transparent shadow-soft bg-white">
            <div role="tablist" aria-label="Settings sections" className="p-2 flex flex-col gap-1">
              {TABS.map((tab) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium text-sm text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    activeTab === tab.id
                      ? 'bg-brand-50 text-brand-700 font-semibold'
                      : 'text-surface-600 hover:bg-surface-50 hover:text-surface-900'
                  }`}
                >
                  <tab.icon
                    size={18}
                    aria-hidden="true"
                    className={
                      activeTab === tab.id ? 'text-brand-600' : 'text-surface-400'
                    }
                  />
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="p-4 border-t border-surface-100">
              <Button
                type="button"
                variant="danger"
                onClick={() => setLogoutConfirmOpen(true)}
                className="w-full bg-red-50 text-red-600 hover:bg-red-100 border-0"
              >
                <LogOut size={16} className="mr-2" /> Logout
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex-1">
          <Card className="border-transparent shadow-soft bg-white min-h-[420px]">
            <CardContent className="p-6 sm:p-8">
              {activeTab === 'profile' && (
                <div className="space-y-8 animate-in fade-in max-w-xl">
                  <div>
                    <h2 className="text-xl font-bold text-surface-900">
                      Profile Settings
                    </h2>
                    <p className="text-sm text-surface-500 mt-1">
                      Update your account display name. Email ({user?.email}) and role are managed by HR.
                    </p>
                  </div>

                  <ProfileNameForm
                    key={`${user?.id || 'u'}-${user?.firstName || ''}-${user?.lastName || ''}`}
                    user={user}
                    onSaved={refreshUser}
                  />

                  <div className="p-4 bg-surface-50 border border-surface-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-surface-900">
                        Full Employee Profile
                      </p>
                      <p className="text-sm text-surface-500">
                        View and edit your contact, address, and emergency details.
                      </p>
                    </div>
                    <Link to="/profile" className="shrink-0">
                      <Button variant="outline">
                        View Profile <ChevronRight size={16} className="ml-1" />
                      </Button>
                    </Link>
                  </div>
                </div>
              )}

              {activeTab === 'security' && (
                <div className="space-y-6 animate-in fade-in max-w-md">
                  <div>
                    <h2 className="text-xl font-bold text-surface-900 flex items-center gap-2">
                      <ShieldCheck className="text-brand-600" size={20} aria-hidden="true" /> Change Password
                    </h2>
                    <p className="text-sm text-surface-500 mt-1">
                      Choose a strong password to keep your Dayflow account secure.
                    </p>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
                    <div className="space-y-1.5">
                      <Label htmlFor="settings-currentPw">Current Password</Label>
                      <PasswordInput
                        id="settings-currentPw"
                        autoComplete="current-password"
                        value={pwForm.currentPassword}
                        onChange={(e) => {
                          setPwForm((prev) => ({
                            ...prev,
                            currentPassword: e.target.value,
                          }));
                          if (pwErrors.currentPassword)
                            setPwErrors((p) => ({ ...p, currentPassword: undefined }));
                        }}
                        disabled={savingPassword}
                        aria-invalid={Boolean(pwErrors.currentPassword)}
                        className={pwErrors.currentPassword ? 'border-red-500' : ''}
                        required
                      />
                      {pwErrors.currentPassword && (
                        <p className="text-xs text-red-600 font-medium">
                          {pwErrors.currentPassword}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="settings-newPw">New Password</Label>
                      <PasswordInput
                        id="settings-newPw"
                        autoComplete="new-password"
                        value={pwForm.newPassword}
                        onChange={(e) => {
                          setPwForm((prev) => ({
                            ...prev,
                            newPassword: e.target.value,
                          }));
                          if (pwErrors.newPassword)
                            setPwErrors((p) => ({ ...p, newPassword: undefined }));
                        }}
                        disabled={savingPassword}
                        aria-invalid={Boolean(pwErrors.newPassword)}
                        className={pwErrors.newPassword ? 'border-red-500' : ''}
                        required
                      />
                      {pwErrors.newPassword && (
                        <p className="text-xs text-red-600 font-medium">
                          {pwErrors.newPassword}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="settings-confirmPw">Confirm New Password</Label>
                      <PasswordInput
                        id="settings-confirmPw"
                        autoComplete="new-password"
                        value={pwForm.confirmPassword}
                        onChange={(e) =>
                          setPwForm((prev) => ({
                            ...prev,
                            confirmPassword: e.target.value,
                          }))
                        }
                        disabled={savingPassword}
                        required
                      />
                      {pwForm.confirmPassword && !passwordsMatch && (
                        <p className="text-xs text-red-600 font-medium">
                          Passwords do not match.
                        </p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-surface-50 border border-surface-100 text-xs space-y-1">
                      <p className={hasMinLength ? 'text-green-700 font-semibold' : 'text-surface-500'}>
                        {hasMinLength ? '✓' : '•'} At least 8 characters
                      </p>
                      <p className={hasLetter ? 'text-green-700 font-semibold' : 'text-surface-500'}>
                        {hasLetter ? '✓' : '•'} At least one letter
                      </p>
                      <p className={hasNumber ? 'text-green-700 font-semibold' : 'text-surface-500'}>
                        {hasNumber ? '✓' : '•'} At least one number
                      </p>
                    </div>

                    <Button
                      type="submit"
                      disabled={savingPassword || !canSubmitPassword}
                    >
                      {savingPassword ? 'Updating Password...' : 'Update Password'}
                    </Button>
                  </form>
                </div>
              )}

              {activeTab === 'notifications' && (
                <div className="space-y-6 animate-in fade-in">
                  <div>
                    <h2 className="text-xl font-bold text-surface-900">
                      Notification Preferences
                    </h2>
                    <p className="text-sm text-surface-500 mt-1">
                      Choose which types of notifications appear in your notification center.
                    </p>
                  </div>

                  {loadingPrefs ? (
                    <p className="text-sm text-surface-500 py-6">
                      Loading preferences...
                    </p>
                  ) : (
                    <>
                      <div className="space-y-4">
                        {NOTIFICATION_ITEMS.map((item) => (
                          <div
                            key={item.key}
                            className="flex items-center justify-between p-4 border border-surface-100 rounded-xl hover:border-brand-200 transition-colors gap-4"
                          >
                            <div>
                              <p className="font-semibold text-surface-900">
                                {item.title}
                              </p>
                              <p className="text-sm text-surface-500">{item.desc}</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                              <input
                                type="checkbox"
                                aria-label={item.title}
                                className="sr-only peer"
                                checked={Boolean(preferences[item.key])}
                                onChange={() => handlePreferenceToggle(item.key)}
                              />
                              <div className="w-11 h-6 bg-surface-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-brand-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-surface-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-500" />
                            </label>
                          </div>
                        ))}
                      </div>

                      <div className="pt-4 flex items-center gap-4">
                        <Button
                          onClick={handleSavePreferences}
                          disabled={savingPrefs}
                        >
                          {savingPrefs ? 'Saving...' : 'Save Preferences'}
                        </Button>
                        {preferencesSaved && (
                          <span
                            className="flex items-center gap-1 text-sm font-medium text-green-600"
                            role="status"
                          >
                            <CheckCircle2 size={16} /> Preferences saved
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmationDialog
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          navigate('/login', { replace: true, state: null });
          logout();
        }}
        title="Sign out of Dayflow?"
        message="You will be returned to the sign in screen."
        confirmText="Sign Out"
        cancelText="Stay Signed In"
        variant="danger"
      />
    </div>
  );
}
