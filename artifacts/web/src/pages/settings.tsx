import { useEffect, useState } from "react";
import {
  Accessibility,
  Bell,
  Check,
  LayoutDashboard,
  Moon,
  RotateCcw,
  Sun,
  Monitor,
  Type,
  PanelLeftClose,
  PanelLeft,
  PanelTop,
  Music2,
  Columns2,
  ShieldCheck,
  LockKeyhole,
  UserRound,
  Volume2,
  Gauge,
  ListMusic,
  ChevronDown,
} from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { useUpdateMe } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  useSettings,
  type AccentColor,
  type ColorPalette,
  type CornerStyle,
  type DensityPreference,
  type FontScale,
  type NavigationLayout,
  type MusicLayout,
  type ThemePreference,
  type PlaybackSpeed,
} from "@/context/SettingsContext";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { useAppContext } from "@/context/AppContext";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  readNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/notifications";

function ChoiceGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
  showHeading = true,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: typeof Sun }[];
  onChange: (value: T) => void;
  showHeading?: boolean;
}) {
  return (
    <div>
      {showHeading && <h3 className="mb-3 text-sm font-medium">{label}</h3>}
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => {
          const Icon = option.icon;
          const selected = value === option.value;
          return (
            <Button
              key={option.value}
              type="button"
              variant={selected ? "default" : "outline"}
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className="min-w-24"
            >
              {Icon && <Icon aria-hidden="true" />}
              {option.label}
              {selected && <Check className="ml-auto" aria-hidden="true" />}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function SettingDisclosure({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-3 font-medium outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t px-3 py-3">{children}</div>
    </details>
  );
}

const themeOptions: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const accentOptions: { value: AccentColor; label: string; swatch: string }[] = [
  { value: "navy", label: "Navy", swatch: "#28345d" },
  { value: "teal", label: "Teal", swatch: "#168477" },
  { value: "violet", label: "Violet", swatch: "#6842b8" },
  { value: "rose", label: "Rose", swatch: "#a51f50" },
  { value: "emerald", label: "Emerald", swatch: "#147348" },
  { value: "orange", label: "Orange", swatch: "#a94310" },
  { value: "cyan", label: "Cyan", swatch: "#087287" },
  { value: "plum", label: "Plum", swatch: "#85308f" },
  { value: "gold", label: "Gold", swatch: "#9a6813" },
  { value: "blue", label: "Blue", swatch: "#175db5" },
  { value: "indigo", label: "Indigo", swatch: "#2a328f" },
  { value: "lavender", label: "Lavender", swatch: "#7140a6" },
  { value: "mint", label: "Mint", swatch: "#1c875f" },
  { value: "coral", label: "Coral", swatch: "#bd3928" },
  { value: "slate", label: "Slate", swatch: "#435569" },
  { value: "lime", label: "Lime", swatch: "#55851a" },
  { value: "burgundy", label: "Burgundy", swatch: "#8d214b" },
  { value: "sky", label: "Sky", swatch: "#0b82b5" },
  { value: "pink", label: "Pink", swatch: "#ad1f68" },
  { value: "red", label: "Red", swatch: "#b31d1d" },
  { value: "amber", label: "Amber", swatch: "#a96708" },
  { value: "green", label: "Green", swatch: "#1b7a3a" },
];

const paletteOptions: {
  value: ColorPalette;
  label: string;
  swatches: string[];
  accentColor: AccentColor;
}[] = [
  { value: "classic", label: "Classic", swatches: ["#28345d", "#d9deeb", "#ffffff"], accentColor: "navy" },
  { value: "ocean", label: "Ocean", swatches: ["#087e9d", "#d6edf2", "#f7fcfd"], accentColor: "cyan" },
  { value: "forest", label: "Forest", swatches: ["#26734d", "#dceee2", "#f8fcf8"], accentColor: "emerald" },
  { value: "sunset", label: "Sunset", swatches: ["#b84e36", "#f6e2d7", "#fffaf7"], accentColor: "orange" },
  { value: "lavender", label: "Lavender", swatches: ["#7952a5", "#e9e0f3", "#fcfaff"], accentColor: "lavender" },
  { value: "rose", label: "Rose", swatches: ["#a63e66", "#f4e0e8", "#fffafd"], accentColor: "rose" },
  {
    value: "midnight-glow",
    label: "Midnight Gold & Teal",
    swatches: ["#d9b45f", "#176d72", "#0a1220"],
    accentColor: "gold",
  },
];

function SettingToggle({
  label,
  description,
  enabled,
  onChange,
}: {
  label: string;
  description: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => onChange(!enabled)}
      className="flex w-full items-center justify-between gap-4 rounded-lg border p-3 text-left hover:bg-muted/50"
    >
      <span>
        <span className="block font-medium">{label}</span>
        <span className="mt-1 block text-sm text-muted-foreground">
          {description}
        </span>
      </span>
      <span
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          enabled ? "bg-primary" : "bg-muted-foreground/40",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-background shadow transition-transform",
            enabled ? "translate-x-5" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}

export default function SettingsPage() {
  const { user, logout, updateUser } = useAuth();
  const { clearMusicPreferences } = useAppContext();
  const { toast } = useToast();
  const {
    theme,
    colorPalette,
    density,
    navigationLayout,
    musicLayout,
    fontScale,
    cornerStyle,
    accentColor,
    highContrast,
    reduceMotion,
    autoplayNext,
    playbackVolume,
    playbackSpeed,
    updateSettings,
    resetSettings,
  } = useSettings();
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [username, setUsername] = useState(user?.username || "");
  const [about, setAbout] = useState(user?.bio || "");
  const [notificationPreferences, setNotificationPreferences] = useState(() => (
    user ? readNotificationPreferences(user.id) : DEFAULT_NOTIFICATION_PREFERENCES
  ));
  const updateProfile = useUpdateMe();
  const darkModeEnabled = theme === "dark" || (theme === "system" && systemPrefersDark);

  useEffect(() => {
    setUsername(user?.username || "");
    setAbout(user?.bio || "");
  }, [user?.bio, user?.username]);

  useEffect(() => {
    setNotificationPreferences(user
      ? readNotificationPreferences(user.id)
      : DEFAULT_NOTIFICATION_PREFERENCES);
  }, [user?.id]);

  useEffect(() => {
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemPreference = () => setSystemPrefersDark(colorScheme.matches);
    updateSystemPreference();
    colorScheme.addEventListener("change", updateSystemPreference);
    return () => colorScheme.removeEventListener("change", updateSystemPreference);
  }, []);

  const signOut = () => {
    if (window.confirm("Sign out of Youth Connect on this device?")) logout();
  };

  const clearListeningPreferences = () => {
    if (!window.confirm("Clear your liked, saved, and queued songs on this device?")) return;
    clearMusicPreferences();
    toast({ description: "Your listening preferences have been cleared." });
  };

  const updateNotificationPreferences = (updates: Partial<NotificationPreferences>) => {
    if (!user) return;
    const next = { ...notificationPreferences, ...updates };
    try {
      saveNotificationPreferences(user.id, next);
      setNotificationPreferences(next);
    } catch (error) {
      console.error("Could not save notification preferences.", error);
      toast({
        title: "Could not save notification settings",
        description: "Check that this device has available storage and try again.",
        variant: "destructive",
      });
    }
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      toast({
        title: "Notifications are not supported",
        description: "Try a current version of Safari, Chrome, or Firefox.",
        variant: "destructive",
      });
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      toast(permission === "granted"
        ? { description: "Browser notifications are enabled on this device." }
        : {
            title: "Notifications are blocked",
            description: "Allow notifications for Youth Connect in your browser settings.",
            variant: "destructive",
          });
    } catch (error) {
      toast({
        title: "Could not request notification permission",
        description: error instanceof Error ? error.message : "Check your browser settings.",
        variant: "destructive",
      });
    }
  };

  const saveAccountSettings = () => {
    updateProfile.mutate(
      { data: { username, bio: about } },
      {
        onSuccess: (result) => {
          updateUser(result.user);
          toast({ description: "Account settings updated." });
        },
        onError: (error) => {
          toast({
            title: "Could not update account settings",
            description: error.message || "Please try again.",
            variant: "destructive",
          });
        },
      },
    );
  };

  return (
    <div className="settings-page mx-auto max-w-5xl space-y-4 px-3 py-4 sm:px-4 md:px-6 md:py-6">
      <header>
        <p className="text-sm font-medium text-primary">Personalize</p>
        <h1 className="mt-1 text-3xl font-serif">Settings</h1>
        <p className="mt-2 text-muted-foreground">
          Make Youth Connect feel comfortable and work the way you prefer. These
          preferences are saved separately for your account on this device.
        </p>
      </header>

      <Card>
        <CardContent className="p-3 sm:p-4">
          <SettingToggle
            label="Dark mode"
            description="Quickly switch between light and dark appearance."
            enabled={darkModeEnabled}
            onChange={(enabled) => updateSettings({ theme: enabled ? "dark" : "light" })}
          />
        </CardContent>
      </Card>

      <Tabs defaultValue="appearance" className="space-y-3">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="appearance" className="gap-2 py-2">
            <Sun className="size-4" /> Appearance
          </TabsTrigger>
          <TabsTrigger value="layout" className="gap-2 py-2">
            <LayoutDashboard className="size-4" /> Layout
          </TabsTrigger>
          <TabsTrigger value="accessibility" className="gap-2 py-2">
            <Accessibility className="size-4" /> Accessibility
          </TabsTrigger>
          <TabsTrigger value="system" className="gap-2 py-2">
            <Music2 className="size-4" /> Playback
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-2 py-2">
            <Bell className="size-4" /> Notifications
          </TabsTrigger>
          <TabsTrigger value="privacy" className="gap-2 py-2">
            <ShieldCheck className="size-4" /> Privacy
          </TabsTrigger>
        </TabsList>

        <TabsContent value="appearance">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <Sun className="size-5 text-primary" /> Appearance
              </CardTitle>
              <CardDescription>
                Choose a palette, accent, density, and reading size.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-2 sm:p-5 sm:pt-2">
              <div
                aria-label="Live appearance preview"
                className={cn(
                  "rounded-xl border bg-background transition-colors",
                  density === "compact" ? "space-y-2 p-3" : "space-y-4 p-5",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Live preview</p>
                    <p className="mt-1 font-semibold">A moment to grow</p>
                  </div>
                  <span className="rounded-full px-3 py-1 text-xs font-semibold text-primary-foreground" style={{ backgroundColor: "hsl(var(--primary))" }}>
                    Today
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Your text size, card spacing, and accent color update here as you choose them.
                </p>
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <p className="font-serif text-primary">“Be thou an example of the believers.”</p>
                  <p className="mt-1 text-xs text-muted-foreground">1 Timothy 4:12</p>
                </div>
              </div>
              <SettingDisclosure title="Display density">
                <ChoiceGroup
                  label="Display density"
                  value={density}
                  options={[
                    { value: "compact" as DensityPreference, label: "Compact" },
                    {
                      value: "comfortable" as DensityPreference,
                      label: "Comfortable",
                    },
                  ]}
                  showHeading={false}
                  onChange={(value) => updateSettings({ density: value })}
                />
              </SettingDisclosure>
              <SettingDisclosure title="Color mode">
                <ChoiceGroup
                  label="Color mode"
                  value={theme}
                  options={themeOptions}
                  showHeading={false}
                  onChange={(value) => updateSettings({ theme: value })}
                />
              </SettingDisclosure>
              <SettingDisclosure title="Color palette">
                <div
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  role="group"
                  aria-label="Color palette"
                >
                  {paletteOptions.map((palette) => (
                    <Button
                      key={palette.value}
                      type="button"
                      variant="outline"
                      aria-pressed={colorPalette === palette.value}
                      onClick={() =>
                        updateSettings({
                          colorPalette: palette.value,
                          accentColor: palette.accentColor,
                        })
                      }
                      className={cn(
                        "h-12 justify-start",
                        colorPalette === palette.value &&
                          "border-primary ring-2 ring-ring",
                      )}
                    >
                      <span className="flex -space-x-1" aria-hidden="true">
                        {palette.swatches.map((swatch) => (
                          <span
                            key={swatch}
                            className="size-4 rounded-full border border-background"
                            style={{ backgroundColor: swatch }}
                          />
                        ))}
                      </span>
                      {palette.label}
                      {colorPalette === palette.value && (
                        <Check className="ml-auto" aria-hidden="true" />
                      )}
                    </Button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Selecting a palette applies its full color combination
                  immediately. You can customize the accent separately below.
                </p>
              </SettingDisclosure>
              <SettingDisclosure title="Accent color">
                <div
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  role="group"
                  aria-label="Accent color"
                >
                  {accentOptions.map((accent) => (
                    <Button
                      key={accent.value}
                      type="button"
                      variant="outline"
                      aria-pressed={accentColor === accent.value}
                      onClick={() =>
                        updateSettings({ accentColor: accent.value })
                      }
                      className={cn(
                        "h-11 justify-start",
                        accentColor === accent.value &&
                          "border-primary ring-2 ring-ring",
                      )}
                    >
                      <span
                        className="size-4 rounded-full"
                        style={{ backgroundColor: accent.swatch }}
                        aria-hidden="true"
                      />
                      {accent.label}
                      {accentColor === accent.value && (
                        <Check aria-hidden="true" />
                      )}
                    </Button>
                  ))}
                </div>
              </SettingDisclosure>
              <SettingDisclosure title="Interface style">
                <ChoiceGroup
                  label="Interface style"
                  value={cornerStyle}
                  options={[
                    { value: "rounded" as CornerStyle, label: "Soft corners" },
                    { value: "balanced" as CornerStyle, label: "Classic" },
                    { value: "crisp" as CornerStyle, label: "Crisp corners" },
                  ]}
                  showHeading={false}
                  onChange={(value) => updateSettings({ cornerStyle: value })}
                />
              </SettingDisclosure>
              <SettingDisclosure title="Text size">
                <ChoiceGroup
                  label="Text size"
                  value={fontScale}
                  options={[
                    { value: "small" as FontScale, label: "Small", icon: Type },
                    {
                      value: "standard" as FontScale,
                      label: "Standard",
                      icon: Type,
                    },
                    { value: "large" as FontScale, label: "Large", icon: Type },
                  ]}
                  showHeading={false}
                  onChange={(value) => updateSettings({ fontScale: value })}
                />
              </SettingDisclosure>
              <SettingDisclosure title="Reset preferences">
                <Button type="button" variant="outline" onClick={resetSettings}>
                  <RotateCcw aria-hidden="true" />
                  Reset all preferences
                </Button>
              </SettingDisclosure>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="layout">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <LayoutDashboard className="size-5 text-primary" /> Layout
              </CardTitle>
              <CardDescription>
                Choose how navigation and the music player are arranged.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-2 sm:p-5 sm:pt-2">
              <SettingDisclosure title="Desktop navigation">
                <ChoiceGroup
                  label="Desktop navigation"
                  value={navigationLayout}
                  showHeading={false}
                  options={[
                    {
                      value: "expanded" as NavigationLayout,
                      label: "Expanded",
                      icon: PanelLeft,
                    },
                    {
                      value: "compact" as NavigationLayout,
                      label: "Compact",
                      icon: PanelLeftClose,
                    },
                    {
                      value: "top" as NavigationLayout,
                      label: "Top bar",
                      icon: PanelTop,
                    },
                  ]}
                  onChange={(value) =>
                    updateSettings({ navigationLayout: value })
                  }
                />
              </SettingDisclosure>
              <SettingDisclosure title="Music player layout">
                <ChoiceGroup
                  label="Music player layout"
                  value={musicLayout}
                  showHeading={false}
                  options={[
                    {
                      value: "split" as MusicLayout,
                      label: "Split view",
                      icon: Columns2,
                    },
                    {
                      value: "player-first" as MusicLayout,
                      label: "Player first",
                      icon: Music2,
                    },
                    {
                      value: "library-first" as MusicLayout,
                      label: "Library first",
                      icon: ListMusic,
                    },
                  ]}
                  onChange={(value) => updateSettings({ musicLayout: value })}
                />
              </SettingDisclosure>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="accessibility">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <Accessibility className="size-5 text-primary" /> Accessibility
              </CardTitle>
              <CardDescription>
                Adjust contrast and motion to suit your needs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-2 sm:p-5 sm:pt-2">
              <SettingDisclosure title="High contrast">
                <SettingToggle
                  label="High contrast"
                  description="Strengthen borders and focus outlines throughout the app."
                  enabled={highContrast}
                  onChange={(enabled) =>
                    updateSettings({ highContrast: enabled })
                  }
                />
              </SettingDisclosure>
              <SettingDisclosure title="Reduce motion">
                <SettingToggle
                  label="Reduce motion"
                  description="Reduce non-essential animations and transitions."
                  enabled={reduceMotion}
                  onChange={(enabled) =>
                    updateSettings({ reduceMotion: enabled })
                  }
                />
              </SettingDisclosure>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <Music2 className="size-5 text-primary" /> Playback
              </CardTitle>
              <CardDescription>
                Control how playback behaves on this device.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-2 sm:p-5 sm:pt-2">
              <SettingDisclosure title="Autoplay next song">
                <SettingToggle
                  label="Play the next song automatically"
                  description="Continue through your queue when a song ends."
                  enabled={autoplayNext}
                  onChange={(enabled) =>
                    updateSettings({ autoplayNext: enabled })
                  }
                />
              </SettingDisclosure>
              <SettingDisclosure title="Default volume">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Volume2 className="size-4 text-primary" aria-hidden="true" />
                    <div>
                      <p className="text-xs text-muted-foreground">Applies to music played on this device.</p>
                    </div>
                  </div>
                  <span className="text-sm tabular-nums text-muted-foreground">{playbackVolume}%</span>
                </div>
                <Slider
                  aria-label="Default music volume"
                  value={[playbackVolume]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(value) => updateSettings({ playbackVolume: value[0] })}
                />
              </SettingDisclosure>
              <SettingDisclosure title="Playback speed">
                <div className="mb-3 flex items-center gap-2">
                  <Gauge className="size-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-muted-foreground">Choose a comfortable listening pace.</p>
                  </div>
                </div>
                <ChoiceGroup
                  label="Playback speed"
                  value={playbackSpeed}
                  options={[
                    { value: 0.75 as PlaybackSpeed, label: "0.75×" },
                    { value: 1 as PlaybackSpeed, label: "Normal" },
                    { value: 1.25 as PlaybackSpeed, label: "1.25×" },
                    { value: 1.5 as PlaybackSpeed, label: "1.5×" },
                    { value: 2 as PlaybackSpeed, label: "2×" },
                  ]}
                  showHeading={false}
                  onChange={(value) => updateSettings({ playbackSpeed: value })}
                />
              </SettingDisclosure>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <Bell className="size-5 text-primary" /> Notifications
              </CardTitle>
              <CardDescription>
                Choose which reminders this device can show.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 p-4 pt-2 sm:p-5 sm:pt-2">
              <div className="rounded-xl border p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 text-sm text-muted-foreground">
                    Permission: {typeof Notification === "undefined"
                      ? "not supported by this browser"
                      : Notification.permission}
                  </p>
                  {typeof Notification !== "undefined" && Notification.permission !== "granted" && (
                    <Button type="button" variant="outline" onClick={() => void enableNotifications()}>
                      Allow notifications
                    </Button>
                  )}
                </div>
              </div>
              <SettingToggle
                label="New messages"
                description="Notify this device about new messages while Youth Connect is open."
                enabled={notificationPreferences.messages}
                onChange={(enabled) => updateNotificationPreferences({ messages: enabled })}
              />
              <SettingToggle
                label="Daily devotion reminder"
                description="Show a gentle reminder at your chosen time while this app is open."
                enabled={notificationPreferences.devotionReminder}
                onChange={(enabled) => updateNotificationPreferences({ devotionReminder: enabled })}
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label htmlFor="devotion-reminder-time" className="text-sm font-medium">
                  Reminder time
                </label>
                <Input
                  id="devotion-reminder-time"
                  type="time"
                  value={notificationPreferences.devotionTime}
                  disabled={!notificationPreferences.devotionReminder}
                  onChange={(event) => updateNotificationPreferences({ devotionTime: event.target.value })}
                  className="w-full sm:w-40"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Notification choices are saved on this device. Your browser must allow notifications, and the app needs to be open to check for new messages and scheduled reminders.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="privacy">
          <Card>
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" /> Privacy &
                security
              </CardTitle>
              <CardDescription>
                Manage your account session and profile.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-2 sm:p-5 sm:pt-2">
              <SettingDisclosure title="Account session">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <LockKeyhole className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="break-all font-medium">
                        Signed in as{" "}
                        {user?.email || user?.username || "Youth Connect user"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Sign out to end this account session on this device.
                      </p>
                    </div>
                  </div>
                  <Button type="button" variant="outline" onClick={signOut}>
                    Sign out
                  </Button>
                </div>
              </SettingDisclosure>
              <SettingDisclosure title="Listening preferences">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <ListMusic className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      Clear liked songs, saved songs, your queue, and shuffle/repeat preferences from this device.
                    </p>
                  </div>
                  <Button type="button" variant="outline" onClick={clearListeningPreferences}>
                    Clear music data
                  </Button>
                </div>
              </SettingDisclosure>
              <SettingDisclosure title="Account settings">
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label htmlFor="account-username" className="text-sm font-medium">Username</label>
                    <Input
                      id="account-username"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      autoComplete="username"
                      minLength={3}
                      maxLength={30}
                      pattern="[a-zA-Z0-9_]{3,30}"
                      aria-describedby="account-username-help"
                    />
                    <p id="account-username-help" className="text-xs text-muted-foreground">
                      Use 3-30 letters, numbers, or underscores.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="account-about" className="text-sm font-medium">About</label>
                    <Textarea
                      id="account-about"
                      value={about}
                      onChange={(event) => setAbout(event.target.value)}
                      maxLength={500}
                      rows={4}
                      placeholder="Tell people a little about yourself"
                    />
                    <p className="text-right text-xs text-muted-foreground">{about.length}/500</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      onClick={saveAccountSettings}
                      disabled={updateProfile.isPending || username.trim().length < 3 || about.length > 500}
                    >
                      {updateProfile.isPending ? "Saving..." : "Save account settings"}
                    </Button>
                    <Button asChild type="button" variant="outline">
                      <Link href="/profile">
                        <UserRound aria-hidden="true" /> More profile settings
                      </Link>
                    </Button>
                  </div>
                </div>
              </SettingDisclosure>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
