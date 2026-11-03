// Framework-independent behavior carried over from frontend/src/lib/logic.js.
(function(global){
  const aliases={RUNNING:['러닝','런닝','달리','뛰','조깅','산책'],BASKETBALL:['농구'],FITNESS:['헬스','웨이트','근력','짐'],CYCLING:['자전거','사이클','라이딩'],SOCCER:['축구'],FUTSAL:['풋살'],TENNIS:['테니스'],SOFT_TENNIS:['정구','소프트테니스'],BADMINTON:['배드민턴'],SWIMMING:['수영'],BASEBALL:['야구'],VOLLEYBALL:['배구'],JOKGU:['족구'],GATEBALL:['게이트볼'],GOLF:['골프'],PARK_GOLF:['파크골프'],GROUND_GOLF:['그라운드골프'],ATHLETICS:['육상','트랙'],INLINE_SKATING:['인라인','스케이트'],ICE_SPORTS:['빙상','아이스','스케이트장'],CLIMBING:['클라이밍','암벽','등반'],TRADITIONAL_ARCHERY:['국궁','활쏘기','양궁'],LAWN_BOWLS:['론볼'],HORSE_RIDING:['승마'],SSIREUM:['씨름']};
  function defaults(){return {fee:'ALL',parking:false,toilet:false,maxDist:30,mode:'WALK'};}
  function distance(a,b,c,d){const rad=Math.PI/180,x=(c-a)*rad,y=(d-b)*rad;return 6371*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(x/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin(y/2)**2)));}
  function parse(q,names,munis){
    q=String(q || '').trim();const filters=defaults(),words=[];
    Object.keys(names).forEach(code=>[names[code],...(aliases[code] || [])].forEach(word=>{if(word)words.push({word,code});}));
    words.sort((a,b)=>b.word.length-a.word.length);
    const sport=words.find(x=>q.includes(x.word)),muni=munis.find(m=>q.includes(m) || q.includes(m.slice(0,2)));
    let io='all',slot='now';
    if(/실내|비 ?오|우천|장마/.test(q))io='in';
    if(/야외|바깥|실외/.test(q))io='out';
    if(/무료|공짜/.test(q))filters.fee='FREE';else if(/유료/.test(q))filters.fee='PAID';
    filters.parking=/주차/.test(q);filters.toilet=/화장실/.test(q);
    if(/가까|근처|주변/.test(q))filters.maxDist=5;
    const km=q.match(/(\d+(?:\.\d+)?)\s*(?:km|키로|킬로)/i);if(km)filters.maxDist=Math.max(1,Math.min(30,Number(km[1])));
    if(/내일/.test(q))slot='tmrAM';else if(/저녁|야간|밤|퇴근/.test(q))slot='evening';else if(/아침|오전/.test(q))slot='tmrAM';
    if(/자동차|차로/.test(q))filters.mode='CAR';else if(/자전거로/.test(q))filters.mode='BIKE';
    const natural=/찾|추천|가능|가까|근처|주변|무료|공짜|주차|화장실|비 ?오|오늘|내일|저녁|야간|밤|퇴근|아침|오전|어디|할 ?만|곳|이내/.test(q) || words.some(x=>q===x.word) || !!(sport && muni);
    return {sport:sport?sport.code:'',muni:muni || '',filters,io,slot,query:natural?'':q,natural};
  }
  function matches(s,filters,ex,center,bounds){
    filters=Object.assign(defaults(),filters);ex=ex || {};
    if(filters.parking && !(s.parkingN>0))return false;
    if(filters.toilet && !(s.toiletN>0))return false;
    if(center && filters.maxDist<30 && distance(center[0],center[1],s.lat,s.lng)>filters.maxDist)return false;
    if(bounds && !(s.lat>=bounds.south && s.lat<=bounds.north && s.lng>=bounds.west && s.lng<=bounds.east))return false;
    if(s.isRoute)return (!ex.sport || ex.sport==='CYCLING') && ex.io!=='in' && filters.fee!=='PAID';
    return (s.facs || []).some(f=>(!ex.sport || f.sports.some(x=>x[0]===ex.sport)) &&
      (ex.io!=='in' || f.indoor==='Y') && (ex.io!=='out' || f.indoor!=='Y') && (filters.fee==='ALL' || f.fee===filters.fee));
  }
  function travel(km,mode){const speed={WALK:4,BIKE:15,CAR:30}[mode] || 4;return Math.max(0,Math.round(km*1.3/speed*60));}
  function directions(s,base){
    const lat=s.isRoute?s.points[0][1]:s.lat,lng=s.isRoute?s.points[0][2]:s.lng;
    const name=encodeURIComponent(String(s.name).replace(/,/g,' '));
    const to=name+','+lat+','+lng;
    return base && base.gps?'https://map.kakao.com/link/from/'+encodeURIComponent('내 위치')+','+base.lat+','+base.lng+'/to/'+to:'https://map.kakao.com/link/to/'+to;
  }
  global.V2MainLogic={defaults,distance,parse,matches,travel,directions};
})(globalThis);
