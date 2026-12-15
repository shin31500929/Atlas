import { View, Text, Pressable, StyleSheet } from "react-native";
import { COLORS } from "../screens/recording/constants";

export type ProfileTabKey = "Post" | "Like" | "Saved";

const TABS: { key: ProfileTabKey; label: string }[] = [
  { key: "Post", label: "投稿" },
  { key: "Like", label: "いいね" },
  { key: "Saved", label: "保存済み" },
];

type Props = {
  selected: ProfileTabKey;
  onChange: (tab: ProfileTabKey) => void;
};

/** プロフィール画面の「投稿 / いいね / 保存済み」切り替えタブ */
function ProfileTabs({ selected, onChange }: Props) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const active = tab.key === selected;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: {
    borderBottomColor: COLORS.primary,
  },
  label: {
    fontSize: 16,
    color: COLORS.label,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: "600",
  },
});

export default ProfileTabs;
