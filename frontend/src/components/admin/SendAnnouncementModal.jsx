import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { notificationService } from '../../services/notificationService';
import { employeeService } from '../../services/employeeService';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';

function AnnouncementForm({ onClose, onSent }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [department, setDepartment] = useState('');
  const [departments, setDepartments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    employeeService
      .getStats()
      .then((res) => {
        if (active) {
          setDepartments((res.data?.byDepartment || []).map((d) => d.department));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!title.trim()) errs.title = 'Title is required.';
    if (!body.trim()) errs.body = 'Message is required.';
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      const res = await notificationService.sendAnnouncement({
        title: title.trim(),
        body: body.trim(),
        department: department || undefined,
      });
      toast.success(
        `Announcement sent to ${res.data?.notifiedCount ?? 0} recipient(s).`
      );
      onClose();
      onSent?.(res.data);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to send announcement.');
      if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
      <Select
        label="Target Audience"
        variant="compact"
        value={department}
        onChange={(e) => setDepartment(e.target.value)}
        disabled={submitting}
      >
        <option value="">All Active Employees</option>
        {departments.map((dept) => (
          <option key={dept} value={dept}>
            {dept} Department Only
          </option>
        ))}
      </Select>

      <div className="space-y-1.5">
        <Label htmlFor="announce-title">
          Title <span className="text-red-500">*</span>
        </Label>
        <Input
          id="announce-title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined }));
          }}
          disabled={submitting}
          placeholder="e.g. Q4 Townhall Schedule"
          maxLength={150}
          aria-invalid={Boolean(fieldErrors.title)}
          className={fieldErrors.title ? 'border-red-500 focus-visible:ring-red-500' : ''}
          required
        />
        {fieldErrors.title && (
          <p className="text-xs text-red-600 font-medium">{fieldErrors.title}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="announce-body">
          Message <span className="text-red-500">*</span>
        </Label>
        <textarea
          id="announce-body"
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (fieldErrors.body) setFieldErrors((p) => ({ ...p, body: undefined }));
          }}
          disabled={submitting}
          rows={4}
          maxLength={1000}
          placeholder="Write your company announcement..."
          aria-invalid={Boolean(fieldErrors.body)}
          className={`flex w-full rounded-xl border ${
            fieldErrors.body ? 'border-red-500' : 'border-surface-200'
          } bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50`}
          required
        />
        {fieldErrors.body && (
          <p className="text-xs text-red-600 font-medium">{fieldErrors.body}</p>
        )}
      </div>

      <div className="flex gap-3 pt-3 border-t border-surface-100">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="flex-1"
          disabled={submitting || !title.trim() || !body.trim()}
        >
          {submitting ? 'Sending...' : 'Send Announcement'}
        </Button>
      </div>
    </form>
  );
}

export function SendAnnouncementModal({ isOpen, onClose, onSent }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Send Announcement"
      icon={<Megaphone className="text-brand-600" size={20} aria-hidden="true" />}
      size="md"
    >
      {isOpen && <AnnouncementForm onClose={onClose} onSent={onSent} />}
    </Modal>
  );
}
