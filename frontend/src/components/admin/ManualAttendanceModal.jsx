import React, { useState } from 'react';
import { Button } from '../ui/Button';
import { DatePicker } from '../ui/DatePicker';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { extractApiError } from '../../lib/errorUtils';

const toTimeInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const buildInitialState = (record, defaultDate) => ({
  employeeId: record?.employeeId || '',
  date: record?.date || defaultDate || new Date().toISOString().slice(0, 10),
  status: record?.status || 'PRESENT',
  checkIn: toTimeInput(record?.checkIn),
  checkOut: toTimeInput(record?.checkOut),
  note: record?.note || '',
});

function ManualAttendanceForm({
  record,
  defaultDate,
  employees,
  onClose,
  onSubmit,
  isSubmitting,
}) {
  const [form, setForm] = useState(() => buildInitialState(record, defaultDate));
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const nextErrors = {};
    if (!form.employeeId) nextErrors.employeeId = 'Please select an employee.';
    if (!form.date) nextErrors.date = 'Please choose a date.';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    try {
      await onSubmit({
        employeeId: form.employeeId,
        date: form.date,
        status: form.status,
        checkIn: form.checkIn || undefined,
        checkOut: form.checkOut || undefined,
        note: form.note.trim() || undefined,
      });
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to save attendance record.');
      setError(parsed.message);
      if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm font-medium"
        >
          {error}
        </div>
      )}

      <Select
        id="man-employee"
        label="Employee"
        required
        value={form.employeeId}
        onChange={(e) => {
          setForm((f) => ({ ...f, employeeId: e.target.value }));
          if (fieldErrors.employeeId) setFieldErrors((p) => ({ ...p, employeeId: undefined }));
        }}
        disabled={isSubmitting || Boolean(record)}
        error={fieldErrors.employeeId}
      >
        <option value="">Select employee</option>
        {employees.map((emp) => {
          const uid = emp.user?.id || emp.userId;
          const name = emp.user
            ? `${emp.user.firstName} ${emp.user.lastName}`.trim()
            : emp.email;
          return (
            <option key={uid} value={uid}>
              {name} {emp.employeeId ? `(${emp.employeeId})` : ''}
            </option>
          );
        })}
      </Select>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <DatePicker
          id="man-date"
          label="Date"
          required
          value={form.date}
          onChange={(e) => {
            setForm((f) => ({ ...f, date: e.target.value }));
            if (fieldErrors.date) setFieldErrors((p) => ({ ...p, date: undefined }));
          }}
          disabled={isSubmitting || Boolean(record)}
          error={fieldErrors.date}
        />

        <Select
          id="man-status"
          label="Status"
          required
          value={form.status}
          onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
          disabled={isSubmitting}
        >
          <option value="PRESENT">Present</option>
          <option value="HALF_DAY">Half-day</option>
          <option value="ABSENT">Absent</option>
          <option value="LEAVE">Leave</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="man-checkIn">Check-in (local)</Label>
          <Input
            id="man-checkIn"
            type="time"
            value={form.checkIn}
            onChange={(e) => setForm((f) => ({ ...f, checkIn: e.target.value }))}
            disabled={isSubmitting}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="man-checkOut">Check-out (local)</Label>
          <Input
            id="man-checkOut"
            type="time"
            value={form.checkOut}
            onChange={(e) => setForm((f) => ({ ...f, checkOut: e.target.value }))}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="man-note">Note / Reason</Label>
        <Input
          id="man-note"
          placeholder="e.g., Forgot to check out"
          value={form.note}
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          disabled={isSubmitting}
        />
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
          {isSubmitting ? 'Saving...' : 'Save Record'}
        </Button>
      </div>
    </form>
  );
}

export function ManualAttendanceModal({
  isOpen,
  record = null,
  defaultDate = '',
  employees = [],
  onClose,
  onSubmit,
  isSubmitting = false,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isSubmitting}
      title={record ? 'Edit Attendance' : 'Mark Attendance'}
      description="HR override is audit-logged with source set to HR."
      size="md"
    >
      {isOpen && (
        <ManualAttendanceForm
          key={`${record?.id || 'new'}-${defaultDate}`}
          record={record}
          defaultDate={defaultDate}
          employees={employees}
          onClose={onClose}
          onSubmit={onSubmit}
          isSubmitting={isSubmitting}
        />
      )}
    </Modal>
  );
}
