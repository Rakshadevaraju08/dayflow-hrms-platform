import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, ExternalLink, Megaphone, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { Tabs } from '../../components/ui/Tabs';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { EmptyState } from '../../components/common/EmptyState';
import { SendAnnouncementModal } from '../../components/admin/SendAnnouncementModal';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatRelativeTime, getNotificationMeta } from '../../lib/notificationUtils';
import { cn } from '../../lib/utils';

export function Notifications() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [filterMode, setFilterMode] = useState('ALL');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [notifications, setNotifications] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    unreadCount: 0,
    page: 1,
    limit,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [announceOpen, setAnnounceOpen] = useState(false);

  const fetchNotifications = useCallback(
    (targetPage, targetFilter) => {
      const params = { page: targetPage, limit };
      if (targetFilter === 'UNREAD') params.unread = 'true';
      return notificationService.getNotifications(params).then((res) => {
        setNotifications(res.data || []);
        setMeta(
          res.meta || {
            total: 0,
            unreadCount: 0,
            page: 1,
            limit,
            totalPages: 1,
          }
        );
        setError(null);
      });
    },
    [limit]
  );

  useEffect(() => {
    let active = true;
    const params = { page, limit };
    if (filterMode === 'UNREAD') params.unread = 'true';

    notificationService
      .getNotifications(params)
      .then((res) => {
        if (!active) return;
        setNotifications(res.data || []);
        setMeta(
          res.meta || {
            total: 0,
            unreadCount: 0,
            page: 1,
            limit,
            totalPages: 1,
          }
        );
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load notifications.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, limit, filterMode]);

  const handleMarkAsRead = async (notif) => {
    if (!notif.readAt) {
      try {
        await notificationService.markAsRead(notif.id);
        await fetchNotifications(page, filterMode);
      } catch (err) {
        toast.error(err.message || 'Failed to mark notification as read.');
      }
    }
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      toast.success('All notifications marked as read.');
      await fetchNotifications(page, filterMode);
    } catch (err) {
      toast.error(err.message || 'Failed to mark all as read.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationService.deleteNotification(id);
      toast.success('Notification deleted.');
      await fetchNotifications(page, filterMode);
    } catch (err) {
      toast.error(err.message || 'Failed to delete notification.');
    }
  };

  const filterTabs = [
    { id: 'ALL', label: 'All' },
    { id: 'UNREAD', label: 'Unread', count: meta.unreadCount },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Notifications
          </h1>
          <p className="text-surface-500 font-medium">
            Stay up to date with leaves, payroll, attendance, and company updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {meta.unreadCount > 0 && (
            <Button variant="outline" onClick={handleMarkAllRead}>
              <CheckCheck size={16} className="mr-2" /> Mark All Read ({meta.unreadCount})
            </Button>
          )}
          {user?.role === 'HR' && (
            <Button onClick={() => setAnnounceOpen(true)}>
              <Megaphone size={16} className="mr-2" /> Send Announcement
            </Button>
          )}
        </div>
      </div>

      <Tabs
        items={filterTabs}
        activeKey={filterMode}
        onChange={(nextMode) => {
          setLoading(true);
          setFilterMode(nextMode);
          setPage(1);
        }}
        variant="pill"
        ariaLabel="Notification filter"
      />

      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchNotifications(page, filterMode)
              .catch((err) => setError(err.message || 'Failed to load notifications.'))
              .finally(() => setLoading(false));
          }}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          title={
            filterMode === 'UNREAD'
              ? 'No unread notifications'
              : 'No notifications yet'
          }
          description="You're all caught up!"
        />
      ) : (
        <Card className="border-transparent shadow-soft overflow-hidden bg-white">
          <div className="divide-y divide-surface-100">
            {notifications.map((notif) => {
              const isUnread = !notif.readAt;
              const style = getNotificationMeta(notif.type);
              const IconComp = style.Icon;
              return (
                <div
                  key={notif.id}
                  className={cn(
                    'p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors',
                    isUnread ? 'bg-brand-50/30' : 'hover:bg-surface-50/50'
                  )}
                >
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${style.bgClass}`}
                    >
                      <IconComp size={18} className={style.iconClass} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p
                          className={cn(
                            'text-sm text-surface-900',
                            isUnread ? 'font-bold' : 'font-semibold'
                          )}
                        >
                          {notif.title}
                        </p>
                        {isUnread && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                            New
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-surface-600 mt-1">{notif.body}</p>
                      <p className="text-xs text-surface-400 mt-1.5 font-medium">
                        {formatRelativeTime(notif.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    {notif.link && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleMarkAsRead(notif)}
                      >
                        <ExternalLink size={14} className="mr-1.5" /> Open
                      </Button>
                    )}
                    {isUnread && !notif.link && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleMarkAsRead(notif)}
                      >
                        Mark Read
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(notif.id)}
                      className="p-2 text-surface-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            limit={meta.limit}
            itemLabel="notifications"
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </Card>
      )}

      <SendAnnouncementModal
        isOpen={announceOpen}
        onClose={() => setAnnounceOpen(false)}
        onSent={() => fetchNotifications(page, filterMode)}
      />
    </div>
  );
}
