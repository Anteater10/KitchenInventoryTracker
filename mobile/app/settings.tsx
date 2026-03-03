import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  TouchableWithoutFeedback,
  View,
  useColorScheme as useRNColorScheme,
} from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import { Switch, Platform, Modal } from "react-native";
import { ThemedView } from "@/components/themed-view";
import { ThemedText } from "@/components/themed-text";
import { useSettings } from "@/context/settings-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import UniversalHeader from "@/components/UniversalHeader";

const APPEARANCE_SWITCH_TRACK = {
  false: "rgba(120,120,120,0.35)",
  true: "#34C759",
} as const;

function parseTimeStringToDate(time: string): Date {
  const [hStr, mStr] = time.split(":");
  const hours = Number.parseInt(hStr ?? "9", 10);
  const minutes = Number.parseInt(mStr ?? "0", 10);
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(Number.isFinite(hours) ? hours : 9, Number.isFinite(minutes) ? minutes : 0);
  return d;
}

function formatTimeDisplay(time: string): string {
  const d = parseTimeStringToDate(time);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
}

export default function SettingsScreen() {
  const {
    warningBuffer,
    setWarningBuffer,
    notificationsEnabled,
    setNotificationsEnabled,
    notificationTime,
    setNotificationTime,
    themePreference,
    setThemePreference,
  } = useSettings();

  const colorScheme = useColorScheme() ?? "light";
  const systemScheme = useRNColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  const appearanceOverride = themePreference !== "system";
  const [switchValue, setSwitchValue] = useState(appearanceOverride);
  React.useEffect(() => {
    setSwitchValue(appearanceOverride);
  }, [appearanceOverride]);

  const [bufferInput, setBufferInput] = useState<string>(
    String(warningBuffer ?? 3),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showTimePickerIOS, setShowTimePickerIOS] = useState(false);
  const [draftTimeIOS, setDraftTimeIOS] = useState<Date>(
    parseTimeStringToDate(notificationTime),
  );

  const warningBufferInputRef = useRef<TextInput | null>(null);

  const dismissKeyboardAndBlur = useCallback(() => {
    warningBufferInputRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        dismissKeyboardAndBlur();
      };
    }, [dismissKeyboardAndBlur]),
  );

  const parsedBuffer = useMemo(() => {
    const trimmed = bufferInput.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(value)) return null;
    if (value < 0 || value > 30) return null;
    return value;
  }, [bufferInput]);

  const handleSave = useCallback(async () => {
    dismissKeyboardAndBlur();

    const trimmed = bufferInput.trim();
    if (!trimmed) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(value) || value < 0 || value > 30) {
      setError("Enter a whole number from 0 to 30.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await setWarningBuffer(value);
    } catch {
      // Surface a generic inline error for failures.
      setError("Enter a whole number from 0 to 30.");
    } finally {
      dismissKeyboardAndBlur();
      setIsSaving(false);
    }
  }, [bufferInput, dismissKeyboardAndBlur, setWarningBuffer]);

  const handleChangeText = (text: string) => {
    setBufferInput(text);
    if (error) {
      setError(null);
    }
  };

  const handleOpenTimePicker = () => {
    const baseDate = parseTimeStringToDate(notificationTime);

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "time",
        value: baseDate,
        onChange: (_event, selected) => {
          if (!selected) return;
          const hours = selected.getHours();
          const minutes = selected.getMinutes();
          const hh = String(hours).padStart(2, "0");
          const mm = String(minutes).padStart(2, "0");
          void setNotificationTime(`${hh}:${mm}`);
        },
      });
      return;
    }

    setDraftTimeIOS(baseDate);
    setShowTimePickerIOS(true);
  };

  const handleConfirmTimeIOS = () => {
    const hours = draftTimeIOS.getHours();
    const minutes = draftTimeIOS.getMinutes();
    const hh = String(hours).padStart(2, "0");
    const mm = String(minutes).padStart(2, "0");
    void setNotificationTime(`${hh}:${mm}`);
    setShowTimePickerIOS(false);
  };

  return (
    <TouchableWithoutFeedback
      onPress={dismissKeyboardAndBlur}
      testID="settings-screen-touch-dismiss"
    >
      <ThemedView style={styles.container}>
        <UniversalHeader 
          title="Settings" 
          subtitle="Preferences" 
          showBackButton={true} 
        />
        <View style={styles.content}>
          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>
              Warning buffer (days)
            </ThemedText>
            <ThemedText style={styles.sectionSubtitle}>
              Choose how many days before an item&apos;s date it should be
              treated as a warning in your inventory list.
            </ThemedText>

            <TextInput
              ref={warningBufferInputRef}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor:
                    colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                },
              ]}
              value={bufferInput}
              onChangeText={handleChangeText}
              keyboardType="number-pad"
              returnKeyType="done"
              testID="warning-buffer-input"
            />
            {error && (
              <Text style={styles.errorText}>
                Enter a whole number from 0 to 30.
              </Text>
            )}

            <View style={styles.saveRow}>
              <Pressable
                style={[
                  styles.saveButton,
                  {
                    backgroundColor:
                      colorScheme === "dark" ? Colors.light.tint : theme.tint,
                  },
                  (!parsedBuffer || isSaving) && styles.saveButtonDisabled,
                ]}
                disabled={!parsedBuffer || isSaving}
                onPress={isSaving ? undefined : handleSave}
                testID="save-warning-buffer-button"
              >
                 <Text style={styles.saveButtonText}>
                  {isSaving ? "Saving..." : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>
              Expiration Notifications
            </ThemedText>
            <ThemedText style={styles.sectionSubtitle}>
              Control device-local reminders about upcoming expiration dates.
            </ThemedText>

            <View style={styles.toggleRow}>
              <ThemedText style={styles.toggleLabel}>
                Enable notifications
              </ThemedText>
              <Switch
                value={notificationsEnabled}
                onValueChange={(value) => {
                  void setNotificationsEnabled(value);
                }}
              />
            </View>
            <ThemedText style={styles.helperText}>
              When enabled, KIT will schedule local reminders before items
              reach their expiration dates. You can adjust system notification
              settings from your device settings.
            </ThemedText>

            <Pressable
              style={[
                styles.timeRow,
                {
                  borderColor:
                    colorScheme === "dark" ? "rgba(148,163,184,0.6)" : "#E5E7EB",
                  backgroundColor:
                    colorScheme === "dark" ? "rgba(15,23,42,0.9)" : "#F9FAFB",
                },
              ]}
              onPress={handleOpenTimePicker}
            >
              <View>
                <ThemedText style={styles.timeLabel}>
                  Notify me at
                </ThemedText>
              </View>
              <Text
                style={[
                  styles.timeValue,
                  { color: theme.text },
                ]}
              >
                {formatTimeDisplay(notificationTime)}
              </Text>
            </Pressable>
          </View>

          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Appearance</ThemedText>
            <View style={styles.toggleRow}>
              <ThemedText style={styles.toggleLabel}>Light/Dark mode</ThemedText>
              <Switch
                value={switchValue}
                onValueChange={(isOn) => {
                  setSwitchValue(isOn);
                  const delay = Platform.OS === "ios" ? 120 : 80;
                  setTimeout(() => {
                    if (isOn) {
                      const opposite =
                        systemScheme === "dark" ? "light" : "dark";
                      setThemePreference(opposite);
                    } else {
                      setThemePreference("system");
                    }
                  }, delay);
                }}
                trackColor={APPEARANCE_SWITCH_TRACK}
                thumbColor="#fff"
              />
            </View>
          </View>
        </View>

        {Platform.OS === "ios" && (
          <Modal
            visible={showTimePickerIOS}
            transparent
            animationType="slide"
            onRequestClose={() => setShowTimePickerIOS(false)}
          >
            <TouchableWithoutFeedback
              onPress={() => setShowTimePickerIOS(false)}
            >
              <View style={styles.modalBackdrop}>
                <TouchableWithoutFeedback>
                  <View
                    style={[
                      styles.modalSheet,
                      { backgroundColor: theme.background },
                    ]}
                  >
                    <DateTimePicker
                      mode="time"
                      value={draftTimeIOS}
                      display="spinner"
                      textColor={theme.text}
                      onChange={(_e, selected) => {
                        if (selected) {
                          setDraftTimeIOS(selected);
                        }
                      }}
                    />
                    <Pressable
                      style={styles.modalDone}
                      onPress={handleConfirmTimeIOS}
                    >
                      <Text
                        style={[styles.modalDoneText, { color: theme.text }]}
                      >
                        Done
                      </Text>
                    </Pressable>
                  </View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        )}
      </ThemedView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 24,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    opacity: 0.7,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
  },
  errorText: {
    marginTop: 6,
    fontSize: 13,
    color: "#b91c1c",
  },
  saveRow: {
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  saveButton: {
    borderRadius: 12,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    width: "100%",
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "white",
    fontWeight: "700",
    fontSize: 16,
  },
  toggleRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  helperText: {
    marginTop: 8,
    fontSize: 13,
    color: "#6B7280",
  },
  timeRow: {
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  timeValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalDone: {
    alignSelf: "flex-end",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalDoneText: {
    fontWeight: "700",
    color: "#111827",
    fontSize: 16,
  },
  themeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  themeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.6)",
  },
  themeChipActive: {
    backgroundColor: "rgba(59,130,246,0.15)",
    borderColor: "#3B82F6",
  },
  themeChipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  themeChipTextActive: {
    fontWeight: "600",
  },
});

