// mobile/components/ui/icon-symbol.tsx
// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { SymbolWeight, SymbolViewProps } from "expo-symbols";
import type { ComponentProps } from "react";
import type { OpaqueColorValue, StyleProp, TextStyle } from "react-native";

type MaterialIconName = ComponentProps<typeof MaterialIcons>["name"];

const MAPPING = {
  "house.fill": "home",
  "paperplane.fill": "send",
  "chevron.left.forwardslash.chevron.right": "code",
  "chevron.right": "chevron-right",
  "bag.fill": "shopping-bag",
  trash: "delete",
  "archivebox.fill": "archive",
  "fork.knife": "restaurant",
  "person.3.fill": "group",
  'plus': 'add',
} as const satisfies Partial<
  Record<SymbolViewProps["name"], MaterialIconName>
>;

type IconSymbolName = keyof typeof MAPPING;

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight; // kept for API compatibility (unused on Android/web)
}) {
  return <MaterialIcons color={color} size={size} name={MAPPING[name]} style={style} />;
}
