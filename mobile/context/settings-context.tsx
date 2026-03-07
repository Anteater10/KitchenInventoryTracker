import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useColorScheme as useRNColorScheme } from "react-native";
import {
  DEFAULT_NOTIFICATION_TIME,
  DEFAULT_WARNING_BUFFER,
  getNotificationTime,
  getNotificationsEnabled,
  getWarningBuffer,
  setNotificationTime,
  setNotificationsEnabled,
  setWarningBuffer,
} from "@/utils/settingsStorage";

type ThemePreference = "system" | "light" | "dark";

type SettingsContextValue = {
  warningBuffer: number;
  setWarningBuffer: (value: number) => Promise<void>;
  notificationsEnabled: boolean;
  setNotificationsEnabled: (value: boolean) => Promise<void>;
  notificationTime: string;
  setNotificationTime: (value: string) => Promise<void>;
  themePreference: ThemePreference;
  setThemePreference: (value: ThemePreference) => void;
  refreshSettings: () => Promise<void>;
};

const SettingsContext = createContext<SettingsContextValue | undefined>(
  undefined,
);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [warningBuffer, setWarningBufferState] = useState<number>(
    DEFAULT_WARNING_BUFFER,
  );
  const [notificationsEnabled, setNotificationsEnabledState] =
    useState<boolean>(true);
  const [notificationTime, setNotificationTimeState] = useState<string>(
    DEFAULT_NOTIFICATION_TIME,
  );
  const [themePreference, setThemePreferenceState] =
    useState<ThemePreference>("system");

  const refreshSettings = useCallback(async () => {
    try {
      const [buffer, enabled, time] = await Promise.all([
        getWarningBuffer(),
        getNotificationsEnabled(),
        getNotificationTime(),
      ]);
      setWarningBufferState(buffer);
      setNotificationsEnabledState(enabled);
      setNotificationTimeState(time);
    } catch {
      // On any error, fall back to defaults; errors are non-fatal for UI.
      setWarningBufferState(DEFAULT_WARNING_BUFFER);
      setNotificationsEnabledState(true);
      setNotificationTimeState(DEFAULT_NOTIFICATION_TIME);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  const handleSetWarningBuffer = useCallback(
    async (value: number) => {
      setWarningBufferState(value);
      await setWarningBuffer(value);
    },
    [],
  );

  const handleSetNotificationsEnabled = useCallback(
    async (value: boolean) => {
      setNotificationsEnabledState(value);
      await setNotificationsEnabled(value);
    },
    [],
  );

  const handleSetNotificationTime = useCallback(
    async (value: string) => {
      setNotificationTimeState(value);
      await setNotificationTime(value);
    },
    [],
  );

  const handleSetThemePreference = useCallback(
    (value: ThemePreference) => {
      setThemePreferenceState(value);
    },
    [],
  );

  const value = useMemo<SettingsContextValue>(
    () => ({
      warningBuffer,
      setWarningBuffer: handleSetWarningBuffer,
      notificationsEnabled,
      setNotificationsEnabled: handleSetNotificationsEnabled,
      notificationTime,
      setNotificationTime: handleSetNotificationTime,
      themePreference,
      setThemePreference: handleSetThemePreference,
      refreshSettings,
    }),
    [
      warningBuffer,
      notificationsEnabled,
      notificationTime,
      themePreference,
      handleSetWarningBuffer,
      handleSetNotificationsEnabled,
      handleSetNotificationTime,
      handleSetThemePreference,
      refreshSettings,
    ],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return ctx;
}

