"""Apply activity API methods and small view bindings to the V2 component."""
import re
from pathlib import Path


def connect(html):
    root=Path(__file__).resolve().parents[1]
    source=(root/'frontend_v2_src/activity.js').read_text(encoding='utf-8')
    matches=list(re.finditer(r'\n  (?:async )?(\w+)\([^\n]*\) \{',source))
    additions=[]
    for i,m in enumerate(matches):
        end=matches[i+1].start() if i+1<len(matches) else source.rfind('\n}')
        body=source[m.start():end]
        pattern=r'\n  (?:async )?'+m[1]+r'\([^\n]*\) \{.*?(?=\n  (?:async )?\w+\()'
        if re.search(pattern,html,re.S):html=re.sub(pattern,lambda _:body+'\n',html,count=1,flags=re.S)
        else:additions.append(body)
    html=html.replace('\n  K() {',''.join(additions)+'\n  K() {',1)
    swaps={
      "toggle: function () { self.save({ schedules: self.state.schedules.map(function (y) { return y.id === x.id ? Object.assign({}, y, { done: !y.done }) : y; }) }); self.say(x.done ? '완료를 취소했어요' : '운동 완료! 수고했어요'); }":"toggle: function () { self.changeSchedule(x.id, !x.done); }",
      "del: function () { self.save({ schedules: self.state.schedules.filter(function (y) { return y.id !== x.id; }) }); self.say('일정을 삭제했어요'); }":"del: function () { self.deleteSchedule(x.id); }",
      '모임·참여·일정·즐겨찾기는 이 브라우저에만 저장돼요. 이 기능의 기기 간 공유는 아직 지원하지 않아요':'모임·참여 내역·개인 일정은 Oracle DB에 저장돼요. 다른 기기의 변경은 최대 15초 간격 또는 화면으로 돌아올 때 반영돼요. 즐겨찾기는 이 브라우저에 저장돼요',
      '‘예시’ 표시 모임은 시연용이에요(장소·종목 조합은 실제 데이터). 초대 전용 예시 모임 코드: 482915':'목록에는 회원이 실제로 만든 모임만 표시해요. 초대 전용 모임은 참여 코드로 찾아볼 수 있어요',
      '이 브라우저의 모임·일정·즐겨찾기를 지울까요? DB 회원정보는 유지됩니다.':'이 브라우저의 화면 설정과 즐겨찾기를 초기화할까요? DB에 저장한 회원·모임·일정은 유지됩니다.',
      '시연 데이터 초기화':'화면 설정 초기화',
    }
    for old,new in swaps.items():
        if old not in html:raise ValueError('Cannot find activity binding: '+old[:90])
        html=html.replace(old,new)
    reset=r'V\.resetAll = function \(\) \{.*?\n    \};'
    html,n=re.subn(reset,"""V.resetAll = function () {
      self.save({favs:[],confirmReset:false,prefs:{region:'전주시',withWho:'any',intensity:'any',setting:'any'},cond:{weather:'clear',air:'normal',slot:'now',mins:60}});
    };""",html,count=1,flags=re.S)
    if n!=1:raise ValueError('Cannot find view reset handler')
    return html
