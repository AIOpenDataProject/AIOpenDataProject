import ShareSheet from '../../components/ShareSheet.jsx';
import { joinModeLabel } from './ClubCard.jsx';

// 정기 모임 공유: 링크는 ?club=ID 로 상세 화면만 연다 (자동 가입 없음)
export default function ClubShareSheet({ club, sportName, toast, onClose }) {
  const url = `${window.location.origin}${window.location.pathname}?club=${encodeURIComponent(club.id)}`;
  const gender = club.genderLimit === 'F' ? '여성' : club.genderLimit === 'M' ? '남성' : '';
  const age = club.ageLabel || '누구나';
  const target = `${age}${gender ? ` · ${gender}` : ''}`;
  const sub = [sportName(club.sport), club.regionName].filter(Boolean).join(' · ');

  const inviteText = [
    `[FLO 정기 모임] ${club.title}`,
    `${sub}${club.scheduleText ? ` · ${club.scheduleText}` : ''}`,
    `${joinModeLabel(club)} · 참여 대상 ${target}`,
    club.homePlaceName ? `자주 모이는 곳: ${club.homePlaceName}` : '',
    club.code ? `초대 코드: ${club.code}` : '',
    `바로 보기: ${url}`,
  ].filter(Boolean).join('\n');

  const facts = [
    { icon: 'members', text: `멤버 ${club.memberCount}명` },
    { icon: 'join', label: '가입 방식', text: joinModeLabel(club) },
    { icon: 'target', label: '참여 대상', text: target },
    club.scheduleText && { icon: 'calendar', text: club.scheduleText },
    club.homePlaceName && { icon: 'pin', text: club.homePlaceName },
  ].filter(Boolean);

  return (
    <ShareSheet
      kind="정기 모임"
      preview={{ image: club.coverImage, sport: club.sport, title: club.title, sub, facts }}
      code={club.code}
      url={url}
      inviteText={inviteText}
      shareTitle={`[FLO] ${club.title}`}
      hint="공유 링크로 이 모임 화면에 바로 방문할 수 있어요."
      toast={toast}
      onClose={onClose}
    />
  );
}
