import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { radius, spacing, topInset } from "../theme";
import { createThemedStyles, useTheme } from "./ThemeContext";
import { Icon, IconName } from "../components/Icon";
import { registerToastHandler, ToastPayload, ToastTone } from "../utils/format";

interface ToastContextData {
  showToast: (payload: ToastPayload) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextData>({
  showToast: () => {},
  hideToast: () => {},
});

const TONE_ICON: Record<ToastTone, IconName> = {
  success: "check",
  error: "close",
  warning: "spark",
  info: "wallet",
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-16)).current;

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(translateY, {
        toValue: -14,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start(() => setToast(null));
  }, [opacity, translateY]);

  const showToast = useCallback(
    (payload: ToastPayload) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast(payload);
      opacity.setValue(0);
      translateY.setValue(-16);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 200,
          useNativeDriver: Platform.OS !== "web",
        }),
      ]).start();

      const duration = payload.duration ?? 3800;
      timerRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    },
    [hideToast, opacity, translateY],
  );

  useEffect(() => {
    registerToastHandler(showToast);
    return () => {
      registerToastHandler(null);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [showToast]);

  const tone: ToastTone = toast?.tone ?? "info";
  const accentColor =
    tone === "success"
      ? colors.income
      : tone === "error"
      ? colors.expense
      : tone === "warning"
      ? colors.warning
      : colors.primaryLight;

  const accentBg =
    tone === "success"
      ? colors.incomeBg
      : tone === "error"
      ? colors.expenseBg
      : tone === "warning"
      ? colors.warningBg
      : colors.primarySoft;

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {toast && (
        <View style={styles.portal} pointerEvents="box-none">
          <Animated.View
            style={[
              styles.toastCard,
              {
                opacity,
                transform: [{ translateY }],
                borderColor: colors.borderStrong,
                ...Platform.select({
                  web: {
                    boxShadow: isDark
                      ? "0 10px 28px rgba(0, 0, 0, 0.42)"
                      : "0 8px 24px rgba(23, 25, 28, 0.12)",
                  } as any,
                  default: {
                    shadowColor: isDark ? "#000000" : "#17191C",
                    shadowOffset: { width: 0, height: 6 },
                    shadowOpacity: isDark ? 0.34 : 0.12,
                    shadowRadius: 12,
                    elevation: 10,
                  },
                }),
              },
            ]}
          >
            <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
            <View style={[styles.iconWrap, { backgroundColor: accentBg }]}>
              <Icon name={TONE_ICON[tone]} size={13} color={accentColor} />
            </View>
            <View style={styles.textWrap}>
              {!!toast.title && (
                <Text style={styles.title} numberOfLines={1}>
                  {toast.title}
                </Text>
              )}
              {!!toast.message && (
                <Text style={styles.message} numberOfLines={3}>
                  {toast.message}
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={hideToast}
              hitSlop={10}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fechar aviso"
            >
              <Icon name="close" size={12} color={colors.textFaint} />
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

const useStyles = createThemedStyles(({ colors }) => ({
  portal: {
    position: "absolute",
    top: topInset + 4,
    left: spacing.lg,
    right: spacing.lg,
    alignItems: "center",
    zIndex: 999,
  },
  toastCard: {
    width: "100%",
    maxWidth: 460,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: 11,
    paddingRight: spacing.md,
    paddingLeft: 14,
    overflow: "hidden",
    gap: spacing.sm,
  },
  accentBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  message: {
    color: colors.textMuted,
    fontSize: 12.5,
    marginTop: 1,
    lineHeight: 17,
  },
  closeBtn: {
    padding: 4,
  },
}));
