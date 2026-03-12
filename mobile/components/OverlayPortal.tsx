import React, { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { View, StyleSheet } from "react-native";

type OverlayPortalContextType = {
  setOverlayContent: (content: ReactNode | null) => void;
};

const OverlayPortalContext = createContext<OverlayPortalContextType>({
  setOverlayContent: () => {},
});

export function useOverlayPortal() {
  return useContext(OverlayPortalContext);
}

type ProviderProps = { children: ReactNode };

export function OverlayPortalProvider({ children }: ProviderProps) {
  const [overlayContent, setOverlayContentState] = useState<ReactNode | null>(null);

  const setOverlayContent = useCallback((content: ReactNode | null) => {
    setOverlayContentState(content);
  }, []);

  return (
    <OverlayPortalContext.Provider value={{ setOverlayContent }}>
      {children}
      {overlayContent && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {overlayContent}
        </View>
      )}
    </OverlayPortalContext.Provider>
  );
}
