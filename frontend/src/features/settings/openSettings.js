// '내 계정' 창(다른 기능 폴더에서 열림)에서 설정을 열 때 쓰는 신호.
// 모임 기능 파일을 고치지 않고 App 까지 전달하려고 브라우저 이벤트 하나를 쓴다.
import './theme.js'; // 앱이 열릴 때 저장된 화면 모드(다크 등)를 바로 적용
import { useEffect } from 'react';

const EVENT = 'playlist:open-settings';

export const requestSettings = () => window.dispatchEvent(new Event(EVENT));

export function useSettingsRequest(onOpen) {
  useEffect(() => {
    window.addEventListener(EVENT, onOpen);
    return () => window.removeEventListener(EVENT, onOpen);
  }, [onOpen]);
}
