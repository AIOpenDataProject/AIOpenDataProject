const test=require('node:test'),assert=require('node:assert/strict');
require('./main-logic.js');const L=global.V2MainLogic;
const names={RUNNING:'러닝',GOLF:'골프',PARK_GOLF:'파크골프',SWIMMING:'수영',CYCLING:'자전거',BASKETBALL:'농구'};
test('Main natural query applies sport/free/parking/radius',()=>{
 const p=L.parse('전주 근처 무료 러닝 주차할 곳 찾아줘',names,['전주시','군산시']);
 assert.equal(p.sport,'RUNNING');assert.equal(p.muni,'전주시');assert.equal(p.filters.fee,'FREE');assert.equal(p.filters.parking,true);assert.equal(p.filters.maxDist,5);assert.equal(p.query,'');
});
test('Long sport aliases win over their substrings',()=>assert.equal(L.parse('파크골프 추천',names,[]).sport,'PARK_GOLF'));
test('Literal facility query is preserved',()=>assert.equal(L.parse('덕진공원',names,['전주시']).query,'덕진공원'));
test('Weather wording becomes an indoor filter without simulating a forecast',()=>assert.equal(L.parse('비 오는데 실내 수영할 곳',names,[]).io,'in'));
test('Time and travel options are parsed',()=>{
 const p=L.parse('내일 차로 갈만한 농구장 10km 이내',names,[]);assert.equal(p.slot,'tmrAM');assert.equal(p.filters.mode,'CAR');assert.equal(p.filters.maxDist,10);
});
const mixed={lat:35.82,lng:127.1,parkingN:1,toiletN:0,facs:[{indoor:'Y',fee:'PAID',sports:[['RUNNING']]},{indoor:'N',fee:'FREE',sports:[['RUNNING']]}]};
test('Fee and indoor conditions must match the same facility',()=>assert.equal(L.matches(mixed,{fee:'FREE'},{io:'in'},[35.82,127.1]),false));
test('Sport must match the facility providing the requested features',()=>{
 const s=structuredClone(mixed);s.facs[0].sports=[['SWIMMING']];assert.equal(L.matches(s,{fee:'PAID'},{sport:'RUNNING'},[35.82,127.1]),false);
});
test('Nearby convenience filters use available data',()=>{
 assert.equal(L.matches(mixed,{parking:true},{},[35.82,127.1]),true);assert.equal(L.matches(mixed,{toilet:true},{},[35.82,127.1]),false);
});
test('Distance and bounds filters narrow the same places as the map',()=>{
 assert.equal(L.matches(mixed,{maxDist:5},{},[37.5,127.1]),false);
 assert.equal(L.matches(mixed,{},{},null,{south:36,north:37,west:126,east:128}),false);
});
test('Route candidates are free and outdoors',()=>{
 const r={...mixed,isRoute:true};assert.equal(L.matches(r,{fee:'PAID'},{},null),false);assert.equal(L.matches(r,{}, {io:'in'},null),false);
});
test('Travel estimates use the server detour factor and speeds',()=>{
 assert.equal(L.travel(4,'WALK'),78);assert.equal(L.travel(4,'CAR'),10);assert.equal(L.distance(35,127,35,127),0);
});
test('Directions only include an origin for a user-selected GPS base',()=>{
 const s={name:'시설,이름',lat:35,lng:127};assert.match(L.directions(s,null),/\/link\/to\//);assert.match(L.directions(s,{gps:true,lat:36,lng:128}),/\/from\//);
});
