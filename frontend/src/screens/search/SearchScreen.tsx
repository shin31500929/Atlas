import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Chip } from "react-native-paper";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import PostCard from "../../components/PostCard";
import SearchBar from "../../components/SearchBar";
import { useSearchPosts } from "../../hooks/useSearchPosts";
import { searchTags, type TagCount } from "../../api/search";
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
 * Search画面（issue #15）。
 *
 * - 上に検索バー。入力が止まると自動で検索する
 * - 「#タグ」で検索するとタグ検索になる
 * - 何も入れていないときは、よく使われているタグを出す（タップでそのタグを検索）
 * - 結果をタップすると投稿の詳細（PostDetail）へ
 */
function SearchScreen({ navigation, route }: Props) {
  const { width: windowWidth } = useWindowDimensions();
  // 広い画面ではタブが左に出るので、画面ではなくこの画面自体の幅で決める
  const [layoutWidth, setLayoutWidth] = useState<number | null>(null);
  const width = layoutWidth ?? windowWidth;
  const [query, setQuery] = useState("");
  const [exact, setExact] = useState(false);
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
  } = useSearchPosts(query, exact ? "exact" : "partial");

  // 詳細画面のタグから開かれたときは、その語で検索する
  const initialQuery = route.params?.q;
  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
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
    setQuery(`#${tag}`);
  };

  const header = (
    <View style={styles.controls}>
      <SearchBar
        value={query}
        onChangeText={setQuery}
        onSubmit={() => void searchNow()}
        onClear={() => setQuery("")}
        placeholder="キーワード・場所・#タグで検索"
        loading={loading}
      />
      <View style={styles.filterRow}>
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

  const suggestions = (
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
      <Text style={styles.hint}>
        投稿の本文、場所（記録のタイトル・ストーリー）、タグから探せます。
        「#」から始めるとタグだけを探します。
      </Text>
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
            suggestions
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
