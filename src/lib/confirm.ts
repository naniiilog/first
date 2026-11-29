import { Alert, Platform } from 'react-native';

/** 확인 창: [취소] [ok] 중 ok를 누르면 true */
export function askConfirm(title: string, msg: string, ok: string, cancel = '취소'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(typeof window !== 'undefined' ? window.confirm(`${title}\n\n${msg}`) : false);
  return new Promise((resolve) => {
    Alert.alert(title, msg, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
