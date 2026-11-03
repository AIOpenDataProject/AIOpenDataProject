# 운동 모임 기능

`design/prototype_v2.html` 시안의 운동 모임 기능을 React 앱 구조에 맞춰 옮긴 폴더다.
기존 파일을 고치지 않았기 때문에 **아래 두 파일을 연결하기 전에는 앱에 나타나지 않는다.**

## 앱에 연결하기

**1. `frontend/src/App.jsx`**

```jsx
// 위쪽 import 에 추가
import GroupsTab from './features/groups/GroupsTab.jsx';

// {tab === 'saved' && ( ... )} 바로 아래에 추가
{tab === 'groups' && (
  <GroupsTab
    items={items} toast={toast} onOpenPlace={openDetail}
    onShowMap={(key) => { setTab('map'); setTimeout(() => select(key, true), 120); }}
  />
)}
```

**2. `frontend/src/components/Tabbar.jsx`**

```jsx
// 위쪽 import 에 추가
import { GROUP_ICON } from '../features/groups/GroupsTab.jsx';

// TABS 맨 끝에 추가
['groups', '모임', GROUP_ICON],
```

탭이 4개가 되는 CSS는 `groups.css` 에 들어 있어서 `style.css` 는 고치지 않아도 된다.

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `logic.js` | 참여·취소·코드·입력값 검사 등 규칙 (React 없음) |
| `logic.test.js` | 규칙 테스트. `frontend` 폴더에서 `node --test src/features/groups/logic.test.js` |
| `useGroups.js` | 모임 목록 보관 (지금은 localStorage) |
| `seed.js` | 시연 계정과 예시 모임 |
| `GroupsTab.jsx` | 모임 탭: 목록·검색·필터 |
| `GroupDetail.jsx` | 모임 상세: 참여, 취소, 모임장 기능 |
| `GroupForm.jsx` | 모임 만들기·수정, 장소 고르기 |
| `CodeSheet.jsx` | 참여 코드 입력 |
| `groups.css` | 이 기능 전용 스타일 (`gm-` 접두사) |

## 지금의 한계

- **혼자만 보인다.** 모임은 그 브라우저에만 저장되어 다른 사람에게 보이지 않는다. 실제로 함께 쓰려면 서버 API와 Oracle 테이블이 필요하다.
- **참여 코드는 보안 장치가 아니다.** 코드 확인과 "5번 틀리면 1분 잠금"을 브라우저에서 처리하므로, 개발자 도구로 볼 수 있고 새로고침하면 잠금이 풀린다. 서버로 옮길 때 서버에서 검사해야 한다.
- **로그인과 연결되지 않았다.** 앱에 회원 기능이 없어서 모임 탭의 "시연 계정"으로 사용자를 고른다. 회원 기능이 생기면 `GroupsTab.jsx` 의 `me` 를 로그인 사용자로 바꾸고 이 선택 칸과 `seed.js` 의 `DEMO_USERS` 를 지운다.

## 시안과 달라진 점

- 앱의 초록색 디자인과 공용 컴포넌트(`Modal`, `SportIcon`, `.overlay`)를 쓴다.
- 앱의 장소 데이터에는 시안의 "장소 안의 세부 시설" 구분이 없어서, 만들기 창의 "시설 선택" 단계를 뺐다.
- 필터의 선택 시트는 기본 `<select>` 로 바꿨다.
- 모집 완료 여부는 저장하지 않고 인원으로 계산한다.
- 홈 화면의 모임 목록, 장소 상세의 "이 장소에서 모임 만들기", 마이페이지의 내 모임은 옮기지 않았다. 앱에 해당 화면이 없거나 기존 파일을 고쳐야 하기 때문이다. 내 모임은 모임 탭의 "내가 만든", "참여 중"에서 볼 수 있다.
