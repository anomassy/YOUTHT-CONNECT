import {
  Accessibility,
  Check,
  LayoutDashboard,
  Moon,
  RotateCcw,
  Sun,
  Monitor,
  Type,
  PanelLeftClose,
  PanelLeft,
  Music2,
  Columns2,
  ShieldCheck,
  LockKeyhole,
  UserRound,
  Volume2,
  Gauge,
  ListMusic,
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
import {
  useSettings,
  type AccentColor,
  type CornerStyle,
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

function ChoiceGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: typeof Sun }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <h3 className="text-sm font-medium mb-3">{label}</h3>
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
  const { user, logout } = useAuth();
  const { clearMusicPreferences } = useAppContext();
  const { toast } = useToast();
  const {
    theme,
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

  const signOut = () => {
    if (window.confirm("Sign out of Youth Connect on this device?")) logout();
  };

  const clearListeningPreferences = () => {
    if (!window.confirm("Clear your liked, saved, and queued songs on this device?")) return;
    clearMusicPreferences();
    toast({ description: "Your listening preferences have been cleared." });
  };

  return (
    <div className="settings-page mx-auto max-w-5xl space-y-4 px-3 py-4 sm:px-4 md:px-6 md:py-6">
      <header>
        <p className="text-sm font-medium text-primary">Personalize</p>
        <h1 className="mt-1 text-3xl font-serif">Settings</h1>
        <p className="mt-2 text-muted-foreground">
          Make Youth Connect feel comfortable and work the way you prefer. These
          choices are saved on this device.
        </p>
      </header>

      <Tabs defaultValue="appearance" className="space-y-3">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-5">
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
                Choose your color theme, accent, and reading size.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-2 sm:p-5 sm:pt-2">
              <ChoiceGroup
                label="Color theme"
                value={theme}
                options={themeOptions}
                onChange={(value) => updateSettings({ theme: value })}
              />
              <div>
                <h3 className="text-sm font-medium mb-3">Accent color</h3>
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
              </div>
              <ChoiceGroup
                label="Interface style"
                value={cornerStyle}
                options={[
                  { value: "rounded" as CornerStyle, label: "Soft corners" },
                  { value: "balanced" as CornerStyle, label: "Classic" },
                  { value: "crisp" as CornerStyle, label: "Crisp corners" },
                ]}
                onChange={(value) => updateSettings({ cornerStyle: value })}
              />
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
                onChange={(value) => updateSettings({ fontScale: value })}
              />
              <div className="flex justify-end border-t pt-4">
                <Button type="button" variant="outline" onClick={resetSettings}>
                  <RotateCcw aria-hidden="true" />
                  Reset all preferences
                </Button>
              </div>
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
                Adjust desktop navigation and the music player arrangement.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-2 sm:p-5 sm:pt-2">
              <ChoiceGroup
                label="Desktop navigation"
                value={navigationLayout}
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
                ]}
                onChange={(value) =>
                  updateSettings({ navigationLayout: value })
                }
              />
              <ChoiceGroup
                label="Music player layout"
                value={musicLayout}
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
              <SettingToggle
                label="High contrast"
                description="Strengthen borders and focus outlines throughout the app."
                enabled={highContrast}
                onChange={(enabled) =>
                  updateSettings({ highContrast: enabled })
                }
              />
              <SettingToggle
                label="Reduce motion"
                description="Reduce non-essential animations and transitions."
                enabled={reduceMotion}
                onChange={(enabled) =>
                  updateSettings({ reduceMotion: enabled })
                }
              />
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
            <CardContent className="space-y-4 p-4 pt-2 sm:p-5 sm:pt-2">
              <SettingToggle
                label="Play the next song automatically"
                description="Continue through your queue when a song ends."
                enabled={autoplayNext}
                onChange={(enabled) =>
                  updateSettings({ autoplayNext: enabled })
                }
              />
              <div className="rounded-lg border p-3">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Volume2 className="size-4 text-primary" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium">Default volume</p>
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
              </div>
              <div className="rounded-lg border p-3">
                <div className="mb-3 flex items-center gap-2">
                  <Gauge className="size-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium">Playback speed</p>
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
                  onChange={(value) => updateSettings({ playbackSpeed: value })}
                />
              </div>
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
            <CardContent className="space-y-3 p-4 pt-2 sm:p-5 sm:pt-2">
              <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <LockKeyhole className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">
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
              <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ListMusic className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">Listening preferences</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Clear liked songs, saved songs, your queue, and shuffle/repeat preferences from this device.
                    </p>
                  </div>
                </div>
                <Button type="button" variant="outline" onClick={clearListeningPreferences}>
                  Clear music data
                </Button>
              </div>
              <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <UserRound className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">Profile</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      View and manage your account profile.
                    </p>
                  </div>
                </div>
                <Button asChild type="button" variant="outline">
                  <Link href="/profile">
                    <UserRound aria-hidden="true" /> Manage profile
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
