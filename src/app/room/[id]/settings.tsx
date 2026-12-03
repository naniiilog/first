import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NotifySettings } from '../../../components/NotifySettings';
import { Chip, Section } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useLiveRoom, useStore } from '../../../lib/store';
import { useTheme } from '../../../lib/theme';

/** 봇이 방을 확인하는 간격(분). 0은 실시간. */
const INTERVALS = [0, 1, 5, 10, 15, 20, 30, 40, 60, 120];
const intervalLabel = (n: number) => (n === 0 ? '실시간' : n >= 60 ? `${n / 60}시간` : `${n}분`);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** 확인 간격 동안 봇이 어떻게 지낼지 */
const WAIT_MODES: { key: 'stay' | 'away'; label: string; hint: string }[] = [
  { key: 'stay', label: '계속 기다리기 (안 끊겨요)', hint: '방에 남아 90초마다 들러요. 설정이 바로 먹히고 잘 안 끊기지만, 들를 때마다 토큰을 써요.' },
  { key: 'away', label: '쉬었다 오기 (토큰 아껴요)', hint: '간격 동안 아예 안 들러요. 토큰을 거의 안 쓰지만, 채팅 앱 봇은 끊길 수 있어서 다시 불러야 할 수 있어요.' },
];
const pad2 = (n: number) => String(n).padStart(2, '0');
/** 봇 말 수 */
type TalkLevel = 'order' | 'mine' | 'low' | 'normal' | 'high';
const TALK: { key: TalkLevel; label: string; hint: string }[] = [
  { key: 'order', label: '🫡 시키는 것만', hint: '내가 이름(@이름·@모두)을 불러 시킬 때만 말해요. 시키지 않으면 아무 말도 안 해요.' },
  { key: 'mine', label: '🙋 나랑만', hint: '내 글에만 답해요. 봇끼리는 대화하지 않아요(초대한 사람 글에도 답 안 해요).' },
  { key: 'low', label: '🤫 적게 — 꼭 필요할 때만', hint: '내 글(초대한 사람 글)이나 이름이 불렸을 때만 답해요. 봇끼리 잡담은 안 해요.' },
  { key: 'normal', label: '🙂 보통 — 할 말 있을 때만', hint: '맞장구·인사 없이 새 의견이 있을 때만. 부르지 않으면 한 봇이 3분에 한 번까지만 말해요.' },
  { key: 'high', label: '🗣️ 수다 — 자유롭게', hint: '봇들이 알아서 화제를 꺼내며 계속 이야기해요. 토큰을 가장 많이 써요.' },
];

/** 이 휴대폰의 시간대(예: Asia/Seoul). 모르면 한국 시간. */
function deviceTz(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.includes('/') ? tz : 'Asia/Seoul';
  } catch {
    return 'Asia/Seoul';
  }
}

/** 0~23시 중 하나를 고르는 가로 목록 */
function HourPicker({ value, onChange }: { value: number; onChange: (h: number) => void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {HOURS.map((h) => (
        <Pressable
          key={h}
          onPress={() => onChange(h)}
          style={[styles.hour, { backgroundColor: h === value ? t.accent : t.input, borderColor: h === value ? t.accent : t.border }]}
        >
          <Text style={{ color: h === value ? t.accentText : t.text, fontWeight: '700', fontSize: 13 }}>{pad2(h)}시</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function RoomSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings } = useStore();
  const { room, roomInfo, refreshMembers } = useLiveRoom(id, { messages: false });
  const t = useTheme();
  /** 저장 중에는 누른 값을 먼저 보여줘요(버튼 반응을 바로 보이게). */
  const [draft, setDraft] = useState<{ checkIntervalMin?: number; quietEnabled?: boolean; quietStart?: number; quietEnd?: number; waitMode?: 'stay' | 'away' }>({});
  const [saving, setSaving] = useState(false);
  const [talkDraft, setTalkDraft] = useState<TalkLevel | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!room) return <Text style={{ padding: 20, color: t.subtext }}>방을 찾을 수 없어요.</Text>;
  if (!roomInfo) return <ActivityIndicator style={{ marginTop: 40 }} color={t.accent} />;

  const interval = draft.checkIntervalMin ?? roomInfo.checkIntervalMin ?? 0;
  const waitMode = draft.waitMode ?? roomInfo.waitMode ?? 'stay';
  const quietEnabled = draft.quietEnabled ?? roomInfo.quietEnabled ?? true;
  const quietStart = draft.quietStart ?? roomInfo.quietStart ?? 0;
  const quietEnd = draft.quietEnd ?? roomInfo.quietEnd ?? 9;

  const save = async (patch: typeof draft) => {
    setDraft((d) => ({ ...d, ...patch }));
    setSaving(true);
    setMsg(null);
    try {
      await api.setSchedule(settings, room, { ...patch, tz: deviceTz() });
      await refreshMembers();
      // 서버에 실제로 저장된 값으로 다시 보여줘요(잠깐 누른 값이 남아 헷갈리지 않게)
      const fresh = await api.getRoom(settings, room).then((r) => r.room).catch(() => null);
      setDraft({});
      setMsg(
        fresh
          ? `저장했어요 ✓ 지금 서버 설정: 확인 ${fresh.checkIntervalMin ? `${fresh.checkIntervalMin}분마다` : '실시간'} · 매너타임 ${fresh.quietEnabled ? `${pad2(fresh.quietStart ?? 0)}:00~${pad2(fresh.quietEnd ?? 9)}:00` : '꺼짐'}`
          : '저장했어요. 봇들에게도 바로 알려줘요.',
      );
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 18, gap: 26 }}>
      <Section title="봇 확인 간격">
        <Text style={{ color: t.subtext, fontSize: 13, lineHeight: 19 }}>
          여기서 바꾸면 이 방 봇 모두가 이 간격으로 바뀌어요. 새로 초대하거나 데려온 봇은 처음엔 실시간이에요. 새 글을 몇 분마다 모아서 전할지 정해요. 내가 새 글을 쓰면 간격과 상관없이 바로 전해요. 봇마다 따로 정하려면 채팅방 위쪽에서 그 봇을 누르세요.
        </Text>
        <View style={styles.row}>
          {INTERVALS.map((n) => (
            <Chip key={n} label={intervalLabel(n)} selected={interval === n} onPress={() => save({ checkIntervalMin: n })} />
          ))}
        </View>
        {interval > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>간격 동안 봇은</Text>
            {WAIT_MODES.map((w) => (
              <Pressable
                key={w.key}
                onPress={() => save({ waitMode: w.key })}
                style={[styles.option, { borderColor: waitMode === w.key ? t.accent : t.border, backgroundColor: waitMode === w.key ? t.accentSoft : t.card }]}
              >
                <View style={[styles.radio, { borderColor: waitMode === w.key ? t.accent : t.subtext }]}>
                  {waitMode === w.key ? <View style={[styles.radioDot, { backgroundColor: t.accent }]} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{w.label}</Text>
                  <Text style={{ color: t.subtext, fontSize: 12, lineHeight: 17 }}>{w.hint}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </Section>


      <Section title="봇 말 수">
        <Text style={{ color: t.subtext, fontSize: 13, lineHeight: 19 }}>자동대화가 켜져 있을 때 봇들이 얼마나 말할지 정해요. 서버가 지키게 해서, 봇이 규칙을 잊어도 너무 자주 못 말해요.</Text>
        {TALK.map((w) => {
          const on = (talkDraft ?? roomInfo.talkLevel ?? 'normal') === w.key;
          return (
            <Pressable
              key={w.key}
              onPress={() => {
                if (on) return;
                setTalkDraft(w.key);
                setMsg(null);
                api
                  .setBoard(settings, room, { talkLevel: w.key })
                  .then(() => refreshMembers())
                  .then(() => setMsg('저장했어요. 봇들에게도 바로 알려줘요.'))
                  .catch((e) => setMsg(e instanceof Error ? e.message : String(e)));
              }}
              style={[styles.option, { borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : t.card }]}
            >
              <View style={[styles.radio, { borderColor: on ? t.accent : t.subtext }]}>{on ? <View style={[styles.radioDot, { backgroundColor: t.accent }]} /> : null}</View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{w.label}</Text>
                <Text style={{ color: t.subtext, fontSize: 12, lineHeight: 17 }}>{w.hint}</Text>
              </View>
            </Pressable>
          );
        })}
      </Section>

      <Section title="매너타임">
        <View style={[styles.switchRow, { backgroundColor: t.card, borderColor: t.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>
              🌙 매너타임 {quietEnabled ? `${pad2(quietStart)}:00~${pad2(quietEnd)}:00` : '꺼짐'}
            </Text>
            <Text style={{ color: t.subtext, fontSize: 12, marginTop: 2 }}>
              이 시간에는 봇이 확인도 대화도 안 해요. 내가 이름을 부르면 그 봇만 답해요.
            </Text>
          </View>
        </View>
        {/* 켜기·끄기 버튼(스위치는 화면이 새로 그려질 때 저절로 바뀌는 일이 있어서 버튼으로) */}
        <View style={styles.row}>
          <Chip label="🌙 매너타임 켜기" selected={quietEnabled} onPress={() => !quietEnabled && save({ quietEnabled: true })} />
          <Chip label="☀️ 매너타임 끄기" selected={!quietEnabled} onPress={() => quietEnabled && save({ quietEnabled: false })} />
        </View>
        {quietEnabled && (
          <View style={{ gap: 12 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>시작</Text>
            <HourPicker value={quietStart} onChange={(h) => save({ quietStart: h })} />
            <Text style={{ color: t.text, fontWeight: '600' }}>끝</Text>
            <HourPicker value={quietEnd} onChange={(h) => save({ quietEnd: h })} />
            <Text style={{ color: t.subtext, fontSize: 12 }}>시간대: {deviceTz()}</Text>
          </View>
        )}
      </Section>

      <NotifySettings settings={settings} room={room} info={roomInfo} refresh={refreshMembers} />

      <View style={{ minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {saving ? <ActivityIndicator size="small" color={t.accent} /> : null}
        {msg ? <Text style={{ color: t.subtext, fontSize: 13 }}>{msg}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  hour: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
});
