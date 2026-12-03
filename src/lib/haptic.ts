import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** 길게 눌렀을 때 짧은 진동. 진동 기능이 없는 예전 앱에서는 조용히 넘어가요. */
export function longPressBuzz() {
  if (Platform.OS === 'web') return;
  const p = Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  p.catch(() => {
    // 휴대폰이 이 진동을 지원하지 않으면 보통 진동으로
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  });
}
