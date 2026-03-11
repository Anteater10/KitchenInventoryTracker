// mobile/hooks/use-color-scheme.ts
import { useColorScheme as useRNColorScheme } from "react-native";

export function useColorScheme(): "light" | "dark" {
  const systemScheme = useRNColorScheme() ?? "light";
  // Always follow device appearance settings.
  return systemScheme === "dark" ? "dark" : "light";
}
