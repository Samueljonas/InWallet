import React from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { radius, spacing } from "../theme";
import { createThemedStyles, useTheme } from "../contexts/ThemeContext";
import { Icon, IconName } from "./Icon";

export type Tab = "home" | "transactions" | "manage";

const ITEMS: { key: Tab; icon: IconName; label: string }[] = [
  { key: "home", icon: "home", label: "Início" },
  { key: "transactions", icon: "transactions", label: "Extrato" },
  { key: "manage", icon: "settings", label: "Ajustes" },
];

export const TabBar: React.FC<{
  current: Tab;
  onChange: (t: Tab) => void;
  onAdd: () => void;
}> = ({ current, onChange, onAdd }) => {
  const { colors } = useTheme();
  const styles = useStyles();
  const renderItem = (item: (typeof ITEMS)[number]) => {
    const active = current === item.key;
    return (
      <TouchableOpacity
        key={item.key}
        style={[styles.item, active && styles.itemActive]}
        onPress={() => onChange(item.key)}
        activeOpacity={0.75}
        accessibilityRole="tab"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: active }}
      >
        <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
          <Icon
            name={item.icon}
            size={17}
            color={active ? colors.onPrimary : colors.textMuted}
          />
        </View>
        <Text style={[styles.label, active && styles.labelActive]}>
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.outerContainer} pointerEvents="box-none">
      {/* Botão Flutuante "+" no Canto Inferior Direito Acima da Navbar */}
      <View style={styles.floatingFabRow} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.fab}
          onPress={onAdd}
          activeOpacity={0.85}
          accessibilityLabel="Adicionar nova transação"
          accessibilityRole="button"
        >
          <Icon name="plus" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Pílula Principal da Navbar com 3 Abas Simétricas */}
      <View style={styles.pillBar}>
        {renderItem(ITEMS[0])}
        {renderItem(ITEMS[1])}
        {renderItem(ITEMS[2])}
      </View>
    </View>
  );
};

const useStyles = createThemedStyles(({ colors, isDark }) => ({
  outerContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    paddingBottom: Platform.select({
      ios: 26,
      android: 20,
      default: 16,
    }),
    backgroundColor: "transparent",
    alignItems: "center",
    zIndex: 50,
  },
  floatingFabRow: {
    width: "100%",
    maxWidth: 460,
    alignItems: "flex-end",
    justifyContent: "center",
    marginBottom: 10,
    paddingRight: 4,
    zIndex: 20,
  },
  pillBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    maxWidth: 460,
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    ...Platform.select({
      web: {
        boxShadow: isDark
          ? "0 8px 24px rgba(0, 0, 0, 0.34)"
          : "0 6px 20px rgba(23, 25, 28, 0.08)",
      } as any,
      default: {
        shadowColor: isDark ? "#000000" : "#17191C",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: isDark ? 0.28 : 0.08,
        shadowRadius: 12,
        elevation: 8,
      },
    }),
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    borderRadius: radius.md,
  },
  itemActive: {},
  iconWrap: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: radius.md,
    marginBottom: 3,
    backgroundColor: "transparent",
  },
  iconWrapActive: {
    backgroundColor: colors.primary,
  },
  label: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: "500",
  },
  labelActive: {
    color: colors.text,
    fontWeight: "600",
  },
  fab: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      web: {
        boxShadow: isDark
          ? "0 6px 18px rgba(0, 0, 0, 0.35)"
          : "0 6px 16px rgba(23, 25, 28, 0.14)",
      } as any,
      default: {
        shadowColor: isDark ? "#000000" : "#17191C",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.3 : 0.14,
        shadowRadius: 8,
        elevation: 6,
      },
    }),
  },
}));
