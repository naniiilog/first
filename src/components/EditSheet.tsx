import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';

/** 글 고치기 창(채팅 글·게시판 글). withTitle이면 제목 칸도 보여요. */
export function EditSheet({
  visible,
  heading,
  initialText,
  initialTitle,
  withTitle,
  max,
  allowEmpty,
  onClose,
  onSave,
}: {
  visible: boolean;
  heading: string;
  initialText: string;
  initialTitle?: string;
  withTitle?: boolean;
  /** 글자 수 한도(없으면 제한 없음) */
  max?: number;
  /** 사진 글처럼 글이 비어도 되는 경우 */
  allowEmpty?: boolean;
  onClose: () => void;
  onSave: (text: string, title: string) => Promise<string | null>;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(initialText);
  const [title, setTitle] = useState(initialTitle ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  // 창을 열 때마다 지금 글로 채워요.
  if (visible !== shown) {
    setShown(visible);
    if (visible) {
      setText(initialText);
      setTitle(initialTitle ?? '');
      setErr(null);
    }
  }
  const changed = text.trim() !== initialText.trim() || (withTitle && title.trim() !== (initialTitle ?? '').trim());
  const ok = !busy && (!max || text.length <= max) && changed && (allowEmpty || !!text.trim() || (withTitle && !!title.trim()));
  const save = async () => {
    if (!ok) return;
    setBusy(true);
    const e = await onSave(text.trim(), title.trim());
    setBusy(false);
    if (e) setErr(e);
    else onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: t.card, paddingBottom: insets.bottom + 14 }]}>
          <Text style={{ color: t.text, fontWeight: '800', fontSize: 17 }}>✏️ {heading}</Text>
          {withTitle ? (
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="제목"
              placeholderTextColor={t.subtext}
              maxLength={100}
              style={[styles.title, { color: t.text, backgroundColor: t.input }]}
            />
          ) : null}
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
            maxLength={max}
            autoCorrect={false}
            spellCheck={false}
            style={[styles.input, { color: t.text, backgroundColor: t.input }]}
          />
          <Text style={{ color: t.subtext, fontSize: 11, alignSelf: 'flex-end' }}>
            {max ? `${text.length}/${max}` : `${text.length}자`}
          </Text>
          {err ? <Text style={{ color: '#E5484D', fontSize: 13 }}>{err}</Text> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }} />
            <Pressable onPress={onClose} style={[styles.btn, { borderColor: t.border, borderWidth: 1 }]}>
              <Text style={{ color: t.text, fontWeight: '700' }}>취소</Text>
            </Pressable>
            <Pressable onPress={save} disabled={!ok} style={[styles.btn, { backgroundColor: ok ? t.accent : t.input }]}>
              <Text style={{ color: ok ? t.accentText : t.subtext, fontWeight: '800' }}>{busy ? '저장 중…' : '고치기'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,18,34,0.28)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10 },
  title: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontWeight: '700' },
  input: { minHeight: 110, maxHeight: 320, borderRadius: 12, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
});
