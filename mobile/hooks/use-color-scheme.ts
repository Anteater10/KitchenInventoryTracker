// mobile/hooks/use-color-scheme.ts
import { useColorScheme as useRNColorScheme } from "react-native";
import { useSettings } from "@/context/settings-context";

export function useColorScheme(): "light" | "dark" {
  const systemScheme = useRNColorScheme() ?? "light";
  const { themePreference } = useSettings();

  if (themePreference === "light" || themePreference === "dark") {
    return themePreference;
  }

  // Fallback for any legacy or unexpected values: follow system.
  return systemScheme === "dark" ? "dark" : "light";
}
