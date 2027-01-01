import { useMemo } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useAppTheme } from "../theme/ThemeContext";
import type { AppTheme } from "../theme/theme";

export type ProfileTabKey = "Post" | "Like" | "Saved";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const TABS: { key: ProfileTabKey; label: string; icon: IconName }[] = [
  { key: "Post", label: "投稿", icon: "view-grid-outline" },
  { key: "Like", label: "いいね", icon: "heart-outline" },
  { key: "Saved", label: "保存済み", icon: "bookmark-outline" },
];

type Props = {
  selected: ProfileTabKey;
  onChange: (tab: ProfileTabKey) => void;
};

/** プロフィール画面の「投稿 / いいね / 保存済み」切り替えタブ */
function ProfileTabs({ selected, onChange }: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const active = tab.key === selected;
        const color = active ? colors.primary : colors.textMuted;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.tab, active && styles.tabActive]}
          >
            <MaterialCommunityIcons name={tab.icon} size={16} color={color} />
            <Text
              style={[styles.label, { color }, active && styles.labelActive]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: AppTheme["colors"]) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      backgroundColor: colors.surfaceVariant,
      borderRadius: 14,
      padding: 4,
    },
    tab: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 9,
      borderRadius: 10,
    },
    tabActive: {
      backgroundColor: colors.card,
    },
    label: {
      fontSize: 14,
    },
    labelActive: {
      fontWeight: "700",
    },
  });

export default ProfileTabs;
