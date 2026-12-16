import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  Check,
  Smartphone,
  Clock,
  ChevronRight,
  Volume2,
  CheckCircle2,
  X,
  Calendar,
  ShieldCheck
} from 'lucide-react';
import { PushAnnouncement } from '../types/platform';
import { useAuth } from '../context/AuthContext';

const FCM_TOKEN_KEY = 'isezerano_fcm_device_token';
const FCM_READ_KEY = 'isezerano_read_notices_cache';
const FCM_ANNOUNCEMENTS_KEY = 'isezerano_announcements_cache';

const getReadNoticeIdsSync = (): string[] => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FCM_READ_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const markNoticeAsReadSync = (noticeId: string): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    const existing = getReadNoticeIdsSync();
    if (!existing.includes(noticeId)) {
      localStorage.setItem(FCM_READ_KEY, JSON.stringify([...existing, noticeId].slice(-100)));
    }
  } catch {
    // ignore storage errors
  }
};

const getNotificationPermissionSync = (): NotificationPermission | 'unsupported' => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported';
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  return Notification.permission;
};

const getSavedDeviceTokenSync = (): string | null => {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(FCM_TOKEN_KEY);
  } catch {
    return null;
  }
};

const getCachedAnnouncementsSync = (): PushAnnouncement[] => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FCM_ANNOUNCEMENTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

interface NotificationBellProps {
  onSelectAnnouncement?: (announcement: PushAnnouncement) => void;
  fillContainer?: boolean;
  buttonStyle?: React.CSSProperties;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  onSelectAnnouncement,
  fillContainer = false,
  buttonStyle
}) => {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<PushAnnouncement[]>(() =>
    getCachedAnnouncementsSync()
  );
  const [readIds, setReadIds] = useState<string[]>(() => getReadNoticeIdsSync());
  const [isOpen, setIsOpen] = useState(false);
  const [permission, setPermission] = useState<string>(() => getNotificationPermissionSync());
  const [isEnabling, setIsEnabling] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Lazy-subscribe to announcements after idle (or immediately when bell is opened)
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;
    let timerId: number | undefined;

    const attachSubscription = () => {
      import('../services/fcmService')
        .then(({ subscribeToAnnouncements }) => {
          if (!active) return;
          unsubscribe = subscribeToAnnouncements((items) => {
            if (active) setAnnouncements(items);
          });
        })
        .catch(() => {
          // ignore network load errors
        });
    };

    if (isOpen) {
      attachSubscription();
    } else if (typeof window !== 'undefined') {
      timerId = window.setTimeout(attachSubscription, 2500);
    }

    return () => {
      active = false;
      if (timerId !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timerId);
      }
      if (unsubscribe) unsubscribe();
    };
  }, [isOpen]);

  // Update permission status
  useEffect(() => {
    setPermission(getNotificationPermissionSync());
  }, [isOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  const unreadCount = announcements.filter((a) => !readIds.includes(a.id)).length;

  const handleOpenNotice = (announcement: PushAnnouncement) => {
    markNoticeAsReadSync(announcement.id);
    setReadIds(getReadNoticeIdsSync());
    setIsOpen(false);
    if (onSelectAnnouncement) {
      onSelectAnnouncement(announcement);
    }
  };

  const handleMarkAllRead = () => {
    announcements.forEach((a) => markNoticeAsReadSync(a.id));
    setReadIds(getReadNoticeIdsSync());
  };

  // Auto-sync device token after idle if notification permission is already granted
  useEffect(() => {
    if (permission !== 'granted') return;
    const savedToken = getSavedDeviceTokenSync();
    if (savedToken) return;

    const timer = typeof window !== 'undefined'
      ? window.setTimeout(() => {
          import('../services/fcmService')
            .then(({ requestPushPermissionAndGetToken }) =>
              requestPushPermissionAndGetToken(user)
            )
            .catch(() => {});
        }, 3000)
      : undefined;

    return () => {
      if (timer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timer);
      }
    };
  }, [user, permission]);

  const handleEnablePush = async () => {
    setIsEnabling(true);
    setFeedback(null);
    try {
      const { requestPushPermissionAndGetToken } = await import('../services/fcmService');
      const res = await requestPushPermissionAndGetToken(user);
      setIsEnabling(false);
      setPermission(getNotificationPermissionSync());

      if (res.success) {
        setFeedback('Breaking news alerts are enabled on this device!');
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setFeedback(res.error || 'Could not enable push notifications on this browser.');
        setTimeout(() => setFeedback(null), 5000);
      }
    } catch {
      setIsEnabling(false);
      setFeedback('Could not enable push notifications on this browser.');
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const handleShowTestAlert = async () => {
    try {
      const { showLocalTestNotification } = await import('../services/fcmService');
      await showLocalTestNotification(
        'ISEZERANO ONLINE',
        'News alerts are active and working on this device.'
      );
    } catch {
      // ignore
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const hasDeviceToken = Boolean(getSavedDeviceTokenSync());

  return (
    <div className={fillContainer ? 'relative w-full h-full flex items-center justify-center' : 'relative'} ref={dropdownRef}>
      {/* Notification Bell Button */}
      <button
        type="button"
        data-testid="header-notification-bell-button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="News Alerts & Announcements"
        title="News Alerts & Announcements"
        className={
          fillContainer
            ? 'relative w-full h-full min-w-[36px] min-h-[36px] border transition-all cursor-pointer flex items-center justify-center hover:opacity-90'
            : 'relative min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] p-2 border transition-all cursor-pointer flex items-center justify-center hover:opacity-90'
        }
        style={
          isOpen
            ? {
                ...(buttonStyle || {}),
                backgroundColor: 'var(--app-primary)',
                color: 'var(--app-primary-btn-text)',
                borderColor: 'var(--app-primary)',
                borderRadius: buttonStyle?.borderRadius || 'var(--app-radius-btn)'
              }
            : {
                backgroundColor: 'var(--app-body-bg)',
                color: 'var(--app-header-text)',
                borderColor: 'var(--app-border-color)',
                borderRadius: 'var(--app-radius-btn)',
                ...(buttonStyle || {})
              }
        }
      >
        <Bell className="w-5 h-5 shrink-0" aria-hidden="true" />

        {unreadCount > 0 && (
          <span
            data-testid="notification-bell-unread-badge"
            className="absolute -top-1 -right-1 z-10 text-[10px] font-black w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center shadow-md animate-pulse"
            style={{ backgroundColor: 'var(--app-error-bg)', color: 'var(--app-error-text)' }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className="theme-modal-card absolute right-0 top-full mt-2 w-80 sm:w-96 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5.5rem)] overflow-y-auto shadow-2xl border py-3 z-50 animate-in fade-in zoom-in-95 duration-150 origin-top-right"
          role="dialog"
        >
          {/* Header */}
          <div className="px-4 py-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--app-border-color)' }}>
            <div className="flex items-center space-x-2">
              <span
                className="p-1.5 rounded-xl"
                style={{ backgroundColor: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
              >
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--app-heading-primary)' }}>
                  News Alerts
                </h4>
                <p className="text-[10px]" style={{ color: 'var(--app-muted-text)' }}>
                  {unreadCount > 0 ? `${unreadCount} unread alert(s)` : 'All alerts caught up'}
                </p>
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="theme-link text-[10px] font-bold hover:opacity-80 cursor-pointer flex items-center space-x-1"
                title="Mark all as read"
              >
                <Check className="w-3 h-3" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* Real Push Notifications Device Permission Card */}
          <div
            className="p-3 mx-3 mt-2 border space-y-2"
            style={{
              backgroundColor: 'var(--app-primary-soft)',
              borderColor: 'var(--app-border-color)',
              borderRadius: 'var(--app-radius-card)'
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--app-primary)' }} />
                <span className="text-[11px] font-black" style={{ color: 'var(--app-heading-primary)' }}>
                  Breaking News Push Alerts
                </span>
              </div>

              {permission === 'granted' && hasDeviceToken ? (
                <span
                  className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center space-x-1"
                  style={{ backgroundColor: 'var(--app-success-bg)', color: 'var(--app-success-text)' }}
                >
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  <span>Enabled</span>
                </span>
              ) : (
                <span
                  className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider"
                  style={{ backgroundColor: 'var(--app-warning-bg)', color: 'var(--app-warning-text)' }}
                >
                  Not enabled
                </span>
              )}
            </div>

            <p className="text-[10px] leading-snug" style={{ color: 'var(--app-muted-text)' }}>
              Receive instant breaking news alerts from ISEZERANO ONLINE directly on your phone or desktop. No account required.
            </p>

            {permission !== 'granted' || !hasDeviceToken ? (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isEnabling}
                className="theme-btn-primary w-full py-2 px-3 text-[11px] font-extrabold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50 active:scale-95 hover:opacity-90"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{isEnabling ? 'Enabling...' : 'Enable Breaking News Alerts'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleShowTestAlert}
                className="w-full py-1.5 px-3 border text-[10px] font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--app-card-bg)',
                  color: 'var(--app-body-text)',
                  borderColor: 'var(--app-border-color)',
                  borderRadius: 'var(--app-radius-btn)'
                }}
              >
                <Volume2 className="w-3 h-3" style={{ color: 'var(--app-primary)' }} />
                <span>Test Alert Preview</span>
              </button>
            )}

            {feedback && (
              <div
                className="text-[10px] font-bold p-1.5 border"
                style={{
                  backgroundColor: 'var(--app-card-bg)',
                  borderColor: 'var(--app-border-color)',
                  color: 'var(--app-primary)',
                  borderRadius: 'var(--app-radius-btn)'
                }}
              >
                {feedback}
              </div>
            )}
          </div>

          {/* Announcements List */}
          <div className="max-h-72 overflow-y-auto divide-y mt-2 px-1" style={{ borderColor: 'var(--app-border-color)' }}>
            {announcements.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <div
                  className="w-10 h-10 rounded-full mx-auto flex items-center justify-center"
                  style={{ backgroundColor: 'var(--app-body-bg)', color: 'var(--app-muted-text)' }}
                >
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-medium" style={{ color: 'var(--app-muted-text)' }}>
                  No news alerts published yet.
                </p>
              </div>
            ) : (
              announcements.map((item) => {
                const isRead = readIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() => handleOpenNotice(item)}
                    className={`p-3 mx-2 my-1 transition-all cursor-pointer flex items-start space-x-3 hover:opacity-90 ${
                      !isRead ? 'font-semibold' : 'opacity-85'
                    }`}
                    style={{
                      backgroundColor: !isRead ? 'var(--app-primary-soft)' : 'var(--app-card-bg)',
                      borderRadius: 'var(--app-radius-btn)'
                    }}
                  >
                    <div className="shrink-0 mt-0.5">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center border"
                        style={{
                          backgroundColor: 'var(--app-primary-soft)',
                          borderColor: 'var(--app-border-color)',
                          color: 'var(--app-primary)'
                        }}
                      >
                        <Bell className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h5 className="text-xs font-bold truncate pr-2" style={{ color: 'var(--app-heading-primary)' }}>
                          {item.title}
                        </h5>
                        {!isRead && (
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--app-primary)' }} />
                        )}
                      </div>

                      <p className="text-[11px] line-clamp-2 mt-0.5" style={{ color: 'var(--app-muted-text)' }}>
                        {item.body}
                      </p>

                      <div className="flex items-center space-x-2 mt-1.5 text-[10px]" style={{ color: 'var(--app-muted-text)' }}>
                        <Clock className="w-3 h-3" />
                        <span>{formatDate(item.createdAt)}</span>
                        {(item.priority === 'high' || item.priority === 'urgent') && (
                          <span
                            className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase"
                            style={{ backgroundColor: 'var(--app-error-bg)', color: 'var(--app-error-text)' }}
                          >
                            Urgent
                          </span>
                        )}
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 shrink-0 self-center" style={{ color: 'var(--app-muted-text)' }} />
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface AnnouncementDetailModalProps {
  announcement: PushAnnouncement | null;
  isOpen: boolean;
  onClose: () => void;
  onMarkRead?: (id: string) => void;
}

export const AnnouncementDetailModal: React.FC<AnnouncementDetailModalProps> = ({
  announcement,
  isOpen,
  onClose,
  onMarkRead
}) => {
  if (!isOpen || !announcement) return null;

  const formatModalDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const handleClose = () => {
    if (onMarkRead && announcement.id) {
      onMarkRead(announcement.id);
    }
    onClose();
  };

  return (
    <div
      className="theme-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={handleClose}
    >
      <div
        className="theme-modal-card max-w-lg w-full p-6 sm:p-7 shadow-2xl border space-y-5 animate-in zoom-in-95 duration-150 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-5 right-5 p-2 rounded-xl hover:opacity-80 transition-opacity cursor-pointer"
          style={{ color: 'var(--app-muted-text)' }}
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* HEADER */}
        <div className="flex items-center space-x-3 border-b pb-4 pr-10" style={{ borderColor: 'var(--app-border-color)' }}>
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center border shadow-2xs shrink-0"
            style={{ backgroundColor: 'var(--app-primary-soft)', borderColor: 'var(--app-border-color)', color: 'var(--app-primary)' }}
          >
            <Bell className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-wider block" style={{ color: 'var(--app-primary)' }}>
              ISEZERANO ONLINE
            </span>
            <h3 className="text-base sm:text-lg font-black leading-snug" style={{ color: 'var(--app-heading-primary)' }}>
              News Alert &amp; Announcement
            </h3>
          </div>
        </div>

        {/* Public announcement view (no reader login required) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--app-muted-text)' }}>
            <span
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full font-semibold border"
              style={{ backgroundColor: 'var(--app-body-bg)', borderColor: 'var(--app-border-color)', color: 'var(--app-body-text)' }}
            >
              <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--app-muted-text)' }} />
              <span>{formatModalDate(announcement.createdAt)}</span>
            </span>

            <span
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full font-semibold border"
              style={{ backgroundColor: 'var(--app-primary-soft)', borderColor: 'var(--app-border-color)', color: 'var(--app-primary)' }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{announcement.senderName || 'ISEZERANO Editorial'}</span>
            </span>

            {(announcement.priority === 'high' || announcement.priority === 'urgent') && (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                style={{ backgroundColor: 'var(--app-error-bg)', color: 'var(--app-error-text)' }}
              >
                Urgent
              </span>
            )}
          </div>

          <div>
            <h2 className="text-lg font-black tracking-tight" style={{ color: 'var(--app-heading-primary)' }}>
              {announcement.title}
            </h2>
          </div>

          <div
            className="p-4 border text-xs sm:text-sm leading-relaxed whitespace-pre-line font-normal"
            style={{
              backgroundColor: 'var(--app-body-bg)',
              borderColor: 'var(--app-border-color)',
              color: 'var(--app-body-text)',
              borderRadius: 'var(--app-radius-card)'
            }}
          >
            {announcement.body}
          </div>

          <div className="flex items-center justify-end pt-2 border-t" style={{ borderColor: 'var(--app-border-color)' }}>
            <button
              type="button"
              onClick={handleClose}
              className="theme-btn-primary px-4 py-2 text-xs font-extrabold transition-all shadow-xs cursor-pointer active:scale-95 hover:opacity-90"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
