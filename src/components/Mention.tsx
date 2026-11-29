import { createContext, useContext } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Look } from "../lib/avatar";
import type { Theme } from "../lib/theme";
import { Avatar } from "./ui";

/** 모두 부르기 */
export const ALL_TAG = "모두";

export type MentionTarget = {
  key: string;
  name: string;
  look: Look;
  sub?: string;
};

/** 글 끝에서 쓰고 있는 @태그(예: "안녕 @나" → "나"). 없으면 null */
export function mentionQuery(text: string): string | null {
  const m = /(^|\s)@([^\s@]*)$/.exec(text);
  return m ? m[2] : null;
}

/** 쓰고 있는 @태그를 고른 이름으로 바꿔요 */
export function applyMention(text: string, name: string): string {
  return text.replace(/(^|\s)@([^\s@]*)$/, `$1@${name} `);
}

/** 입력창 위에 뜨는 이름 목록 */
export function MentionPicker({
  query,
  targets,
  t,
  onPick,
}: {
  query: string;
  targets: MentionTarget[];
  t: Theme;
  onPick: (name: string) => void;
}) {
  const q = query.toLowerCase();
  const list = targets
    .filter((x) => x.name.toLowerCase().includes(q))
    .slice(0, 30);
  if (!list.length) return null;
  return (
    <View
      style={[styles.box, { backgroundColor: t.card, borderColor: t.border }]}
    >
      <ScrollView keyboardShouldPersistTaps="always" style={{ maxHeight: 220 }}>
        {list.map((x) => (
          <Pressable
            key={x.key}
            onPress={() => onPick(x.name)}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: t.input },
            ]}
          >
            <Avatar bot={x.look} size={28} />
            <Text style={{ color: t.text, fontWeight: "700", fontSize: 15 }}>
              @{x.name}
            </Text>
            {x.sub ? (
              <Text style={{ color: t.subtext, fontSize: 12 }}>{x.sub}</Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** 말풍선에서 색칠할 이름들 */
export const MentionNames = createContext<string[]>([]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 글 속 @이름을 굵게·색칠해서 보여줘요 */
export function MentionText({ text, color }: { text: string; color: string }) {
  const names = useContext(MentionNames);
  if (!text.includes("@") || !names.length) return <>{text}</>;
  // 긴 이름부터 맞춰요(예: "나리"보다 "나리봇" 먼저)
  const re = new RegExp(
    `(@(?:${[...names]
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join("|")}))`,
    "g",
  );
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={{ color, fontWeight: "800" }}>
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: 10,
    marginBottom: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
