import React, { useState, useEffect, useMemo } from 'react';
import { Bell, Send, Smartphone, Users, CheckCircle2, AlertTriangle, Trash2, RefreshCw, ExternalLink, ShieldCheck, Radio, Clock, Sparkles, Info, Laptop, AlertCircle, Check, Copy, Eye, EyeOff, MessageCircle, Monitor, RotateCcw, Save, ShieldAlert, ToggleLeft, ToggleRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sendPushAnnouncement, deletePushAnnouncement, subscribeAnnouncements, getAllRegisteredDeviceTokens, saveFcmVapidKey, getFcmVapidKey, sendLocalTestNotification, isPushNotificationSupported } from '../services/fcmService';
import { PushAnnouncement, DeviceTokenInfo, DEFAULT_WHATSAPP_CONTACT, WhatsAppButtonDisplayMode, WhatsAppButtonPosition, WhatsAppButtonShape, WhatsAppButtonSize, WhatsAppContactSettings } from '../types/platform';
import { useWebsiteDesign } from '../context/WebsiteDesignContext';
import { buildWhatsAppChatUrl, formatWhatsAppDisplayNumber, normalizeWhatsAppSettings, validateAndNormalizeWhatsAppNumber } from '../utils/authorAndViewUtils';
import { WhatsAppButtonView } from './WebsiteFooter';

interface AdminNotificationManagerProps {
  onSelectAnnouncement?: (announcement: PushAnnouncement) => void;
}

export const AdminNotificationManager: React.FC<AdminNotificationManagerProps> = ({
  onSelectAnnouncement
}) => {
  const { user } = useAuth();
  const isAdmin = user?.email?.toLowerCase() === 'twizerefelix90@gmail.com';

  const [announcements, setAnnouncements] = useState<PushAnnouncement[]>([]);
  const [deviceTokens, setDeviceTokens] = useState<DeviceTokenInfo[]>([]);
  const [loadingDevices, setLoadingDevices] = useState<boolean>(true);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('high');
  const [targetAudience, setTargetAudience] = useState<'all' | 'subscribers'>('all');
  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ success: boolean; message: string } | null>(null);
  const [vapidKey, setVapidKey] = useState('');
  const [vapidSaved, setVapidSaved] = useState(false);
  const [supported, setSupported] = useState(true);

  // Check Web Push support on mount
  useEffect(() => {
    setSupported(isPushNotificationSupported());
    const currentKey = getFcmVapidKey();
    if (currentKey) {
      setVapidKey(currentKey);
    }
  }, []);

  // Subscribe to real-time announcements
  useEffect(() => {
    const unsubscribe = subscribeAnnouncements((items) => {
      setAnnouncements(items);
    });
    return () => unsubscribe();
  }, []);

  // Fetch registered devices
  const refreshDevices = async () => {
    if (!isAdmin) {
      setLoadingDevices(false);
      return;
    }
    setLoadingDevices(true);
    try {
      const tokens = await getAllRegisteredDeviceTokens();
      setDeviceTokens(tokens);
    } catch (err) {
      console.warn('Could not fetch device tokens:', err);
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      refreshDevices();
    }
  }, [isAdmin]);

  // Save VAPID key
  const handleSaveVapid = (e: React.FormEvent) => {
    e.preventDefault();
    saveFcmVapidKey(vapidKey.trim());
    setVapidSaved(true);
    setTimeout(() => setVapidSaved(false), 3000);
  };

  // Dispatch push announcement
  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      setSendResult({
        success: false,
        message: 'Only authorized administrator (twizerefelix90@gmail.com) can broadcast notifications.'
      });
      return;
    }

    if (!title.trim() || !body.trim()) {
      setSendResult({
        success: false,
        message: 'Please provide both announcement title and message body.'
      });
      return;
    }

    setIsSending(true);
    setSendResult(null);

    try {
      const result = await sendPushAnnouncement(
        {
          title: title.trim(),
          body: body.trim(),
          priority,
          targetAudience: targetAudience === 'subscribers' ? 'subscribers' : 'all'
        },
        user?.email || 'twizerefelix90@gmail.com',
        user?.displayName || 'Administrator'
      );

      if (result.success) {
        setTitle('');
        setBody('');
        setSendResult({
          success: true,
          message: `Push alert broadcasted successfully! Registered subscribers: ${result.deliveredCount} device(s).`
        });
        refreshDevices();
      } else {
        setSendResult({
          success: false,
          message: result.error || 'Failed to dispatch push notification.'
        });
      }
    } catch (err: any) {
      setSendResult({
        success: false,
        message: err.message || 'An unexpected error occurred while sending notification.'
      });
    } finally {
      setIsSending(false);
    }
  };

  // Test local notification
  const handleTestLocal = async () => {
    const success = await sendLocalTestNotification(
      'Test Alert: ISEZERANO ONLINE',
      'This is an instant preview test of how your breaking news alert appears on device screens.'
    );
    if (!success) {
      setSendResult({
        success: false,
        message: 'Notification permission not granted yet. Please allow notifications in your browser first.'
      });
    }
  };

  // Delete announcement
  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    if (window.confirm('Are you sure you want to delete this notification record?')) {
      try {
        await deletePushAnnouncement(id);
      } catch (err) {
        console.warn('Delete notice error:', err);
      }
    }
  };

  const uniqueSubscribersCount = new Set(deviceTokens.map((t) => t.ownerUid || t.token).filter(Boolean)).size;

  if (!isAdmin) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center text-red-700">
        <AlertTriangle className="w-12 h-12 mx-auto text-red-500 mb-3" />
        <h3 className="text-lg font-bold">Access Restricted</h3>
        <p className="text-sm mt-1">
          Only the designated administrator (<strong>twizerefelix90@gmail.com</strong>) has permission
          to manage push notifications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Top Banner / System Status */}
      <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 bg-emerald-500/20 text-emerald-300 text-xs font-semibold px-3 py-1 rounded-full border border-emerald-400/30">
              <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
              Real Push Notifications (FCM)
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              News Alerts Broadcast &amp; Subscribers
            </h2>
            <p className="text-emerald-100/80 text-sm max-w-2xl">
              Send breaking news alerts directly to subscriber phones and computers via Firebase Cloud
              Messaging, even when visitors are not currently browsing the site. {!supported ? '(Browser Web Push unsupported here)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleTestLocal}
              type="button"
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl backdrop-blur-sm border border-white/20 transition-all shadow-sm active:scale-95"
            >
              <Sparkles className="w-4 h-4 text-emerald-300" />
              Preview On My Screen
            </button>
            <button
              onClick={refreshDevices}
              type="button"
              className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition-all shadow-md active:scale-95"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDevices ? 'animate-spin' : ''}`} />
              Refresh Devices
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-emerald-700/50">
          <div className="bg-emerald-950/40 rounded-2xl p-4 border border-emerald-800/40">
            <div className="text-emerald-300 text-xs font-medium flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" /> Registered Devices
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-white">
              {deviceTokens.length}
            </div>
            <div className="text-[11px] text-emerald-200/60 mt-0.5">Active push targets</div>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-4 border border-emerald-800/40">
            <div className="text-emerald-300 text-xs font-medium flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Subscribed Readers
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-white">
              {uniqueSubscribersCount}
            </div>
            <div className="text-[11px] text-emerald-200/60 mt-0.5">Active subscriber endpoints</div>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-4 border border-emerald-800/40">
            <div className="text-emerald-300 text-xs font-medium flex items-center gap-1.5">
              <Bell className="w-4 h-4" /> Alerts Published
            </div>
            <div className="text-2xl sm:text-3xl font-black mt-1 text-white">
              {announcements.length}
            </div>
            <div className="text-[11px] text-emerald-200/60 mt-0.5">Stored in Firestore</div>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-4 border border-emerald-800/40">
            <div className="text-emerald-300 text-xs font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Reader Access
            </div>
            <div className="text-xl sm:text-2xl font-black mt-1 text-emerald-200">
              Open
            </div>
            <div className="text-[11px] text-emerald-200/60 mt-0.5">No sign-in required</div>
          </div>
        </div>
      </div>

      {/* Main Broadcast Composer & Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Broadcast Composer (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">
                    Compose Breaking News Alert
                  </h3>
                  <p className="text-xs text-slate-500">
                    Delivered with ISEZERANO ONLINE branding
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                Admin: {user?.email}
              </span>
            </div>

            <form onSubmit={handleSendAnnouncement} className="mt-6 space-y-5">
              {/* Target & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Target Audience
                  </label>
                  <select
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value as 'all' | 'subscribers')}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  >
                    <option value="all">All Readers &amp; Subscribers ({deviceTokens.length} devices)</option>
                    <option value="subscribers">Push Subscribers Only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Priority Level
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'normal' | 'high' | 'urgent')}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  >
                    <option value="normal">Standard News Alert</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Breaking News / Urgent</option>
                  </select>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Alert Headline *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Breaking News: Live Coverage Starting Now"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white font-medium"
                />
              </div>

              {/* Body */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Alert Summary *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Provide complete news alert details for readers."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
                  <span>Shown in the header bell &amp; news alert popup</span>
                  <span>{body.length} characters</span>
                </div>
              </div>

              {/* Status Alert */}
              {sendResult && (
                <div
                  className={`p-4 rounded-xl text-sm flex items-start gap-3 ${
                    sendResult.success
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-800 border border-red-200'
                  }`}
                >
                  {sendResult.success ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-semibold">{sendResult.success ? 'Success' : 'Notice'}</p>
                    <p className="text-xs mt-0.5">{sendResult.message}</p>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-slate-400" />
                  Alert appears instantly for visitors and subscribed devices.
                </div>
                <button
                  type="submit"
                  disabled={isSending || !title.trim() || !body.trim()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold px-7 py-3 rounded-xl transition-all shadow-md active:scale-95"
                >
                  {isSending ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Publishing Alert...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Publish News Alert
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Past Announcements Feed */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-800">
                    Published Alerts History
                  </h4>
                  <p className="text-xs text-slate-500">
                    Live synchronization with readers &amp; devices
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                {announcements.length} records
              </span>
            </div>

            {announcements.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Bell className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                <p className="text-sm font-medium">No alerts published yet.</p>
                <p className="text-xs mt-0.5">Use the form above to send your first news alert.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-4">
                {announcements.map((item) => (
                  <div
                    key={item.id}
                    className="py-4 hover:bg-slate-50/60 rounded-xl px-2 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            item.priority === 'urgent'
                              ? 'bg-red-100 text-red-700'
                              : item.priority === 'high'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.priority}
                        </span>
                        <h5 className="text-sm font-bold text-slate-800 hover:text-emerald-700 cursor-pointer"
                          onClick={() => onSelectAnnouncement?.(item)}
                        >
                          {item.title}
                        </h5>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {item.body}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span>By {item.senderName || item.sender}</span>
                        <span>•</span>
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                        <span>•</span>
                        <span className="text-emerald-600 font-semibold">
                          Target: {item.target === 'all_readers' ? 'All Readers' : item.target}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => onSelectAnnouncement?.(item)}
                        className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                      >
                        Preview
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete alert"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: FCM Settings & Connected Devices (1 col) */}
        <div className="space-y-6">
          {/* FCM VAPID Configuration Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800">
                  FCM Web Push Config
                </h4>
                <p className="text-[11px] text-slate-500">Firebase Cloud Messaging key</p>
              </div>
            </div>

            <form onSubmit={handleSaveVapid} className="mt-4 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Web Push Certificate (VAPID Key)
              </label>
              <textarea
                rows={3}
                placeholder="Paste VAPID public key from Firebase Console -> Project Settings -> Cloud Messaging -> Web Push certificates"
                value={vapidKey}
                onChange={(e) => setVapidKey(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-xs font-mono rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white"
              />

              {vapidSaved && (
                <div className="text-xs text-emerald-600 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Key updated successfully!
                </div>
              )}

              <div className="pt-1 flex items-center justify-between">
                <a
                  href="https://console.firebase.google.com/project/isezerano-news/settings/cloudmessaging"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  Firebase Console <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="submit"
                  className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold px-4 py-1.5 rounded-lg transition-colors"
                >
                  Save Key
                </button>
              </div>
            </form>

            <div className="mt-4 p-3 bg-amber-50/70 rounded-xl border border-amber-200/50 text-[11px] text-amber-800 space-y-1">
              <div className="font-bold flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Note on Token Generation
              </div>
              <p>
                When VAPID key is configured, browsers generate verified tokens that route through Google FCM servers. A default key is pre-bundled for ISEZERANO ONLINE.
              </p>
            </div>
          </div>

          {/* Registered Devices List */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <h4 className="text-sm font-bold text-slate-800">
                  Registered Devices ({deviceTokens.length})
                </h4>
              </div>
              <button
                onClick={refreshDevices}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingDevices ? (
              <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading devices...
              </div>
            ) : deviceTokens.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <Smartphone className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                <p>No devices registered yet.</p>
                <p className="text-[11px] mt-1 text-slate-500">
                  Readers register automatically when they click Enable Breaking News Alerts in the header bell.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto mt-2 pr-1 space-y-1">
                {deviceTokens.map((dev) => (
                  <div key={dev.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        {dev.deviceType === 'mobile' || dev.os === 'Android' || dev.os === 'iOS' ? (
                          <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Laptop className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        {dev.ownerName || 'News Reader'}
                      </span>
                      <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {dev.ownerEmail || 'Subscribed Device'}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
                      {dev.browser} • {dev.os}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Merged from AdminWhatsAppSettings.tsx ---

const BG_COLOR_PRESETS = [
  { label: 'WhatsApp Green', value: '#25D366' },
  { label: 'Deep WhatsApp', value: '#128C7E' },
  { label: 'Editorial Teal', value: '#0f766e' },
  { label: 'Newspaper Ink', value: '#0f172a' }
];

const TEXT_COLOR_PRESETS = [
  { label: 'White', value: '#ffffff' },
  { label: 'Dark Ink', value: '#0f172a' }
];

export const AdminWhatsAppSettings: React.FC = () => {
  const { isAdmin } = useAuth();
  const { whatsappContact, saveWhatsAppContactSettings, isPublishing } = useWebsiteDesign();

  const [draft, setDraft] = useState<WhatsAppContactSettings>(() =>
    normalizeWhatsAppSettings(whatsappContact)
  );
  const [phoneInput, setPhoneInput] = useState<string>(whatsappContact.phoneNumber);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!isDirty) {
      const synced = normalizeWhatsAppSettings(whatsappContact);
      setDraft(synced);
      setPhoneInput(synced.phoneNumber);
    }
  }, [whatsappContact, isDirty]);

  const phoneValidation = useMemo(
    () => validateAndNormalizeWhatsAppNumber(phoneInput),
    [phoneInput]
  );

  const previewSettings: WhatsAppContactSettings = useMemo(() => {
    const normalizedPreviewPhone = phoneValidation.valid
      ? phoneValidation.normalized
      : draft.phoneNumber;
    return {
      ...draft,
      phoneNumber: normalizedPreviewPhone
    };
  }, [draft, phoneValidation]);

  const generatedLink = useMemo(() => {
    if (!phoneValidation.valid) return '';
    return buildWhatsAppChatUrl(phoneValidation.normalized, draft.defaultMessage);
  }, [phoneValidation, draft.defaultMessage]);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Administrator Access Required</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the authorized administrator can inspect or modify WhatsApp Contact Settings.
        </p>
      </div>
    );
  }

  const updateField = <K extends keyof WhatsAppContactSettings>(
    key: K,
    value: WhatsAppContactSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setFeedback(null);
  };

  const handlePhoneChange = (value: string) => {
    setPhoneInput(value);
    setIsDirty(true);
    setFeedback(null);
    const check = validateAndNormalizeWhatsAppNumber(value);
    if (check.valid) {
      setDraft((prev) => ({ ...prev, phoneNumber: check.normalized }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const check = validateAndNormalizeWhatsAppNumber(phoneInput);
    if (!check.valid) {
      setFeedback({
        type: 'error',
        message: check.error || 'Please enter a valid WhatsApp phone number with country code.'
      });
      return;
    }

    const cleanButtonText = draft.buttonText.trim() || DEFAULT_WHATSAPP_CONTACT.buttonText;
    const payload: WhatsAppContactSettings = {
      ...draft,
      phoneNumber: check.normalized,
      buttonText: cleanButtonText,
      defaultMessage: draft.defaultMessage.trim()
    };

    const result = await saveWhatsAppContactSettings(payload);
    if (result.success) {
      setDraft(payload);
      setPhoneInput(payload.phoneNumber);
      setIsDirty(false);
      setFeedback({
        type: 'success',
        message: `WhatsApp Contact Settings saved! Public website updated to ${formatWhatsAppDisplayNumber(payload.phoneNumber)}.`
      });
    } else {
      setFeedback({
        type: 'error',
        message: result.error || 'Failed to save WhatsApp Contact Settings.'
      });
    }
  };

  const handleDiscard = () => {
    const current = normalizeWhatsAppSettings(whatsappContact);
    setDraft(current);
    setPhoneInput(current.phoneNumber);
    setIsDirty(false);
    setFeedback(null);
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_WHATSAPP_CONTACT });
    setPhoneInput(DEFAULT_WHATSAPP_CONTACT.phoneNumber);
    setIsDirty(true);
    setFeedback(null);
  };

  const handleCopyGeneratedLink = () => {
    if (!generatedLink || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(generatedLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                WhatsApp Contact Settings
              </h2>
              <p className="text-xs text-slate-600">
                Manage the public WhatsApp support phone number, visibility, greeting message, and button design.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 font-medium block text-[11px]">Active Saved Number</span>
            <span className="font-mono font-bold text-slate-900">
              {formatWhatsAppDisplayNumber(whatsappContact.phoneNumber)}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 font-medium block text-[11px]">Public Status</span>
            <span className={`font-bold ${whatsappContact.enabled ? 'text-emerald-700' : 'text-slate-600'}`}>
              {whatsappContact.enabled ? 'Enabled on Website' : 'Disabled (Hidden)'}
            </span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center space-x-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Split Workspace: Controls + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Settings Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6"
        >
          {/* 1. Feature Enable / Disable Switch */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Public WhatsApp Contact Button
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Turn off to temporarily hide the WhatsApp button across all public pages.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enabled}
              aria-label="Enable or disable WhatsApp contact feature"
              onClick={() => updateField('enabled', !draft.enabled)}
              className="flex items-center space-x-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
            >
              {draft.enabled ? (
                <>
                  <ToggleRight className="w-7 h-7 text-emerald-600" />
                  <span className="text-xs font-bold text-emerald-700">Enabled</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-7 h-7 text-slate-400" />
                  <span className="text-xs font-bold text-slate-600">Disabled</span>
                </>
              )}
            </button>
          </div>

          {/* 2. Phone Number Management */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="whatsapp-phone-input"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                WhatsApp Phone Number (With Country Code)
              </label>
              <input
                id="whatsapp-phone-input"
                type="tel"
                value={phoneInput}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="+2507XXXXXXXX"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono text-slate-900 focus:outline-hidden focus:ring-2 transition-all ${
                  phoneValidation.valid
                    ? 'border-slate-300 focus:ring-teal-500 bg-white'
                    : 'border-red-400 focus:ring-red-400 bg-red-50/40'
                }`}
              />
              {!phoneValidation.valid ? (
                <p className="mt-1.5 text-xs font-medium text-red-600 flex items-center space-x-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{phoneValidation.error}</span>
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-600">
                  Stored format: <code className="font-mono font-bold text-slate-900">{phoneValidation.normalized}</code>
                  {' · '}
                  WhatsApp link digits: <code className="font-mono text-slate-800">{phoneValidation.waMeDigits}</code>
                </p>
              )}
            </div>

            {generatedLink && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-500">
                    Generated WhatsApp Link Preview
                  </span>
                  <span className="block text-xs font-mono text-teal-800 truncate">
                    {generatedLink}
                  </span>
                </div>
                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyGeneratedLink}
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={generatedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    title="Test link in a new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Test</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* 3. Button Text & Optional Default Greeting Message */}
          <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label
                htmlFor="whatsapp-button-text"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Button Text
              </label>
              <input
                id="whatsapp-button-text"
                type="text"
                value={draft.buttonText}
                onChange={(e) => updateField('buttonText', e.target.value)}
                placeholder="Twandikire kuri WhatsApp"
                maxLength={60}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="whatsapp-default-message"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Optional Default Greeting Message
              </label>
              <textarea
                id="whatsapp-default-message"
                rows={2}
                value={draft.defaultMessage}
                onChange={(e) => updateField('defaultMessage', e.target.value)}
                placeholder="Leave blank for a clean link without pre-filled message, or enter a greeting..."
                maxLength={280}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Automatically pre-fills the chat box when a visitor clicks the button.
              </p>
            </div>
          </div>

          {/* 4. Appearance & Layout Customization */}
          <div className="space-y-5 pt-3 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Button Appearance &amp; Layout
            </h3>

            {/* Colors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Background Color
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    aria-label="Button background color picker"
                    value={draft.backgroundColor}
                    onChange={(e) => updateField('backgroundColor', e.target.value)}
                    className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    aria-label="Button background hex color"
                    value={draft.backgroundColor}
                    onChange={(e) => updateField('backgroundColor', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {BG_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateField('backgroundColor', preset.value)}
                      title={preset.label}
                      className={`inline-flex items-center space-x-1.5 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                        draft.backgroundColor.toLowerCase() === preset.value.toLowerCase()
                          ? 'border-slate-900 bg-slate-100 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.value }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Text Color
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    aria-label="Button text color picker"
                    value={draft.textColor}
                    onChange={(e) => updateField('textColor', e.target.value)}
                    className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    aria-label="Button text hex color"
                    value={draft.textColor}
                    onChange={(e) => updateField('textColor', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {TEXT_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateField('textColor', preset.value)}
                      className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                        draft.textColor.toLowerCase() === preset.value.toLowerCase()
                          ? 'border-slate-900 bg-slate-100 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-slate-300"
                        style={{ backgroundColor: preset.value }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Position, Display Mode, Size, Shape */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">
                  Position / Alignment
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'bottom-left', label: 'Bottom Left' },
                      { id: 'bottom-right', label: 'Bottom Right' }
                    ] as { id: WhatsAppButtonPosition; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('position', opt.id)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        draft.position === opt.id
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">
                  Display Mode
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'floating', label: 'Floating Overlay' },
                      { id: 'normal', label: 'Normal Button' }
                    ] as { id: WhatsAppButtonDisplayMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('displayMode', opt.id)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        draft.displayMode === opt.id
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">
                  Button Size
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'small', label: 'Small' },
                      { id: 'medium', label: 'Medium' },
                      { id: 'large', label: 'Large' }
                    ] as { id: WhatsAppButtonSize; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('size', opt.id)}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        draft.size === opt.id
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">
                  Button Shape
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'rounded', label: 'Rounded' },
                      { id: 'pill', label: 'Pill' }
                    ] as { id: WhatsAppButtonShape; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('shape', opt.id)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        draft.shape === opt.id
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Icon Visibility Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50">
              <div className="flex items-center space-x-2.5">
                {draft.showIcon ? (
                  <Eye className="w-4 h-4 text-teal-700" />
                ) : (
                  <EyeOff className="w-4 h-4 text-slate-500" />
                )}
                <div>
                  <span className="block text-xs font-bold text-slate-900">
                    WhatsApp Icon Visibility
                  </span>
                  <span className="block text-[11px] text-slate-600">
                    Show or hide the WhatsApp logo beside the button text.
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.showIcon}
                aria-label="Toggle WhatsApp icon visibility"
                onClick={() => updateField('showIcon', !draft.showIcon)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                  draft.showIcon
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {draft.showIcon ? 'Shown' : 'Hidden'}
              </button>
            </div>
          </div>

          {/* 5. Form Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
              {isDirty && (
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <span>Discard Unsaved</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isPublishing || !phoneValidation.valid}
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm cursor-pointer transition-all"
            >
              {isPublishing ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isPublishing ? 'Saving Settings...' : 'Save WhatsApp Settings'}</span>
            </button>
          </div>
        </form>

        {/* Right Column: Live Interactive Preview BEFORE Saving */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Preview</h3>
              <p className="text-xs text-slate-600">
                Inspect changes live before saving to the website.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  previewDevice === 'desktop'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  previewDevice === 'mobile'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>
          </div>

          {/* Preview Stage */}
          <div className="bg-slate-100 rounded-xl p-4 border border-slate-200 flex justify-center">
            <div
              className={`relative bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden flex flex-col justify-between transition-all duration-200 ${
                previewDevice === 'mobile' ? 'w-72 min-h-[340px]' : 'w-full min-h-[340px]'
              }`}
            >
              {/* Simulated Newspaper Page Wireframe */}
              <div>
                <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase">
                    ISEZERANO ONLINE
                  </span>
                  <span className="text-[10px] text-slate-300">
                    {previewDevice === 'mobile' ? 'Mobile' : 'Desktop'}
                  </span>
                </div>
                <div className="p-4 space-y-3">
                  <div className="h-3 w-28 bg-teal-100 rounded" />
                  <div className="h-5 w-4/5 bg-slate-200 rounded" />
                  <div className="h-3 w-full bg-slate-100 rounded" />
                  <div className="h-3 w-5/6 bg-slate-100 rounded" />
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div className="h-16 bg-slate-100 rounded-lg border border-slate-200" />
                    <div className="h-16 bg-slate-100 rounded-lg border border-slate-200" />
                  </div>
                </div>
              </div>

              {/* Disabled Banner OR Live Button */}
              {!previewSettings.enabled ? (
                <div className="m-4 p-3 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-center text-xs text-slate-600 font-medium">
                  WhatsApp contact button is currently disabled and hidden on the public website.
                </div>
              ) : previewSettings.displayMode === 'normal' ? (
                <WhatsAppButtonView settings={previewSettings} previewMode={true} />
              ) : (
                <div className="h-20 relative">
                  <WhatsAppButtonView settings={previewSettings} previewMode={true} />
                </div>
              )}
            </div>
          </div>

          {/* Preview Summary Details */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Status</span>
              <span className="font-bold text-slate-900">
                {previewSettings.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Number</span>
              <span className="font-mono font-bold text-slate-900">
                {phoneValidation.valid ? phoneValidation.normalized : 'Invalid number'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Mode &amp; Position</span>
              <span className="font-semibold text-slate-900">
                {previewSettings.displayMode === 'floating' ? 'Floating' : 'Normal'} •{' '}
                {previewSettings.position === 'bottom-left' ? 'Bottom Left' : 'Bottom Right'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Style</span>
              <span className="font-semibold text-slate-900 capitalize">
                {previewSettings.size} • {previewSettings.shape} •{' '}
                {previewSettings.showIcon ? 'Icon On' : 'Text Only'}
              </span>
            </div>
            {isDirty && (
              <div className="pt-2 border-t border-slate-200 text-amber-800 font-semibold">
                You have unsaved preview changes. Click &ldquo;Save WhatsApp Settings&rdquo; to publish.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
