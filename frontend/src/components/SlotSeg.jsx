import { SLOTS } from '../lib/logic.js';
import TabPill from './TabPill.jsx';

// 지금 / 저녁 / 내일 오전 (Tab Pill 스프링 애니메이션 적용)
export default function SlotSeg({ slot, onChange, large }) {
  return (
    <TabPill
      ariaLabel="운동 시간대"
      compact={!large}
      tone="green"
      value={slot}
      onChange={onChange}
      options={SLOTS.map((s) => ({ value: s.id, label: s.label }))}
    />
  );
}
