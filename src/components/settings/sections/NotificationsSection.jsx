import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Volume2,
  VolumeX,
  Bell,
  BellOff,
  Eye,
  EyeOff,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Moon,
  MoonStar,
  MessageSquare,
  UsersRound,
  Phone,
  UserPlus,
  Shield,
  Info,
  AtSign,
  Smile,
  Paperclip,
  Clock,
  Sparkles,
  Smartphone,
  Vibrate,
  Calendar,
  Sliders,
  Check,
  Search,
  Radio,
  Volume1,
} from "lucide-react";
import { customToast } from "../../toast";
import SettingsCard from "../common/SettingsCard";
import SettingsRow from "../common/SettingsRow";
import SettingsToggle from "../common/SettingsToggle";
import { useNotificationSettingsStore } from "../../../store/useNotificationSettingsStore";
import {
  getPermissionState,
  requestPermission,
  playMessageSound,
  showDesktopNotification,
  triggerVibration,
} from "../../../services/notificationService";
import { ensureWebPushSubscribed } from "../../../services/pushSubscriptionManager";

const DAYS_OF_WEEK = [
  { label: "Sun", value: 0 },
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
];

const RINGTONES = [
  { id: "default", name: "Default Chime" },
  { id: "soft_bell", name: "Soft Bell" },
  { id: "crisp_pulse", name: "Crisp Pulse" },
  { id: "subtle_ding", name: "Subtle Ding" },
];

const CALL_RINGTONES = [
  { id: "classic_ring", name: "Classic Ring" },
  { id: "modern_pulse", name: "Modern Pulse" },
  { id: "gentle_melody", name: "Gentle Melody" },
];

export default function NotificationsSection() {
  const {
    settings,
    preferences,
    loading,
    saving,
    updateSetting,
    updatePreference,
    toggleMasterNotifications,
    enableAllNotifications,
    disableAllNotifications,
    loadSettings,
    unmuteChat,
  } = useNotificationSettingsStore();

  const [permissionState, setPermissionState] = useState(getPermissionState());
  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [mutedSearch, setMutedSearch] = useState("");
  const [callRingtone, setCallRingtone] = useState("classic_ring");

  const syncPermission = useCallback(() => {
    setPermissionState(getPermissionState());
  }, []);

  useEffect(() => {
    syncPermission();
    window.addEventListener("focus", syncPermission);
    return () => window.removeEventListener("focus", syncPermission);
  }, [syncPermission]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (saving) {
      setShowSavedFeedback(false);
    } else {
      setShowSavedFeedback(true);
      const timer = setTimeout(() => setShowSavedFeedback(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [saving]);

  const masterActive =
    settings.masterEnabled !== false && preferences.masterEnabled !== false;

  const handleToggleDesktopNotifications = async (enabled) => {
    if (!enabled) {
      await updateSetting("desktopNotifications", false);
      return;
    }

    const currentPerm = getPermissionState();

    if (currentPerm === "unsupported") {
      customToast.error(
        "This browser does not support native desktop notifications.",
      );
      return;
    }

    if (currentPerm === "denied") {
      customToast.error(
        "Notifications are blocked in your browser settings. Please allow notifications for this site to enable this feature.",
        { duration: 5000 },
      );
      return;
    }

    if (currentPerm === "default") {
      const result = await requestPermission();
      setPermissionState(result);

      if (result === "granted") {
        await updateSetting("desktopNotifications", true);
        void ensureWebPushSubscribed({ requestPermissionIfNeeded: false, forceRefresh: true });
        customToast.success("Desktop notifications enabled!");
      } else if (result === "denied") {
        customToast.error(
          "Notification permission was denied. Please allow notifications in your browser address bar.",
        );
      } else {
        customToast.info("Notification permission was dismissed.");
      }
      return;
    }

    if (currentPerm === "granted") {
      await updateSetting("desktopNotifications", true);
      void ensureWebPushSubscribed({ requestPermissionIfNeeded: false, forceRefresh: true });
    }
  };

  const handleVolumePreview = (vol) => {
    playMessageSound({
      volume: vol,
      soundEnabled: true,
      masterEnabled: true,
      force: true,
    });
  };

  const handleSendTestNotification = () => {
    setIsTesting(true);

    if (settings.soundEnabled) {
      playMessageSound({
        volume: settings.soundVolume,
        soundEnabled: true,
        masterEnabled: true,
        force: true,
      });
    }

    if (settings.vibrationEnabled) {
      triggerVibration([150, 80, 150]);
    }

    const perm = getPermissionState();
    if (settings.desktopNotifications && perm === "granted") {
      showDesktopNotification({
        senderName: "Chatty Messenger",
        text: "Test notification: audio chime, vibration, and preview settings are functioning normally!",
        chatId: "test_preview_chat",
        messageType: "text",
        showPreview: settings.showPreview,
        previewPrivacy: settings.previewPrivacy,
        masterEnabled: true,
        desktopNotifications: true,
        force: true,
      });
      customToast.success("Test notification dispatched!");
    } else if (perm === "denied") {
      customToast.error(
        "Sound played. Desktop notifications could not be shown because browser permission is blocked.",
      );
    } else if (!settings.desktopNotifications) {
      customToast.info(
        "Audio chime played. Enable desktop notifications to see system alerts.",
      );
    } else {
      customToast.info(
        "Audio chime played. Grant browser notification permission to view system banners.",
      );
    }

    setTimeout(() => setIsTesting(false), 600);
  };

  const handleDndDurationChange = async (durationHours) => {
    if (durationHours === 0) {
      await updatePreference("dndEnabled", false);
      await updatePreference("dndUntil", null);
      customToast.info("Do Not Disturb disabled");
      return;
    }

    const untilDate =
      durationHours === -1
        ? null
        : new Date(Date.now() + durationHours * 3600 * 1000).toISOString();

    await updatePreference("dndEnabled", true);
    await updatePreference("dndUntil", untilDate);
    customToast.success(
      durationHours === -1
        ? "Do Not Disturb enabled indefinitely"
        : `Do Not Disturb enabled for ${durationHours} hour${durationHours > 1 ? "s" : ""}`,
    );
  };

  const handleToggleQuietHoursDay = async (dayVal) => {
    const currentDays = preferences.quietHoursDays || [0, 1, 2, 3, 4, 5, 6];
    let nextDays;
    if (currentDays.includes(dayVal)) {
      if (currentDays.length === 1) {
        customToast.info("Quiet Hours schedule requires at least one active day.");
        return;
      }
      nextDays = currentDays.filter((d) => d !== dayVal);
    } else {
      nextDays = [...currentDays, dayVal].sort((a, b) => a - b);
    }
    await updatePreference("quietHoursDays", nextDays);
  };

  const filteredMutedConversations = useMemo(() => {
    const list = preferences.mutedConversations || [];
    if (!mutedSearch.trim()) return list;
    return list.filter((id) =>
      id.toLowerCase().includes(mutedSearch.trim().toLowerCase()),
    );
  }, [preferences.mutedConversations, mutedSearch]);

  const filteredMutedGroups = useMemo(() => {
    const list = preferences.mutedGroups || [];
    if (!mutedSearch.trim()) return list;
    return list.filter((id) =>
      id.toLowerCase().includes(mutedSearch.trim().toLowerCase()),
    );
  }, [preferences.mutedGroups, mutedSearch]);

  const isPermissionRevoked =
    settings.desktopNotifications && permissionState === "denied";

  return (
    <div className="space-y-6 max-w-full min-w-0">
      {/* =========================================================================
          1. MASTER NOTIFICATION CONTROL (REDESIGNED HERO CARD)
          Uses clean horizontal flexbox: [ICON] [TITLE + DESC + STATUS] [TOGGLE]
          Guarantees zero vertical character wrapping.
         ========================================================================= */}
      <div className="rounded-2xl sm:rounded-3xl border border-base-300/80 bg-base-100 p-4 sm:p-6 shadow-sm transition-all hover:border-base-content/20">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full">
          {/* Left Side: Icon + Title + Description + Status */}
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
            <span
              className={`flex size-11 sm:size-12 shrink-0 items-center justify-center rounded-2xl border transition-colors shadow-2xs ${
                masterActive
                  ? "bg-primary/12 text-primary border-primary/25"
                  : "bg-base-200 text-base-content/50 border-base-300"
              }`}
              aria-hidden="true"
            >
              {masterActive ? (
                <Bell className="size-5 sm:size-5.5 text-primary" />
              ) : (
                <BellOff className="size-5 sm:size-5.5" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-base-content tracking-tight">
                  Master Notification Switch
                </h2>
                <span
                  className={`badge badge-sm font-bold text-[10px] tracking-wide rounded-full ${
                    masterActive
                      ? "bg-primary/15 text-primary border border-primary/30"
                      : "bg-warning/15 text-warning border border-warning/30"
                  }`}
                >
                  {masterActive ? "ACTIVE" : "PAUSED"}
                </span>
                {saving ? (
                  <span className="flex items-center gap-1 text-[11px] text-primary font-medium ml-1">
                    <Loader2 className="size-3 animate-spin" />
                    <span>Saving…</span>
                  </span>
                ) : showSavedFeedback ? (
                  <span className="flex items-center gap-1 text-[11px] text-success font-medium ml-1">
                    <CheckCircle2 className="size-3" />
                    <span>Saved</span>
                  </span>
                ) : null}
              </div>

              <p className="mt-1 text-xs sm:text-sm text-base-content/65 leading-relaxed break-normal [overflow-wrap:anywhere]">
                Turn all incoming message alerts and notifications on or off across your devices.
              </p>
            </div>
          </div>

          {/* Right Side: Toggle Switch */}
          <div className="shrink-0 self-end sm:self-center ml-auto sm:ml-2">
            <SettingsToggle
              checked={masterActive}
              onChange={(val) => toggleMasterNotifications(val)}
              disabled={loading || saving}
              label="Master Notification Switch"
            />
          </div>
        </div>

        {/* Sub-Banner: Status Info & Quick Actions */}
        <div className="mt-4 pt-4 border-t border-base-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-base-content/75 min-w-0">
            <Shield className="size-4 shrink-0 text-primary" />
            <span className="truncate">
              {masterActive
                ? "Notifications are currently active across all channels."
                : "All notifications are paused. Critical security alerts are always delivered."}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => enableAllNotifications()}
              disabled={masterActive || saving}
              className="btn btn-xs rounded-lg font-semibold text-[11px] h-8 px-3 transition-all disabled:opacity-40 btn-primary"
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={() => disableAllNotifications()}
              disabled={!masterActive || saving}
              className="btn btn-xs rounded-lg font-semibold text-[11px] h-8 px-3 transition-all disabled:opacity-40 btn-ghost border border-base-300 text-base-content/75 hover:bg-base-200"
            >
              Disable All
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. MESSAGE & CONTENT NOTIFICATIONS
         ========================================================================= */}
      <SettingsCard
        title="Message Notifications"
        subtitle="Manage alerts for one-on-one chats, group channels, communities, and mentions."
      >
        <SettingsRow
          title="New direct messages"
          desc="Notifications for one-on-one personal conversations"
          icon={MessageSquare}
          toggle={
            <SettingsToggle
              checked={preferences.messagesPersonal !== false}
              onChange={(val) => updatePreference("messagesPersonal", val)}
              disabled={loading || saving}
              label="Direct messages"
            />
          }
        />

        <SettingsRow
          title="Group message alerts"
          desc="Notifications for new messages in joined group chats"
          icon={UsersRound}
          toggle={
            <SettingsToggle
              checked={preferences.messagesGroup !== false}
              onChange={(val) => updatePreference("messagesGroup", val)}
              disabled={loading || saving}
              label="Group messages"
            />
          }
        />

        <SettingsRow
          title="Community message alerts"
          desc="Alerts for announcements and conversations in public or private communities"
          icon={UsersRound}
          toggle={
            <SettingsToggle
              checked={preferences.messagesCommunity !== false}
              onChange={(val) => updatePreference("messagesCommunity", val)}
              disabled={loading || saving}
              label="Community messages"
            />
          }
        />

        <SettingsRow
          title="Broadcast announcements"
          desc="Important broadcast alerts published in official community channels"
          icon={Info}
          toggle={
            <SettingsToggle
              checked={preferences.systemAnnouncements !== false}
              onChange={(val) => updatePreference("systemAnnouncements", val)}
              disabled={loading || saving}
              label="Announcements"
            />
          }
        />

        <SettingsRow
          title="Replies & quoted messages"
          desc="Alerts when someone replies directly to one of your messages"
          icon={MessageSquare}
          toggle={
            <SettingsToggle
              checked={preferences.messageReplies !== false}
              onChange={(val) => updatePreference("messageReplies", val)}
              disabled={loading || saving}
              label="Replies & quotes"
            />
          }
        />

        <SettingsRow
          title="Mentions & @all tags"
          desc="Alerts when you are mentioned by username or with group @all mentions"
          icon={AtSign}
          toggle={
            <SettingsToggle
              checked={preferences.messageMentions !== false}
              onChange={(val) => updatePreference("messageMentions", val)}
              disabled={loading || saving}
              label="Mentions"
            />
          }
        />

        <SettingsRow
          title="Message emoji reactions"
          desc="Alerts when members react with emojis to your shared messages"
          icon={Smile}
          toggle={
            <SettingsToggle
              checked={preferences.messageReactions !== false}
              onChange={(val) => updatePreference("messageReactions", val)}
              disabled={loading || saving}
              label="Message reactions"
            />
          }
        />

        <SettingsRow
          title="Media & attachments"
          desc="Alerts for incoming photos, videos, voice notes, documents, and locations"
          icon={Paperclip}
          toggle={
            <SettingsToggle
              checked={preferences.mediaNotifications !== false}
              onChange={(val) => updatePreference("mediaNotifications", val)}
              disabled={loading || saving}
              label="Media & attachments"
            />
          }
        />
      </SettingsCard>

      {/* =========================================================================
          3. SOUND & AUDIO SETTINGS
         ========================================================================= */}
      <SettingsCard
        title="Sound Settings"
        subtitle="Configure incoming audio chimes, volume levels, call ringtones, and sound previews."
      >
        <SettingsRow
          title="Notification sounds"
          desc="Play audio chimes when incoming messages and alerts arrive"
          icon={settings.soundEnabled ? Volume2 : VolumeX}
          toggle={
            <SettingsToggle
              checked={settings.soundEnabled}
              onChange={(val) => updateSetting("soundEnabled", val)}
              disabled={loading || saving}
              label="Notification sounds"
            />
          }
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleVolumePreview(settings.soundVolume)}
              disabled={!settings.soundEnabled || loading}
              className="btn btn-ghost btn-sm rounded-xl gap-2 border border-base-300 text-xs font-semibold px-3 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              title="Preview chime"
              aria-label="Preview message sound"
            >
              <Volume2
                className={`size-4 ${
                  settings.soundEnabled ? "text-primary" : "text-base-content/40"
                }`}
              />
              <span>Preview Chime</span>
            </button>
          </div>
        </SettingsRow>

        {/* Volume Slider Control */}
        <SettingsRow
          title="Notification volume"
          desc="Adjust the playback volume of incoming message audio alerts"
          icon={settings.soundVolume > 0 ? Volume1 : VolumeX}
          badge={`${settings.soundVolume}%`}
          disabled={!settings.soundEnabled || loading}
        >
          <div className="w-full space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-semibold text-base-content/70">
              <span>Volume level</span>
              <span className="font-mono tabular-nums text-primary font-bold">
                {settings.soundVolume}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={settings.soundVolume}
              disabled={!settings.soundEnabled || loading}
              onChange={(e) =>
                updateSetting("soundVolume", Number(e.target.value))
              }
              onMouseUp={() => handleVolumePreview(settings.soundVolume)}
              onTouchEnd={() => handleVolumePreview(settings.soundVolume)}
              className="range range-primary range-sm w-full disabled:opacity-40 cursor-pointer"
              aria-label="Sound volume"
            />
          </div>
        </SettingsRow>

        {/* Message Chime Selector */}
        <SettingsRow
          title="Message notification sound"
          desc="Select the audio chime melody for incoming messages"
          icon={Sliders}
          disabled={!settings.soundEnabled || loading}
        >
          <div className="flex items-center gap-2.5">
            <select
              value={settings.ringtone || "default"}
              onChange={(e) => updateSetting("ringtone", e.target.value)}
              disabled={!settings.soundEnabled || loading}
              className="select select-bordered select-sm rounded-xl bg-base-100 text-xs font-medium focus:border-primary w-full sm:w-64"
            >
              {RINGTONES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </SettingsRow>

        {/* Call Ringtone Selector */}
        <SettingsRow
          title="Call ringtone"
          desc="Select the melody for incoming voice and video calls"
          icon={Phone}
        >
          <div className="flex items-center gap-2.5">
            <select
              value={callRingtone}
              onChange={(e) => setCallRingtone(e.target.value)}
              className="select select-bordered select-sm rounded-xl bg-base-100 text-xs font-medium focus:border-primary w-full sm:w-64"
            >
              {CALL_RINGTONES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </SettingsRow>

        {/* Vibration */}
        <SettingsRow
          title="Haptic vibration"
          desc="Vibrate on mobile devices when messages or calls arrive"
          icon={Vibrate}
          toggle={
            <SettingsToggle
              checked={settings.vibrationEnabled !== false}
              onChange={(val) => updateSetting("vibrationEnabled", val)}
              disabled={loading || saving}
              label="Haptic vibration"
            />
          }
        />

        {/* Send Test Notification Button */}
        <SettingsRow
          title="Sound & alert test"
          desc="Trigger a sample chime, haptic vibration, and system popup"
          icon={Send}
        >
          <button
            type="button"
            onClick={handleSendTestNotification}
            disabled={isTesting || loading}
            className="btn btn-primary btn-sm rounded-xl gap-2 shadow-sm font-semibold w-full sm:w-auto"
          >
            {isTesting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            <span>Send Test Notification</span>
          </button>
        </SettingsRow>
      </SettingsCard>

      {/* =========================================================================
          4. DESKTOP & BROWSER NOTIFICATIONS
         ========================================================================= */}
      <SettingsCard
        title="Desktop Notifications"
        subtitle="Configure operating system popups, browser permissions, and in-app alerts."
      >
        <SettingsRow
          title="Browser / desktop notifications"
          desc="Display native operating system banners when Chatty is in the background or minimized"
          icon={settings.desktopNotifications ? Bell : BellOff}
          toggle={
            <SettingsToggle
              checked={
                settings.desktopNotifications && permissionState !== "denied"
              }
              onChange={handleToggleDesktopNotifications}
              disabled={loading || saving || permissionState === "unsupported"}
              label="Desktop notifications"
            />
          }
        />

        {isPermissionRevoked && (
          <div className="rounded-xl bg-error/10 border border-error/20 p-3 text-xs text-error flex items-start gap-2.5 my-2">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Desktop notifications are blocked by your browser
              </p>
              <p className="text-error/80 leading-relaxed text-[11px]">
                To receive desktop banners, click the permissions lock icon next
                to the URL in your browser address bar and set Notifications to{" "}
                <strong>Allow</strong>.
              </p>
            </div>
          </div>
        )}

        {permissionState === "unsupported" && (
          <div className="rounded-xl bg-warning/10 border border-warning/20 p-3 text-xs text-warning flex items-start gap-2.5 my-2">
            <HelpCircle className="size-4 shrink-0 mt-0.5" />
            <p className="text-[11px]">
              Your browser does not support the Web Notification API. Audio
              chimes and in-app banners will continue to function normally.
            </p>
          </div>
        )}

        <SettingsRow
          title="In-app alert banners"
          desc="Show floating toast notifications and badge counts inside the web app"
          icon={Bell}
          toggle={
            <SettingsToggle
              checked={settings.inAppNotifications !== false}
              onChange={(val) => updateSetting("inAppNotifications", val)}
              disabled={loading || saving}
              label="In-app alerts"
            />
          }
        />

        <SettingsRow
          title="Push notifications"
          desc="Deliver notifications to mobile devices when you are away from desktop"
          icon={Smartphone}
          toggle={
            <SettingsToggle
              checked={settings.pushNotifications !== false}
              onChange={(val) => updateSetting("pushNotifications", val)}
              disabled={loading || saving}
              label="Push notifications"
            />
          }
        />
      </SettingsCard>

      {/* =========================================================================
          5. NOTIFICATION PREVIEW PRIVACY
         ========================================================================= */}
      <div id="message-preview" className="scroll-mt-24">
      <SettingsCard
        title="Message Preview"
        subtitle="Manage how message previews appear on lock screens and system banners."
      >
        <div className="py-2 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                id: "full",
                title: "Full Preview",
                desc: "Sender name, avatar, and message snippet are visible.",
                sampleSender: "Alex Rivera",
                sampleBody: "Hey, are you free for the design sync?",
              },
              {
                id: "sender_only",
                title: "Sender Only",
                desc: "Sender name is shown; message content is redacted.",
                sampleSender: "Alex Rivera",
                sampleBody: "New message",
              },
              {
                id: "hidden",
                title: "Hidden / Generic",
                desc: "All sender and message details are completely hidden.",
                sampleSender: "Chatty",
                sampleBody: "New notification",
              },
            ].map((option) => {
              const selected =
                (settings.previewPrivacy || "full") === option.id;

              return (
                <div
                  key={option.id}
                  onClick={() => updateSetting("previewPrivacy", option.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                    selected
                      ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/40"
                      : "bg-base-200/50 border-base-300 hover:bg-base-200/80"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-base-content flex items-center gap-1.5">
                      {selected ? (
                        <Check className="size-3.5 text-primary" />
                      ) : (
                        <span className="size-3.5 rounded-full border border-base-content/40 inline-block" />
                      )}
                      <span>{option.title}</span>
                    </span>
                    {selected && (
                      <span className="badge badge-primary badge-xs font-bold text-[9px]">
                        ACTIVE
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-base-content/65 leading-relaxed">
                    {option.desc}
                  </p>

                  {/* Mock Visual Preview Card */}
                  <div className="p-2.5 rounded-xl bg-base-100 border border-base-300/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="size-5 rounded-full bg-primary/20 text-primary grid place-items-center text-[10px] font-bold">
                        {option.sampleSender.charAt(0)}
                      </div>
                      <span className="text-[11px] font-bold text-base-content truncate">
                        {option.sampleSender}
                      </span>
                      <span className="text-[9px] text-base-content/40 ml-auto">
                        now
                      </span>
                    </div>
                    <p className="text-[11px] text-base-content/75 truncate pl-7">
                      {option.sampleBody}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </SettingsCard>
      </div>

      {/* =========================================================================
          6. DO NOT DISTURB & SCHEDULED QUIET HOURS
         ========================================================================= */}
      <SettingsCard
        title="Quiet Hours & Do Not Disturb"
        subtitle="Temporarily silence incoming alerts or set recurring quiet hours schedules."
      >
        {/* Quick DND Toggle */}
        <SettingsRow
          title="Quick Do Not Disturb (DND)"
          desc="Temporarily silence incoming alerts. Security alerts will always bypass DND."
          icon={preferences.dndEnabled ? MoonStar : Moon}
          badge={preferences.dndEnabled ? "ACTIVE" : null}
          toggle={
            <SettingsToggle
              checked={preferences.dndEnabled}
              onChange={(val) => handleDndDurationChange(val ? -1 : 0)}
              disabled={loading || saving}
              label="Do Not Disturb"
            />
          }
        />

        {preferences.dndEnabled && (
          <div className="p-3 bg-base-200/50 rounded-xl border border-base-300 space-y-2.5 mb-2">
            <div className="flex items-center justify-between text-xs font-semibold text-base-content/80">
              <span className="flex items-center gap-1.5">
                <Clock className="size-3.5 text-primary" />
                <span>Mute duration</span>
              </span>
              {preferences.dndUntil && (
                <span className="text-[11px] text-primary font-mono font-bold">
                  Until{" "}
                  {new Date(preferences.dndUntil).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { label: "1 hour", hours: 1 },
                { label: "8 hours", hours: 8 },
                { label: "24 hours", hours: 24 },
                { label: "Until turned off", hours: -1 },
              ].map(({ label, hours }) => {
                const isSelected =
                  hours === -1
                    ? !preferences.dndUntil
                    : preferences.dndUntil &&
                      Math.abs(
                        new Date(preferences.dndUntil).getTime() -
                          Date.now() -
                          hours * 3600 * 1000,
                      ) < 180000;

                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => handleDndDurationChange(hours)}
                    className={`btn btn-xs rounded-lg border-0 h-8 text-[11px] font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary text-primary-content font-bold shadow-2xs"
                        : "bg-base-200 text-base-content/70 hover:bg-base-300"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Scheduled Quiet Hours */}
        <SettingsRow
          title="Scheduled Quiet Hours"
          desc="Automatically silence non-critical alerts on a recurring daily or weekly schedule"
          icon={Calendar}
          toggle={
            <SettingsToggle
              checked={preferences.quietHoursEnabled}
              onChange={(val) => updatePreference("quietHoursEnabled", val)}
              disabled={loading || saving}
              label="Scheduled Quiet Hours"
            />
          }
        />

        {preferences.quietHoursEnabled && (
          <div className="p-4 bg-base-200/50 rounded-2xl border border-base-300 space-y-4 my-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-base-content/80 flex items-center gap-1.5">
                  <Clock className="size-3.5 text-primary" />
                  <span>Start time</span>
                </label>
                <input
                  type="time"
                  value={preferences.quietHoursStart || "22:00"}
                  onChange={(e) =>
                    updatePreference("quietHoursStart", e.target.value)
                  }
                  className="input input-sm h-9 w-full rounded-xl bg-base-100 border-base-300 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-base-content/80 flex items-center gap-1.5">
                  <Clock className="size-3.5 text-primary" />
                  <span>End time (supports overnight)</span>
                </label>
                <input
                  type="time"
                  value={preferences.quietHoursEnd || "08:00"}
                  onChange={(e) =>
                    updatePreference("quietHoursEnd", e.target.value)
                  }
                  className="input input-sm h-9 w-full rounded-xl bg-base-100 border-base-300 text-xs font-mono"
                />
              </div>
            </div>

            {/* Days of Week */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-base-content/80">
                Active schedule days
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {DAYS_OF_WEEK.map((d) => {
                  const active = (
                    preferences.quietHoursDays || [0, 1, 2, 3, 4, 5, 6]
                  ).includes(d.value);

                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => handleToggleQuietHoursDay(d.value)}
                      className={`btn btn-xs rounded-xl h-8 px-3 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-primary text-primary-content shadow-2xs font-bold"
                          : "bg-base-200 text-base-content/60 hover:bg-base-300"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-base-content/50 pt-1 border-t border-base-300/60">
              <span>
                Detected timezone:{" "}
                <strong className="text-base-content font-mono">
                  {preferences.quietHoursTimezone || "UTC"}
                </strong>
              </span>
              <span className="text-primary font-medium">
                Security alerts always delivered
              </span>
            </div>
          </div>
        )}
      </SettingsCard>

      {/* =========================================================================
          7. MUTED CONVERSATIONS & GROUPS
         ========================================================================= */}
      <SettingsCard
        title="Muted Conversations & Groups"
        subtitle="View and manage individual direct conversations and groups that you have silenced."
      >
        <div className="py-2 space-y-3">
          {((preferences.mutedConversations || []).length > 0 ||
            (preferences.mutedGroups || []).length > 0) && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-base-content/40" />
              <input
                type="text"
                placeholder="Search muted chats by name or ID…"
                value={mutedSearch}
                onChange={(e) => setMutedSearch(e.target.value)}
                className="input input-sm h-8 w-full rounded-xl bg-base-200/60 border-base-300 pl-8 pr-3 text-xs"
              />
            </div>
          )}

          {(!preferences.mutedConversations ||
            preferences.mutedConversations.length === 0) &&
          (!preferences.mutedGroups || preferences.mutedGroups.length === 0) ? (
            <div className="p-6 text-center rounded-2xl bg-base-200/30 border border-base-300/60 space-y-2">
              <Bell className="size-8 text-base-content/30 mx-auto" />
              <p className="text-xs font-semibold text-base-content">
                No muted conversations
              </p>
              <p className="text-[11px] text-base-content/50 max-w-xs mx-auto">
                Conversations you mute from chat options will appear here so you
                can manage and unmute them at any time.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {filteredMutedConversations.map((id) => (
                <div
                  key={id}
                  className="flex items-center justify-between p-3 rounded-xl bg-base-200/50 border border-base-300 text-xs hover:bg-base-200 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="size-4 text-primary" />
                    <div>
                      <span className="font-semibold text-base-content block">
                        Direct Chat
                      </span>
                      <span className="text-[10px] text-base-content/50 font-mono">
                        {id}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => unmuteChat(id, "user")}
                    className="btn btn-xs btn-outline rounded-lg text-primary hover:bg-primary hover:text-primary-content text-[11px] h-7 px-2.5"
                  >
                    Unmute
                  </button>
                </div>
              ))}

              {filteredMutedGroups.map((id) => (
                <div
                  key={id}
                  className="flex items-center justify-between p-3 rounded-xl bg-base-200/50 border border-base-300 text-xs hover:bg-base-200 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <UsersRound className="size-4 text-secondary" />
                    <div>
                      <span className="font-semibold text-base-content block">
                        Group Chat
                      </span>
                      <span className="text-[10px] text-base-content/50 font-mono">
                        {id}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => unmuteChat(id, "group")}
                    className="btn btn-xs btn-outline rounded-lg text-secondary hover:bg-secondary hover:text-secondary-content text-[11px] h-7 px-2.5"
                  >
                    Unmute
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
