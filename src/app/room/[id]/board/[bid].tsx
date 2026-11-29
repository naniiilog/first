import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EditSheet } from '../../../../components/EditSheet';
import { api, type Board, type Post } from '../../../../lib/api';
import { askConfirm } from '../../../../lib/confirm';
import { confirmPrivate } from '../../../../lib/privacy';
import { useStore } from '../../../../lib/store';
import { useTheme } from '../../../../lib/theme';
import { OWNER_ID } from '../../../../lib/types';

/** 게시판 하나: 글 목록(새 글이 위) · 글쓰기 · 글 펼쳐 보기 · 지우기 */
export default function BoardScreen() {
  const { id, bid } = useLocalSearchParams<{ id: string; bid: string }>();
  const { rooms, settings } = useStore();
  const room = rooms.find((r) => r.id === id);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [board, setBoard] = useState<Board | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<Post | null>(null);
  /** 골라서 지우기: null이면 고르는 중이 아니에요 */
  const [picked, setPicked] = useState<Set<number> | null>(null);

  const load = useCallback(async () => {
    if (!room || !bid) return;
    try {
      const [b, p] = await Promise.all([api.boards(settings, room), api.posts(settings, room, bid)]);
      setBoard(b.boards.find((x) => x.id === bid) ?? null);
      setPosts(p.posts);
      setMore(p.posts.length >= 50);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    }
  }, [room, settings, bid]);
  // 봇이 새 글을 올릴 수 있어서 20초마다 새로 받아요
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  if (!room || !bid) return <Text style={{ padding: 20, color: t.subtext }}>게시판을 찾을 수 없어요.</Text>;
  const fail = (e: unknown) => setNote(e instanceof Error ? e.message : String(e));

  const submit = async () => {
    const tt = title.trim();
    const bb = body.trim();
    if (!tt && !bb) return;
    if (!(await confirmPrivate(`${tt}\n${bb}`))) return;
    api
      .addPost(settings, room, bid, tt, bb)
      .then(() => {
        setTitle('');
        setBody('');
        setWriting(false);
        return load();
      })
      .catch(fail);
  };
  const loadMore = () => {
    if (!posts?.length) return;
    api
      .posts(settings, room, bid, posts[posts.length - 1].id)
      .then((r) => {
        setPosts((p) => [...(p ?? []), ...r.posts]);
        setMore(r.posts.length >= 50);
      })
      .catch(fail);
  };
  const remove = (p: Post) => {
    if (armed !== p.id) return setArmed(p.id);
    setArmed(null);
    api.deletePost(settings, room, bid, p.id).then(load).catch(fail);
  };

  const togglePick = (id: number) =>
    setPicked((cur) => {
      const next = new Set(cur ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const removePicked = async () => {
    if (!picked?.size) return;
    if (!(await askConfirm('🗑️ 글 지우기', `고른 글 ${picked.size}개를 지울까요? 지운 글은 되돌릴 수 없어요.`, `${picked.size}개 지우기`))) return;
    api
      .deletePosts(settings, room, bid, [...picked])
      .then(() => {
        setNote(`글 ${picked.size}개를 지웠어요.`);
        setPicked(null);
        return load();
      })
      .catch(fail);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: board ? `📋 ${board.name}` : '게시판' }} />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
        {writing ? (
          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.accent }]}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="제목"
              placeholderTextColor={t.subtext}
              maxLength={100}
              style={[styles.title, { color: t.text, borderColor: t.border }]}
            />
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="내용"
              placeholderTextColor={t.subtext}
              multiline
              style={[styles.body, { color: t.text, borderColor: t.border }]}
            />
            <View style={styles.actions}>
              <Pressable onPress={() => setWriting(false)} style={[styles.btn, { borderColor: t.border, borderWidth: 1 }]}>
                <Text style={{ color: t.text, fontWeight: '700' }}>취소</Text>
              </Pressable>
              <Pressable onPress={submit} style={[styles.btn, { backgroundColor: title.trim() || body.trim() ? t.accent : t.input }]}>
                <Text style={{ color: title.trim() || body.trim() ? t.accentText : t.subtext, fontWeight: '800' }}>올리기</Text>
              </Pressable>
            </View>
          </View>
        ) : picked ? (
          <View style={[styles.pickBar, { backgroundColor: t.card, borderColor: t.danger }]}>
            <Text style={{ color: t.text, fontWeight: '700', flex: 1 }}>{picked.size}개 골랐어요</Text>
            <Pressable onPress={() => setPicked(posts && picked.size < posts.length ? new Set(posts.map((p) => p.id)) : new Set())} style={[styles.small, { borderColor: t.border }]}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 12 }}>{posts && picked.size < posts.length ? '모두 고르기' : '모두 풀기'}</Text>
            </Pressable>
            <Pressable onPress={() => setPicked(null)} style={[styles.small, { borderColor: t.border }]}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 12 }}>취소</Text>
            </Pressable>
            <Pressable onPress={removePicked} disabled={!picked.size} style={[styles.small, { borderColor: t.danger, backgroundColor: picked.size ? t.danger : 'transparent' }]}>
              <Text style={{ color: picked.size ? '#fff' : t.danger, fontWeight: '800', fontSize: 12 }}>지우기</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setWriting(true)} style={[styles.writeBtn, { backgroundColor: t.accent, flex: 1 }]}>
              <Text style={{ color: t.accentText, fontWeight: '800' }}>✏️ 글쓰기</Text>
            </Pressable>
            {posts?.length ? (
              <Pressable onPress={() => setPicked(new Set())} style={[styles.writeBtn, { borderColor: t.border, borderWidth: 1, paddingHorizontal: 16 }]}>
                <Text style={{ color: t.text, fontWeight: '700' }}>☑️ 골라서 지우기</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {posts === null ? <ActivityIndicator color={t.accent} /> : null}
        {posts && !posts.length ? <Text style={{ color: t.subtext, padding: 6 }}>아직 글이 없어요. 봇들도 여기에 글을 올릴 수 있어요.</Text> : null}
        {posts?.map((p) => {
          const expanded = open === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => (picked ? togglePick(p.id) : setOpen(expanded ? null : p.id))}
              style={[styles.card, { backgroundColor: t.card, borderColor: picked?.has(p.id) ? t.danger : t.border }]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {picked ? (
                  <View style={[styles.check, { borderColor: picked.has(p.id) ? t.danger : t.subtext, backgroundColor: picked.has(p.id) ? t.danger : 'transparent' }]}>
                    {picked.has(p.id) ? <Text style={{ color: '#fff', fontSize: 13, fontWeight: '900', lineHeight: 15 }}>✓</Text> : null}
                  </View>
                ) : null}
                <Text style={{ color: t.text, fontWeight: '800', fontSize: 15, flex: 1 }}>{p.title}</Text>
              </View>
              <Text style={{ color: t.subtext, fontSize: 12 }}>
                {p.authorId === OWNER_ID ? '👑 나' : p.authorName} · {new Date(p.editedAt ?? p.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                {p.editedAt ? ' (수정)' : ''}
              </Text>
              {p.body ? (
                <Text style={{ color: t.text, fontSize: 14, lineHeight: 21, marginTop: 4 }} numberOfLines={expanded ? undefined : 3} selectable={expanded}>
                  {p.body}
                </Text>
              ) : null}
              {expanded && !picked ? (
                <View style={[styles.actions, { marginTop: 6 }]}>
                  <Pressable onPress={() => setEditing(p)} style={[styles.small, { borderColor: t.accent }]}>
                    <Text style={{ color: t.accent, fontWeight: '700', fontSize: 12 }}>수정</Text>
                  </Pressable>
                  <Pressable onPress={() => remove(p)} style={[styles.small, { borderColor: t.danger }]}>
                    <Text style={{ color: t.danger, fontWeight: '700', fontSize: 12 }}>{armed === p.id ? '한 번 더 누르면 지워요' : '지우기'}</Text>
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {more ? (
          <Pressable onPress={loadMore} style={[styles.more, { borderColor: t.border }]}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>이전 글 더 보기</Text>
          </Pressable>
        ) : null}
        {note ? <Text style={{ color: t.subtext, fontSize: 13 }}>{note}</Text> : null}
      </ScrollView>
      <EditSheet
        visible={!!editing}
        heading={editing && editing.authorId !== OWNER_ID ? `${editing.authorName}의 글 고치기` : '글 고치기'}
        withTitle
        initialTitle={editing?.title ?? ''}
        initialText={editing?.body ?? ''}
        allowEmpty
        onClose={() => setEditing(null)}
        onSave={async (bb, tt) => {
          if (!editing) return null;
          if (!tt && !bb) return '제목이나 내용을 써 주세요.';
          if (!(await confirmPrivate(`${tt}\n${bb}`))) return null;
          try {
            await api.editPost(settings, room, bid, editing.id, tt, bb);
            await load();
            return null;
          } catch (e) {
            return e instanceof Error ? e.message : String(e);
          }
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pickBar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 14, borderWidth: 1 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  title: { fontSize: 16, fontWeight: '700', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  body: { fontSize: 15, minHeight: 140, textAlignVertical: 'top', paddingVertical: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  btn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  writeBtn: { alignSelf: 'flex-start', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  small: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  more: { alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
});
