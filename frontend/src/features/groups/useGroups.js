// 모임 목록을 보관한다. 지금은 이 브라우저의 localStorage 에만 저장하므로 다른 사람에게는 보이지 않는다.
// 서버 API가 생기면 이 파일의 읽기·저장 부분만 api 호출로 바꾸면 된다.
import { useCallback, useState } from 'react';
import { seedGroups } from './seed.js';

const KEY = 'playlist.groups.v1';

function read() {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return JSON.parse(v);
  } catch (e) { /* 사생활 보호 모드 등 저장소를 못 쓰는 경우 */ }
  return seedGroups(new Date());
}

export default function useGroups() {
  const [groups, setGroups] = useState(read);

  const commit = useCallback((next) => {
    setGroups(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* 이번 접속 동안만 유지 */ }
  }, []);

  return [groups, commit];
}
