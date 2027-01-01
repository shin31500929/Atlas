import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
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
import { Avatar, Chip } from "react-native-paper";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import PostCard from "../../components/PostCard";
import SearchBar from "../../components/SearchBar";
import { useSearchPosts } from "../../hooks/useSearchPosts";
import { useSearchUsers } from "../../hooks/useSearchUsers";
import type { PublicUser } from "../../api/auth";
import { toggleFavorite, useFavoriteIds } from "../../state/favorites";
import { API_URL } from "../../api/client";
import { searchTags, type SearchScope, type TagCount } from "../../api/search";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";
import { useAppTheme } from "../../theme/ThemeContext";
import type { AppTheme } from "../../theme/theme";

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
 *   - ユーザー検索: ユーザー名・名前で探す。タップでその人の投稿を出す
 * - 「#タグ」と打ってもタグ検索になる
 * - 結果をタップすると投稿の詳細（PostDetail）へ
 */

type IoniconName = ComponentProps<typeof Ionicons>["name"];

/** 画面の検索モード（ユーザー検索は投稿ではなくユーザーを探す） */
type Mode = "all" | "tag" | "place" | "user";

const SCOPE_INFO: Record<
  Exclude<Mode, "all">,
  { label: string; placeholder: string }
> = {
  user: { label: "ユーザー検索", placeholder: "ユーザー名・名前を入力" },
  tag: { label: "タグ検索", placeholder: "タグを入力（例：ドライブ）" },
  place: { label: "地名検索", placeholder: "地名を入力（例：江の島）" },
};

function ModeCard({
  icon,
  title,
  description,
  onPress,
}: {
  icon: IoniconName;
  title: string;
  description: string;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.modeCard, pressed && styles.pressed]}
    >
      <View style={styles.modeIcon}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={styles.modeTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.modeDescription} numberOfLines={2}>
        {description}
      </Text>
    </Pressable>
  );
}

function SearchScreen({ navigation, route }: Props) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  // 広い画面ではタブが左に出るので、画面ではなくこの画面自体の幅で決める
  const [layoutWidth, setLayoutWidth] = useState<number | null>(null);
  const width = layoutWidth ?? windowWidth;
  const [query, setQuery] = useState("");
  const [exact, setExact] = useState(false);
  const [mode, setMode] = useState<Mode>("all");
  // ユーザー検索の結果から選んだ人。選ぶとその人の投稿を出す
  const [author, setAuthor] = useState<PublicUser | null>(null);
  const inputRef = useRef<TextInput>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [tagsError, setTagsError] = useState(false);
  const favoriteIds = useFavoriteIds();

  const match = exact ? "exact" : "partial";
  const searchingUsers = mode === "user" && !author;
  const scope: SearchScope = author ? "author" : mode === "user" ? "all" : mode;
  // 投稿検索に渡す語。ユーザーを探している間は投稿は探さない
  const postsQuery = author ? author.username : searchingUsers ? "" : query;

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
    removePost,
  } = useSearchPosts(postsQuery, match, scope);
  const userSearch = useSearchUsers(query, match, searchingUsers);

  // 詳細画面のタグから開かれたときは、そのタグで検索する
  const initialQuery = route.params?.q;
  useEffect(() => {
    if (initialQuery) {
      const isTag = initialQuery.startsWith("#");
      setAuthor(null);
      setMode(isTag ? "tag" : "all");
      setQuery(isTag ? initialQuery.replace(/^#+/, "") : initialQuery);
      navigation.setParams({ q: undefined });
    }
  }, [initialQuery, navigation]);

  // よく使われているタグ（タグ検索で入力が空のときの候補）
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
  const hasQuery = postsQuery.trim().replace(/^#+/, "").length > 0;
  const hasUserQuery = query.trim().replace(/^@+/, "").length > 0;

  const searchTag = (tag: string) => {
    Keyboard.dismiss();
    setAuthor(null);
    setMode("tag");
    setQuery(tag);
  };

  const chooseMode = (next: Mode) => {
    setAuthor(null);
    setMode(next);
    // ユーザー・地名・タグ検索を選んだら、すぐ打てるようにする
    if (next !== "all") inputRef.current?.focus();
  };

  const placeholder =
    mode === "all" ? "検索キーワードを入力" : SCOPE_INFO[mode].placeholder;
  const busy = searchingUsers ? userSearch.loading : loading;
  const shownError = searchingUsers ? userSearch.error : error;

  let countText: string | null = null;
  if (searchingUsers) {
    if (hasUserQuery && userSearch.searchedQuery && !busy && !shownError) {
      countText = `「${userSearch.searchedQuery}」のユーザー ${userSearch.users.length}件`;
    }
  } else if (!author && hasQuery && searchedQuery && !busy && !shownError) {
    countText = `「${searchedQuery}」の検索結果 ${results.length}${hasMore ? "+" : ""}件`;
  }

  const header = (
    <View style={styles.controls}>
      <SearchBar
        ref={inputRef}
        value={query}
        onChangeText={setQuery}
        onSubmit={() => void searchNow()}
        onClear={() => setQuery("")}
        placeholder={placeholder}
        loading={busy}
      />
      <View style={styles.filterRow}>
        {mode !== "all" ? (
          <Chip
            selected
            onClose={() => chooseMode("all")}
            compact
            style={[styles.chip, styles.chipSelected]}
            textStyle={styles.chipText}
          >
            {SCOPE_INFO[mode].label}
          </Chip>
        ) : null}
        {author ? (
          <Chip
            selected
            onClose={() => setAuthor(null)}
            compact
            style={[styles.chip, styles.chipSelected]}
            textStyle={styles.chipText}
          >
            @{author.username} の投稿
          </Chip>
        ) : (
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
        )}
        {countText ? (
          <Text style={styles.count} numberOfLines={1}>
            {countText}
          </Text>
        ) : null}
      </View>
      {shownError ? <Text style={styles.error}>{shownError}</Text> : null}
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
              #{tag}
              <Text style={styles.tagCount}> {count}</Text>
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
    mode === "tag" ? (
      popularTags
    ) : mode === "user" ? (
      <Text style={[styles.hint, styles.suggestions]}>
        ユーザー名（@の後ろ）や名前で探せます。タップするとその人の投稿を表示します。
      </Text>
    ) : mode === "place" ? (
      <Text style={[styles.hint, styles.suggestions]}>
        移動記録のタイトルやストーリーに入っている地名から投稿を探します。
      </Text>
    ) : (
      <View style={styles.idle}>
        <Text style={styles.sectionTitle}>探しかた</Text>
        <View style={styles.modes}>
          <ModeCard
            icon="person-outline"
            title="ユーザー"
            description="名前から人を探す"
            onPress={() => chooseMode("user")}
          />
          <ModeCard
            icon="pricetag-outline"
            title="タグ"
            description="#タグから投稿を探す"
            onPress={() => chooseMode("tag")}
          />
          <ModeCard
            icon="location-outline"
            title="地名"
            description="行った場所から探す"
            onPress={() => chooseMode("place")}
          />
        </View>
        {popularTags}
      </View>
    );

  const listPadding = [
    styles.listContent,
    { paddingHorizontal: horizontalPadding },
  ];

  // 投稿カードは左右に 12 の余白を自分で持っているので、そのぶん引く
  const postListPadding = [
    styles.listContent,
    { paddingHorizontal: Math.max(0, horizontalPadding - 12) },
  ];

  const userList = (
    <FlatList
      data={hasUserQuery ? userSearch.users : []}
      keyExtractor={(user) => user.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={listPadding}
      ListEmptyComponent={
        !hasUserQuery ? (
          idle
        ) : userSearch.loading || userSearch.error ? null : (
          <Text style={styles.empty}>
            {userSearch.searchedQuery ? "ユーザーが見つかりませんでした" : ""}
          </Text>
        )
      }
      renderItem={({ item: user }) => (
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            setAuthor(user);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.userRow, pressed && styles.pressed]}
        >
          {user.avatarUrl ? (
            <Avatar.Image
              size={44}
              source={{
                uri: user.avatarUrl.startsWith("http")
                  ? user.avatarUrl
                  : `${API_URL}${user.avatarUrl}`,
              }}
            />
          ) : (
            <Avatar.Text
              size={44}
              label={(user.name || user.username).slice(0, 1)}
              color={colors.onPrimaryContainer}
              style={{ backgroundColor: colors.primaryContainer }}
            />
          )}
          <View style={styles.userText}>
            <Text style={styles.userName}>{user.name}</Text>
            <Text style={styles.userHandle}>@{user.username}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.border} />
        </Pressable>
      )}
    />
  );

  const postList = (
    <FlatList
      key={columns}
      numColumns={columns}
      data={hasQuery ? results : []}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={hasQuery ? postListPadding : listPadding}
      columnWrapperStyle={columns > 1 ? styles.columnWrapper : undefined}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={
        !hasQuery ? (
          idle
        ) : loading || error ? null : (
          <Text style={styles.empty}>
            {author
              ? "まだ投稿がありません"
              : searchedQuery
                ? "見つかりませんでした。別のことばで試してください"
                : ""}
          </Text>
        )
      }
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator style={styles.footer} color={colors.primary} />
        ) : null
      }
      renderItem={({ item }) => (
        <View style={columns > 1 ? styles.gridItem : undefined}>
          <PostCard
            userId={item.author?.name ?? "ゲスト"}
            authorUsername={item.author?.username}
            avatarUrl={item.author?.avatarUrl}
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
            favorited={favoriteIds.has(item.id)}
            onFavorite={() => void toggleFavorite(item.id)}
            onDelete={item.isMine ? () => removePost(item.id) : undefined}
          />
        </View>
      )}
    />
  );

  return (
    <View
      style={styles.container}
      onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)}
    >
      {/* 検索バーはリストの外に置く（モードを切り替えてもキーボードが閉じないように） */}
      <View
        style={[styles.controlsOuter, { paddingHorizontal: horizontalPadding }]}
      >
        {header}
      </View>
      {searchingUsers ? userList : postList}
    </View>
  );
}

function useStyles() {
  const { colors } = useAppTheme();
  return useMemo(() => makeStyles(colors), [colors]);
}

const makeStyles = (colors: AppTheme["colors"]) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.canvas,
    },
    listContent: {
      paddingTop: 4,
      paddingBottom: 24,
    },
    controls: {
      gap: 10,
    },
    controlsOuter: {
      paddingTop: 12,
      paddingBottom: 8,
    },
    filterRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    chip: {
      backgroundColor: colors.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    chipSelected: {
      backgroundColor: colors.tint,
      borderColor: colors.primary,
    },
    chipText: {
      color: colors.onSurface,
      fontSize: 13,
    },
    tagCount: {
      color: colors.textMuted,
      fontSize: 12,
    },
    count: {
      flexShrink: 1,
      fontSize: 12,
      color: colors.textMuted,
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
    idle: {
      gap: 12,
      paddingTop: 8,
    },
    modes: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 12,
    },
    modeCard: {
      flex: 1,
      paddingVertical: 14,
      paddingHorizontal: 12,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.surfaceVariant,
      gap: 4,
    },
    modeIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.tint,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 6,
    },
    modeTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.onSurface,
    },
    modeDescription: {
      fontSize: 11,
      lineHeight: 15,
      color: colors.textMuted,
    },
    userRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingVertical: 12,
      paddingHorizontal: 12,
      marginBottom: 8,
      borderRadius: 14,
      backgroundColor: colors.card,
    },
    pressed: {
      opacity: 0.7,
    },
    userText: {
      flex: 1,
      gap: 2,
    },
    userName: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.onSurface,
    },
    userHandle: {
      fontSize: 12,
      color: colors.textMuted,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.onSurface,
    },
    tagWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    hint: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.textMuted,
    },
    empty: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: "center",
      paddingVertical: 24,
    },
    error: {
      fontSize: 13,
      color: colors.error,
    },
    footer: {
      paddingVertical: 16,
    },
  });

export default SearchScreen;
