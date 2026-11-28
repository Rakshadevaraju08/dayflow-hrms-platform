import React, { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { formatLeaveDate, formatLeaveTypeLabel } from '../../lib/leaveUtils';

function LeaveDecisionContent({ mode, request, onClose, onConfirm, isSubmitting }) {
  const [adminComment, setAdminComment] = useState('');
  const [commentError, setCommentError] = useState('');

  const isReject = mode === 'REJECT';
  const emp = request.employee || request.user;
  const empName = emp ? `${emp.firstName} ${emp.lastName}`.trim() : 'Unknown';
  const empCode = emp?.profile?.employeeId;
  const remainingForType =
    request.leaveType === 'UNPAID'
      ? null
      : request.employeeBalance?.[request.leaveType]?.remaining;
  const insufficientBalance =
    remainingForType !== null &&
    remainingForType !== undefined &&
    Number(request.days || 0) > Number(remainingForType);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isReject && !adminComment.trim()) {
      setCommentError('Please provide a reason for rejecting this leave request.');
      return;
    }
    setCommentError('');
    onConfirm(adminComment.trim() || undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
      <div className="p-4 bg-surface-50 rounded-xl border border-surface-200 text-sm space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-surface-900">
            {empName}
            {empCode ? ` (${empCode})` : ''}
          </p>
          <Badge variant="default">{formatLeaveTypeLabel(request.leaveType)}</Badge>
        </div>
        <p className="text-surface-600">
          {formatLeaveDate(request.startDate)} – {formatLeaveDate(request.endDate)} (
          <span className="font-semibold text-surface-900">
            {request.days ?? '—'} working day{request.days === 1 ? '' : 's'}
          </span>
          )
        </p>
        {request.remarks && (
          <p className="text-surface-600 text-xs">
            <span className="font-semibold text-surface-700">Employee remarks:</span>{' '}
            {request.remarks}
          </p>
        )}
        {remainingForType !== null && remainingForType !== undefined && (
          <p
            className={`text-xs font-semibold ${
              insufficientBalance ? 'text-red-600' : 'text-surface-700'
            }`}
          >
            Remaining {request.leaveType.toLowerCase()} balance: {remainingForType} day(s)
          </p>
        )}
      </div>

      {!isReject && insufficientBalance && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          Warning: Employee balance ({remainingForType} day(s)) is lower than requested{' '}
          {request.days} day(s). Approving will be rejected by the server.
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="decision-comment">
          HR Comment {isReject ? <span className="text-red-500">*</span> : '(Optional)'}
        </Label>
        <textarea
          id="decision-comment"
          value={adminComment}
          onChange={(e) => {
            setAdminComment(e.target.value);
            if (commentError) setCommentError('');
          }}
          disabled={isSubmitting}
          rows={3}
          placeholder={
            isReject
              ? 'Provide a reason for rejecting this leave request...'
              : 'Add an optional note for the employee...'
          }
          aria-invalid={Boolean(commentError)}
          className={`flex w-full rounded-xl border ${
            commentError ? 'border-red-500' : 'border-surface-200'
          } bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50 shadow-sm`}
          required={isReject}
        />
        {commentError && (
          <p className="text-xs text-red-600 font-medium">{commentError}</p>
        )}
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
        <Button
          type="submit"
          variant={isReject ? 'danger' : 'primary'}
          className="flex-1"
          disabled={isSubmitting || (isReject && !adminComment.trim())}
        >
          {isSubmitting
            ? 'Saving...'
            : isReject
            ? 'Reject Request'
            : 'Approve Request'}
        </Button>
      </div>
    </form>
  );
}

export function LeaveDecisionModal({
  isOpen,
  mode = 'APPROVE',
  request,
  onClose,
  onConfirm,
  isSubmitting = false,
}) {
  const isReject = mode === 'REJECT';

  return (
    <Modal
      isOpen={Boolean(isOpen && request)}
      onClose={onClose}
      disableClose={isSubmitting}
      title={isReject ? 'Reject Leave Request' : 'Approve Leave Request'}
      icon={
        isReject ? (
          <XCircle className="text-red-500" size={22} aria-hidden="true" />
        ) : (
          <CheckCircle2 className="text-green-600" size={22} aria-hidden="true" />
        )
      }
      size="md"
    >
      {isOpen && request && (
        <LeaveDecisionContent
          key={`${request.id}-${mode}`}
          mode={mode}
          request={request}
          onClose={onClose}
          onConfirm={onConfirm}
          isSubmitting={isSubmitting}
        />
      )}
    </Modal>
  );
}
