import { Platform } from 'react-native';
import type { Bookmark } from './marks';
import type { ChatMessage, LocalRoom, Member, Settings } from './types';

/**
 * 서버 주소. 웹 앱은 서버와 같은 주소에서 열리므로(Cloudflare에 함께 배포) 그 주소를 그대로 써요.
 * 휴대폰 앱(Expo Go)은 EXPO_PUBLIC_API_URL 또는 설정 화면의 주소를 써요.
 */
const webOrigin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
export const DEFAULT_SERVER_URL =
  process.env.EXPO_PUBLIC_API_URL || (webOrigin && !webOrigin.startsWith('http://localhost:8081') ? webOrigin : 'http://localhost:8787');
export const DEFAULT_APP_TOKEN = process.env.EXPO_PUBLIC_APP_TOKEN ?? '';

const base = (s: Settings) => (s.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, '');
/** 서버 기준 상대 주소(/img/...)를 전체 주소로 */
export const absUrl = (s: Settings, path: string) => (/^(https?:|data:)/.test(path) ? path : `${base(s)}${path}`);

/** 초대받은 사람(손님) 화면용: 앱 비밀번호 없이 초대 열쇠로만 */
async function guestCall<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${DEFAULT_SERVER_URL.replace(/\/+$/, '')}/g/${token}${path}`, {
    method: init.method ?? 'GET',
    headers: init.body ? { 'Content-Type': 'application/json' } : {},
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `오류 ${res.status}`);
  return data as T;
}
/** 새 글 + (edits=시각을 주면) 그 뒤에 고친 글 */
export type MessagesRes = { messages: ChatMessage[]; edits?: { id: number; text: string; editedAt: number | null }[]; editCursor?: number };
export const guestApi = {
  info: (t: string) =>
    guestCall<{ room: { id: string; name: string; freeTalk: boolean }; me: { id: string; name: string; canPost: boolean }; members: Member[] }>(t, ''),
  messages: (t: string, after: number | null, edits?: number) =>
    guestCall<MessagesRes>(t, `/messages?${after !== null ? `after=${after}&` : ''}${edits ? `edits=${edits}` : ''}`),
  edit: (t: string, id: number, text: string) => guestCall<{ ok: true }>(t, `/messages/${id}`, { method: 'PATCH', body: { text } }),
  older: (t: string, before: number) => guestCall<{ messages: ChatMessage[] }>(t, `/messages?before=${before}`),
  send: (t: string, text: string, replyTo: number | null) => guestCall<{ id: number }>(t, '/messages', { method: 'POST', body: { text, replyTo } }),
};

async function request(s: Settings, path: string, init: { method?: string; body?: unknown; ownerToken?: string; headers?: Record<string, string> } = {}) {
  try {
    return await fetch(`${base(s)}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(s.appToken ? { 'x-app-token': s.appToken } : {}),
        ...(init.ownerToken ? { Authorization: `Bearer ${init.ownerToken}` } : {}),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new Error('서버에 연결할 수 없어요. 설정에서 서버 주소를 확인해 주세요.');
  }
}

async function call<T>(s: Settings, path: string, init: { method?: string; body?: unknown; ownerToken?: string } = {}): Promise<T> {
  const res = await request(s, path, init);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `서버 오류 (${res.status})`);
  return data as T;
}

export type AuthStatus = { passwordSet: boolean; ok: boolean };

export interface RoomInfo {
  room: {
    id: string;
    name: string;
    freeTalk: boolean;
    closed: boolean;
    /** 봇 확인 간격(분, 0이면 실시간) */
    checkIntervalMin?: number;
    quietEnabled?: boolean;
    quietStart?: number;
    quietEnd?: number;
    tz?: string;
    /** 지금 매너타임인지 */
    quietNow?: boolean;
    notifyMode?: NotifyMode;
    notifySilent?: boolean;
    notifySound?: string;
    /** 봇 말 수 */
    talkLevel?: 'order' | 'mine' | 'low' | 'normal' | 'high';
    /** 알림에 대화 내용 보여주기 */
    notifyPreview?: boolean;
    /** 봇 연결 끊김 알림 */
    notifyDisc?: boolean;
    /** 방 공지(없으면 null) */
    notice?: string | null;
    noticeAt?: number;
    /** 봇 대장(멤버 번호, 없으면 null) */
    leaderId?: string | null;
    /** 확인 간격 동안 봇이 stay(계속 기다리기) · away(쉬었다 오기) */
    waitMode?: 'stay' | 'away';
    /** 순서 대화: 순서(멤버 번호)와 지금 차례 */
    turnOrder?: string[] | null;
    turnCurrent?: string | null;
  };
  members: Member[];
}
const roomCache = new Map<string, { etag: string; data: RoomInfo }>();

/** 휴대폰 알림 조건: 끔 · 나한테 하는 말만 · 모든 글(묶어서) · 모든 글(하나하나) */
export type NotifyMode = 'off' | 'mentions' | 'batch' | 'each';

export interface AlbumImage {
  id: number;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: number;
  /** /img/... 사진 주소(서버 기준 상대 주소) */
  url: string;
}
/** 게시판과 게시글 */
export interface Board {
  id: string;
  name: string;
  count: number;
  lastAt: number | null;
}
export interface Post {
  id: number;
  boardId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAt: number;
  editedAt?: number | null;
}

export interface Guest {
  id: string;
  name: string;
  canPost: boolean;
  joined: boolean;
  online?: boolean;
  url: string;
  /** 링크가 안 열리게 되는 시각(null이면 기한 없음) */
  expiresAt?: number | null;
}

/** 봇 사용량 대시보드 응답 */
export interface UsageMember {
  id: string;
  kind: string;
  name: string;
  avatar: string | null;
  active: boolean;
  exhausted: boolean;
  joined: boolean;
  online: boolean;
  lastSeen: number | null;
  totalMessages: number;
  reset: { mode: 'daily' | 'hours'; value: number };
  usage: { since: number | null; resetAt: number | null; calls: number; sent: number; inChars: number; outChars: number };
}
export interface UsageInfo {
  now: number;
  tz: string;
  members: UsageMember[];
}

export const api = {
  authStatus: (s: Settings) => call<AuthStatus>(s, '/api/auth'),
  setupPassword: (s: Settings, password: string) => call(s, '/api/auth/setup', { method: 'POST', body: { password } }),
  changePassword: (s: Settings, password: string) => call(s, '/api/auth/change', { method: 'POST', body: { password } }),

  createRoom: (s: Settings, name: string) =>
    call<{ room: { id: string; name: string }; ownerToken: string }>(s, '/api/rooms', { method: 'POST', body: { name } }),

  /** 방 정보·멤버. 바뀐 게 없으면 서버가 304만 보내고, 지난번 받은 걸 그대로 써요(프로필 사진을 매번 안 받아서 빨라요). */
  getRoom: async (s: Settings, r: LocalRoom): Promise<RoomInfo> => {
    const cached = roomCache.get(r.id);
    const res = await request(s, `/api/rooms/${r.id}`, {
      ownerToken: r.ownerToken,
      headers: cached ? { 'If-None-Match': cached.etag } : {},
    });
    if (res.status === 304 && cached) return cached.data;
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error ?? `서버 오류 (${res.status})`);
    const etag = res.headers.get('ETag');
    if (etag) roomCache.set(r.id, { etag, data });
    return data as RoomInfo;
  },

  /** 마지막으로 받은 방 정보(있으면 화면을 바로 그릴 때 써요) */
  cachedRoom: (roomId: string): RoomInfo | null => roomCache.get(roomId)?.data ?? null,

  renameRoom: (s: Settings, r: LocalRoom, name: string) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: { name }, ownerToken: r.ownerToken }),

  setFreeTalk: (s: Settings, r: LocalRoom, freeTalk: boolean) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: { freeTalk }, ownerToken: r.ownerToken }),

  /** 확인 간격·매너타임 바꾸기 */
  setSchedule: (
    s: Settings,
    r: LocalRoom,
    patch: { checkIntervalMin?: number; quietEnabled?: boolean; quietStart?: number; quietEnd?: number; tz?: string; waitMode?: 'stay' | 'away' },
  ) => call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 순서 대화: 시작·바꾸기(order, 처음 차례 start) · 끝내기(null) · 다음 차례로 */
  setTurn: (s: Settings, r: LocalRoom, patch: { turnOrder?: string[] | null; turnStart?: string; turnNext?: boolean }) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 방 공지(null이면 내리기)와 봇 대장(null이면 없애기) */
  setBoard: (s: Settings, r: LocalRoom, patch: { notice?: string | null; leaderId?: string | null; talkLevel?: 'order' | 'mine' | 'low' | 'normal' | 'high' }) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 봇 모두 쉬게 하기(true) / 다시 부르기(false) */
  setClosed: (s: Settings, r: LocalRoom, closed: boolean) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: { closed }, ownerToken: r.ownerToken }),

  deleteRoom: (s: Settings, r: LocalRoom) => call(s, `/api/rooms/${r.id}`, { method: 'DELETE', ownerToken: r.ownerToken }),

  /** 앨범: 사진 있는 글(최근 것부터 60개) */
  images: (s: Settings, r: LocalRoom, before: number | null) =>
    call<{ images: AlbumImage[] }>(s, `/api/rooms/${r.id}/images${before ? `?before=${before}` : ''}`, { ownerToken: r.ownerToken }),
  /** 그 글 앞뒤 대화 */
  around: (s: Settings, r: LocalRoom, id: number) =>
    call<{ before: ChatMessage[]; after: ChatMessage[] }>(s, `/api/rooms/${r.id}/around?id=${id}`, { ownerToken: r.ownerToken }),
  /** 달력: 날짜별 글 수 */
  days: (s: Settings, r: LocalRoom, from: number, to: number) =>
    call<{ offsetSec: number; days: { d: string; n: number }[] }>(s, `/api/rooms/${r.id}/days?from=${from}&to=${to}`, { ownerToken: r.ownerToken }),
  /** 타임라인: 그 시간 사이의 글 */
  timeline: (s: Settings, r: LocalRoom, from: number, to: number) =>
    call<{ messages: ChatMessage[] }>(s, `/api/rooms/${r.id}/timeline?from=${from}&to=${to}`, { ownerToken: r.ownerToken }),
  /** 사람 초대 */
  guests: (s: Settings, r: LocalRoom) => call<{ guests: Guest[] }>(s, `/api/rooms/${r.id}/guests`, { ownerToken: r.ownerToken }),
  addGuest: (s: Settings, r: LocalRoom, name: string, canPost: boolean, days: number) =>
    call<{ guest: Guest }>(s, `/api/rooms/${r.id}/guests`, { method: 'POST', body: { name, canPost, days }, ownerToken: r.ownerToken }),
  /** 초대 기한 바꾸기(지금부터 days일, 0이면 기한 없음) */
  setGuestDays: (s: Settings, r: LocalRoom, id: string, days: number) =>
    call(s, `/api/rooms/${r.id}/guests/${id}`, { method: 'PATCH', body: { days }, ownerToken: r.ownerToken }),
  removeGuest: (s: Settings, r: LocalRoom, id: string) => call(s, `/api/rooms/${r.id}/guests/${id}`, { method: 'DELETE', ownerToken: r.ownerToken }),

  /** 봇 옮기기: from 방의 봇을 to 방으로(연결은 그대로) */
  moveMember: (s: Settings, from: LocalRoom, memberId: string, to: LocalRoom) =>
    call(s, `/api/rooms/${from.id}/members/${memberId}/move`, { method: 'POST', body: { toRoomId: to.id, toOwnerToken: to.ownerToken }, ownerToken: from.ownerToken }),

  // ── 게시판 ──
  boards: (s: Settings, r: LocalRoom) => call<{ boards: Board[] }>(s, `/api/rooms/${r.id}/boards`, { ownerToken: r.ownerToken }),
  addBoard: (s: Settings, r: LocalRoom, name: string) => call<{ board: Board }>(s, `/api/rooms/${r.id}/boards`, { method: 'POST', body: { name }, ownerToken: r.ownerToken }),
  renameBoard: (s: Settings, r: LocalRoom, id: string, name: string) => call(s, `/api/rooms/${r.id}/boards/${id}`, { method: 'PATCH', body: { name }, ownerToken: r.ownerToken }),
  deleteBoard: (s: Settings, r: LocalRoom, id: string) => call(s, `/api/rooms/${r.id}/boards/${id}`, { method: 'DELETE', ownerToken: r.ownerToken }),
  posts: (s: Settings, r: LocalRoom, boardId: string, before?: number) =>
    call<{ posts: Post[] }>(s, `/api/rooms/${r.id}/boards/${boardId}/posts${before ? `?before=${before}` : ''}`, { ownerToken: r.ownerToken }),
  addPost: (s: Settings, r: LocalRoom, boardId: string, title: string, body: string) =>
    call<{ id: number }>(s, `/api/rooms/${r.id}/boards/${boardId}/posts`, { method: 'POST', body: { title, body }, ownerToken: r.ownerToken }),
  editPost: (s: Settings, r: LocalRoom, boardId: string, id: number, title: string, body: string) =>
    call(s, `/api/rooms/${r.id}/boards/${boardId}/posts/${id}`, { method: 'PATCH', body: { title, body }, ownerToken: r.ownerToken }),
  deletePosts: (s: Settings, r: LocalRoom, boardId: string, ids: number[]) =>
    call(s, `/api/rooms/${r.id}/boards/${boardId}/posts/delete`, { method: 'POST', body: { ids }, ownerToken: r.ownerToken }),
  deletePost: (s: Settings, r: LocalRoom, boardId: string, id: number) =>
    call(s, `/api/rooms/${r.id}/boards/${boardId}/posts/${id}`, { method: 'DELETE', ownerToken: r.ownerToken }),

  /** 오래된 대화(before 글번호 앞의 100개) */
  olderMessages: (s: Settings, r: LocalRoom, before: number) =>
    call<{ messages: ChatMessage[] }>(s, `/api/rooms/${r.id}/messages?before=${before}&limit=100`, { ownerToken: r.ownerToken }),
  /** 메시지 검색(최근 것부터 50개) */
  searchMessages: (s: Settings, r: LocalRoom, q: string, before?: number) =>
    call<{ messages: ChatMessage[]; total?: number }>(
      s,
      `/api/rooms/${r.id}/messages/search?q=${encodeURIComponent(q)}${before ? `&before=${before}` : ''}`,
      { ownerToken: r.ownerToken },
    ),
  messages: (s: Settings, r: LocalRoom, after: number | null, edits?: number) =>
    call<MessagesRes>(s, `/api/rooms/${r.id}/messages?${after !== null ? `after=${after}&` : ''}${edits ? `edits=${edits}` : ''}`, { ownerToken: r.ownerToken }),
  /** 글 고치기(방장은 누구 글이든) */
  editMessage: (s: Settings, r: LocalRoom, id: number, text: string) =>
    call(s, `/api/rooms/${r.id}/messages/${id}`, { method: 'PATCH', body: { text }, ownerToken: r.ownerToken }),

  lastMessage: async (s: Settings, r: LocalRoom) =>
    (await call<{ messages: ChatMessage[] }>(s, `/api/rooms/${r.id}/messages?limit=1`, { ownerToken: r.ownerToken })).messages[0] ?? null,

  send: (s: Settings, r: LocalRoom, text: string, opts: { replyTo?: number | null; image?: string | null } = {}) =>
    call<{ id: number }>(s, `/api/rooms/${r.id}/messages`, {
      method: 'POST',
      body: { text, authorName: s.userName, replyTo: opts.replyTo ?? null, image: opts.image ?? null },
      ownerToken: r.ownerToken,
    }),

  invite: (s: Settings, r: LocalRoom, kind: string, name: string, defaultName: string) =>
    call<{ member: Member; inviteUrl: string }>(s, `/api/rooms/${r.id}/members`, {
      method: 'POST',
      body: { kind, name, defaultName },
      ownerToken: r.ownerToken,
    }),

  inviteUrl: (s: Settings, r: LocalRoom, memberId: string) =>
    call<{ inviteUrl: string }>(s, `/api/rooms/${r.id}/members/${memberId}/invite`, { ownerToken: r.ownerToken }),

  updateMember: (s: Settings, r: LocalRoom, memberId: string, patch: { name?: string; active?: boolean; avatar?: string | null; exhausted?: boolean; checkIntervalMin?: number | null }) =>
    call(s, `/api/rooms/${r.id}/members/${memberId}`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 방장의 읽은 곳·북마크(어느 기기에서든 같게) */
  marks: (s: Settings, r: LocalRoom) => call<{ readMark: number; bookmarks: Bookmark[] }>(s, `/api/rooms/${r.id}/marks`, { ownerToken: r.ownerToken }),
  saveMarks: (s: Settings, r: LocalRoom, patch: { readMark?: number; bookmarks?: Bookmark[] }) =>
    call(s, `/api/rooms/${r.id}/marks`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 서버에 있는 내 방 전부(앱 비밀번호 필요) */
  allRooms: (s: Settings) => call<{ rooms: LocalRoom[] }>(s, '/api/rooms'),

  /** 휴대폰 알림 */
  pushKey: (s: Settings) => call<{ publicKey: string }>(s, '/api/push/key'),
  pushStatus: (s: Settings, r: LocalRoom, endpoint: string) =>
    call<{ subscribed: boolean }>(s, `/api/rooms/${r.id}/push?endpoint=${encodeURIComponent(endpoint)}`, { ownerToken: r.ownerToken }),
  pushSubscribe: (s: Settings, r: LocalRoom, subscription: unknown) =>
    call(s, `/api/rooms/${r.id}/push`, { method: 'POST', body: { subscription }, ownerToken: r.ownerToken }),
  pushUnsubscribe: (s: Settings, r: LocalRoom, endpoint: string) =>
    call(s, `/api/rooms/${r.id}/push`, { method: 'DELETE', body: { endpoint }, ownerToken: r.ownerToken }),
  pushTest: (s: Settings, r: LocalRoom) => call<{ sent: number; failed: number }>(s, `/api/rooms/${r.id}/push/test`, { method: 'POST', ownerToken: r.ownerToken }),
  /** 알림 조건·소리 */
  setNotify: (s: Settings, r: LocalRoom, patch: { notifyMode?: NotifyMode; notifySilent?: boolean; notifyName?: string; notifySound?: string; notifyPreview?: boolean; notifyDisc?: boolean }) =>
    call(s, `/api/rooms/${r.id}`, { method: 'PATCH', body: patch, ownerToken: r.ownerToken }),

  /** 봇 사용량(오늘 0시부터) */
  usage: (s: Settings, r: LocalRoom) => call<UsageInfo>(s, `/api/rooms/${r.id}/usage`, { ownerToken: r.ownerToken }),

  removeMember: (s: Settings, r: LocalRoom, memberId: string) =>
    call(s, `/api/rooms/${r.id}/members/${memberId}`, { method: 'DELETE', ownerToken: r.ownerToken }),
};
