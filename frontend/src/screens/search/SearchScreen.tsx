import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  TextInput,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Chip } from "react-native-paper";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import PostCard from "../../components/PostCard";
import SearchBar from "../../components/SearchBar";
import { useSearchPosts } from "../../hooks/useSearchPosts";
import {
  searchTags,
  type SearchScope,
  type TagCount,
} from "../../api/search";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";
import { COLORS } from "../recording/constants";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Search">,
  NativeStackScreenProps<RootStackParamList>
>;

/** これより広い画面では検索結果を2列に並べる */
const TWO_COLUMN_MIN_WIDTH = 1000;
/** 1列のときの最大幅（タブレット・PCで横に伸びすぎないように） */
const CONTENT_MAX_WIDTH = 720;

/**
 * Search画面（issue #15）。画面遷移図の「4. 検索画面」に合わせている。
 *
 * - 上に検索バー。入力が止まると自動で検索する（本文・タグ・地名をまとめて探す）
 * - 何も入れていないときは「ユーザー検索 / タグ検索 / 地名検索」の入口を出す
 *   - タグ検索: タグだけを探す。よく使われているタグも出す
 *   - 地名検索: 移動記録のタイトル・ストーリーだけを探す
 *   - ユーザー検索: ログイン機能（users テーブル）ができてから使えるようにする
 * - 「#タグ」と打ってもタグ検索になる
 * - 結果をタップすると投稿の詳細（PostDetail）へ
 */

type IoniconName = ComponentProps<typeof Ionicons>["name"];

const SCOPE_INFO: Record<
  Exclude<SearchScope, "all">,
  { label: string; placeholder: string }
> = {
  tag: { label: "タグ検索", placeholder: "タグを入力（例：ドライブ）" },
  place: { label: "地名検索", placeholder: "地名を入力（例：江の島）" },
};

function ModeCard({
  icon,
  title,
  description,
  onPress,
  disabled = false,
}: {
  icon: IoniconName;
  title: string;
  description: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.modeCard,
        pressed && styles.modeCardPressed,
        disabled && styles.modeCardDisabled,
      ]}
    >
      <Ionicons name={icon} size={26} color={COLORS.primary} />
      <View style={styles.modeText}>
        <Text style={styles.modeTitle}>{title}</Text>
        <Text style={styles.modeDescription}>{description}</Text>
      </View>
      {disabled ? null : (
        <Ionicons name="chevron-forward" size={18} color={COLORS.border} />
      )}
    </Pressable>
  );
}
function SearchScreen({ navigation, route }: Props) {
  const { width: windowWidth } = useWindowDimensions();
  // 広い画面ではタブが左に出るので、画面ではなくこの画面自体の幅で決める
  const [layoutWidth, setLayoutWidth] = useState<number | null>(null);
  const width = layoutWidth ?? windowWidth;
  const [query, setQuery] = useState("");
  const [exact, setExact] = useState(false);
  const [scope, setScope] = useState<SearchScope>("all");
  const inputRef = useRef<TextInput>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [tagsError, setTagsError] = useState(false);

  const {
    results,
    loading,
    loadingMore,
    hasMore,
    error,
    searchedQuery,
    searchNow,
    loadMore,
    toggleLike,
  } = useSearchPosts(query, exact ? "exact" : "partial", scope);

  // 詳細画面のタグから開かれたときは、その語で検索する
  const initialQuery = route.params?.q;
  useEffect(() => {
    if (initialQuery) {
      const isTag = initialQuery.startsWith("#");
      setScope(isTag ? "tag" : "all");
      setQuery(isTag ? initialQuery.replace(/^#+/, "") : initialQuery);
      navigation.setParams({ q: undefined });
    }
  }, [initialQuery, navigation]);

  // よく使われているタグ（入力が空のときの候補）
  useEffect(() => {
    let cancelled = false;
    searchTags()
      .then((list) => {
        if (!cancelled) setTags(list);
      })
      .catch(() => {
        if (!cancelled) setTagsError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const columns = width >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;
  const maxWidth = columns === 1 ? CONTENT_MAX_WIDTH : CONTENT_MAX_WIDTH * 2;
  // 最大幅より広いときは左右の余白で真ん中に寄せる
  const horizontalPadding = Math.max(
    width >= 600 ? 24 : 12,
    (width - maxWidth) / 2,
  );
  const hasQuery = query.trim().replace(/^#+/, "").length > 0;

  const searchTag = (tag: string) => {
    Keyboard.dismiss();
    setScope("tag");
    setQuery(tag);
  };

  const chooseScope = (next: SearchScope) => {
    setScope(next);
    // 地名・タグ検索を選んだら、すぐ打てるようにする
    if (next !== "all") inputRef.current?.focus();
  };

  const placeholder =
    scope === "all" ? "検索キーワードを入力" : SCOPE_INFO[scope].placeholder;

  const header = (
    <View style={styles.controls}>
      <SearchBar
        ref={inputRef}
        value={query}
        onChangeText={setQuery}
        onSubmit={() => void searchNow()}
        onClear={() => setQuery("")}
        placeholder={placeholder}
        loading={loading}
      />
      <View style={styles.filterRow}>
        {scope !== "all" ? (
          <Chip
            selected
            onClose={() => setScope("all")}
            compact
            style={[styles.chip, styles.chipSelected]}
            textStyle={styles.chipText}
          >
            {SCOPE_INFO[scope].label}
          </Chip>
        ) : null}
        <Chip
          selected={exact}
          showSelectedCheck
          onPress={() => setExact((value) => !value)}
          compact
          style={[styles.chip, exact && styles.chipSelected]}
          textStyle={styles.chipText}
        >
          完全一致
        </Chip>
        {hasQuery && searchedQuery && !loading && !error ? (
          <Text style={styles.count} numberOfLines={1}>
            「{searchedQuery}」の検索結果 {results.length}
            {hasMore ? "+" : ""}件
          </Text>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  const popularTags = (
    <View style={styles.suggestions}>
      <Text style={styles.sectionTitle}>よく使われているタグ</Text>
      {tags.length > 0 ? (
        <View style={styles.tagWrap}>
          {tags.map(({ tag, count }) => (
            <Chip
              key={tag}
              onPress={() => searchTag(tag)}
              compact
              style={styles.chip}
              textStyle={styles.chipText}
            >
              #{tag} {count}
            </Chip>
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>
          {tagsError
            ? "タグを読み込めませんでした"
            : "移動記録にタグを付けて投稿すると、ここに並びます"}
        </Text>
      )}
    </View>
  );

  // 何も入れていないときに出すもの
  const idle =
    scope === "tag" ? (
      popularTags
    ) : scope === "place" ? (
      <Text style={[styles.hint, styles.suggestions]}>
        移動記録のタイトルやストーリーに入っている地名から投稿を探します。
      </Text>
    ) : (
      <View style={styles.modes}>
        <ModeCard
          icon="person-outline"
          title="ユーザー検索"
          description="ログイン機能のあとで使えるようになります"
          disabled
        />
        <ModeCard
          icon="pricetag-outline"
          title="タグ検索"
          description="タグから投稿を探します"
          onPress={() => chooseScope("tag")}
        />
        <ModeCard
          icon="location-outline"
          title="地名検索"
          description="地名から投稿を探します"
          onPress={() => chooseScope("place")}
        />
      </View>
    );

  return (
    <View
      style={styles.container}
      onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)}
    >
      <FlatList
        key={columns}
        numColumns={columns}
        data={hasQuery ? results : []}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        columnWrapperStyle={columns > 1 ? styles.columnWrapper : undefined}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !hasQuery ? (
            idle
          ) : loading || error ? null : (
            <Text style={styles.empty}>
              {searchedQuery
                ? "見つかりませんでした。別のことばで試してください"
                : ""}
            </Text>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footer} color={COLORS.primary} />
          ) : null
        }
        renderItem={({ item }) => (
          <View style={columns > 1 ? styles.gridItem : undefined}>
            <PostCard
              userId="user"
              content={item.content}
              postedAt={new Date(item.createdAt)}
              postedImage={item.imagePath}
              likeCount={item.likeCount}
              liked={item.liked}
              trip={item.trip}
              onOpenTrip={
                item.trip?.recordId
                  ? () =>
                      navigation.navigate("RecordingMap", {
                        recordId: item.trip?.recordId ?? undefined,
                      })
                  : undefined
              }
              onPress={() =>
                navigation.navigate("PostDetail", { postId: item.id })
              }
              onLike={() => void toggleLike(item.id)}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  listContent: {
    paddingTop: 12,
    paddingBottom: 24,
  },
  controls: {
    gap: 10,
    marginBottom: 8,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  chip: {
    backgroundColor: "#F1F4F2",
  },
  chipSelected: {
    backgroundColor: COLORS.gpsBadgeBg,
  },
  chipText: {
    color: COLORS.text,
    fontSize: 13,
  },
  count: {
    flexShrink: 1,
    fontSize: 12,
    color: COLORS.label,
  },
  columnWrapper: {
    gap: 16,
  },
  gridItem: {
    flex: 1,
  },
  suggestions: {
    gap: 12,
    paddingTop: 8,
  },
  modes: {
    gap: 12,
    paddingTop: 8,
  },
  modeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "#E3E9E6",
    borderRadius: 14,
    backgroundColor: COLORS.white,
  },
  modeCardPressed: {
    backgroundColor: "#F1F4F2",
  },
  modeCardDisabled: {
    opacity: 0.5,
  },
  modeText: {
    flex: 1,
    gap: 4,
  },
  modeTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  modeDescription: {
    fontSize: 12,
    color: COLORS.label,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  tagWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.label,
  },
  empty: {
    fontSize: 13,
    color: COLORS.label,
    textAlign: "center",
    paddingVertical: 24,
  },
  error: {
    fontSize: 13,
    color: COLORS.stop,
  },
  footer: {
    paddingVertical: 16,
  },
});

export default SearchScreen;
