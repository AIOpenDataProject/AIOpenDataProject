import Icon from './Icon.jsx';

export default function PermDialog({ onAllow, onDeny }) {
  return (
    <div className="perm">
      <div className="perm-card">
        <div className="perm-icon">
          <Icon path='<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>' size={27} width={1.6} />
        </div>
        <h3>현재 위치를 사용할까요?</h3>
        <p>주변에서 할 수 있는 활동과 장소까지의 거리를 계산하는 데에만 사용합니다.</p>
        <div className="perm-btns">
          <button className="btn-primary" onClick={onAllow}>앱 사용 중에만 허용</button>
          <button className="btn-ghost" onClick={onDeny}>전북특별자치도청 기준으로 보기</button>
        </div>
      </div>
    </div>
  );
}
