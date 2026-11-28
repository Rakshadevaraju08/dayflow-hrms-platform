import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { formatRelativeTime, getNotificationMeta } from '../../lib/notificationUtils';

const POLL_INTERVAL_MS = 30000;

export function NotificationsDropdown() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const dropdownRef = useRef(null);

  const fetchLatest = useCallback(() => {
    setLoadingList(true);
    notificationService
      .getNotifications({ limit: 10, page: 1 })
      .then((res) => {
        setNotifications(res.data || []);
        if (typeof res.meta?.unreadCount === 'number') {
          setUnreadCount(res.meta.unreadCount);
        }
      })
      .catch(() => {})
      .finally(() => {
        setLoadingList(false);
      });
  }, []);

  // Poll every 30s, pausing when browser tab is hidden
  useEffect(() => {
    let active = true;
    let intervalId = null;

    const pullUnread = () => {
      notificationService
        .getUnreadCount()
        .then((res) => {
          if (active) {
            setUnreadCount(res.data?.unreadCount ?? 0);
          }
        })
        .catch(() => {});
    };

    const startPolling = () => {
      if (intervalId) return;
      intervalId = setInterval(() => {
        if (document.visibilityState === 'visible') {
          if (isOpen) {
            fetchLatest();
          } else {
            pullUnread();
          }
        }
      }, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (isOpen) fetchLatest();
        else pullUnread();
        startPolling();
      } else {
        stopPolling();
      }
    };

    pullUnread();
    if (document.visibilityState === 'visible') {
      startPolling();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isOpen, fetchLatest]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      fetchLatest();
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso }))
      );
      setUnreadCount(0);
    } catch {
      // Non-fatal
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.readAt) {
      try {
        await notificationService.markAsRead(notif.id);
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === notif.id ? { ...n, readAt: new Date().toISOString() } : n
          )
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Non-fatal
      }
    }
    setIsOpen(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="text-surface-400 hover:text-brand-600 transition-colors relative focus:outline-none focus:ring-2 focus:ring-brand-500 rounded-full p-1.5"
        aria-label="Notifications"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full border-2 border-white flex items-center justify-center"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-soft-lg border border-surface-100 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 z-50"
        >
          <div className="flex items-center justify-between p-4 border-b border-surface-100 bg-surface-50/50">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-surface-900">Notifications</h3>
              {unreadCount > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-xs font-semibold text-brand-600 hover:text-brand-800 transition-colors"
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            {loadingList && notifications.length === 0 ? (
              <div className="p-6 text-center text-surface-500 text-sm">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-surface-500 text-sm">
                You&apos;re all caught up!
              </div>
            ) : (
              <div className="divide-y divide-surface-100">
                {notifications.map((notif) => {
                  const isUnread = !notif.readAt;
                  const meta = getNotificationMeta(notif.type);
                  const IconComp = meta.Icon;
                  return (
                    <button
                      type="button"
                      key={notif.id}
                      onClick={() => handleNotificationClick(notif)}
                      className={`w-full text-left p-4 flex gap-3 hover:bg-surface-50 transition-colors ${
                        isUnread ? 'bg-brand-50/30' : ''
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${meta.bgClass}`}
                      >
                        <IconComp size={15} className={meta.iconClass} aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm leading-snug ${
                            isUnread ? 'font-semibold text-surface-900' : 'text-surface-800'
                          }`}
                        >
                          {notif.title}
                        </p>
                        <p className="text-xs text-surface-600 mt-0.5 line-clamp-2">
                          {notif.body}
                        </p>
                        <p className="text-[11px] text-surface-400 mt-1 font-medium">
                          {formatRelativeTime(notif.createdAt)}
                        </p>
                      </div>
                      {isUnread && (
                        <div className="w-2 h-2 bg-brand-500 rounded-full mt-2 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-3 border-t border-surface-100 bg-surface-50/50 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/notifications');
              }}
              className="text-sm font-semibold text-brand-600 hover:text-brand-800 transition-colors"
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
