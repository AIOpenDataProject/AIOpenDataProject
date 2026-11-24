import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PINS, validPoint, cleanPins, upsertPin, amenitiesFrom } from './logic.js';
import { createPinRepository } from './pinStore.js';
import { getCurrentPoint } from './useCurrentLocation.js';
import { weatherAt } from './useLocationRecommendations.js';
const point = { lat: 35.8203, lng: 127.1088, name: '내 장소', memo: '동쪽 입구' };
const memory = () => { const rows=new Map();return{getItem:k=>rows.get(k)||null,setItem:(k,v)=>rows.set(k,v)}; };
test('유효한 숫자 좌표만 저장한다',()=>{
 assert.equal(validPoint({lat:0,lng:0}),true);
 for(const value of [{lat:null,lng:127},{lat:'35',lng:127},{lat:NaN,lng:127},{lat:91,lng:127},{lat:35,lng:181}])assert.equal(validPoint(value),false);
 assert.throws(()=>upsertPin([], {...point, lat:null}));
});
test('저장한 위치는 사용자별로 분리하고 재조회 후 유지한다',()=>{
 const storage=memory(),repo=createPinRepository(storage);
 repo.save('member',point);assert.equal(repo.list('member').length,1);assert.deepEqual(repo.list('guest'),[]);
 assert.equal(createPinRepository(storage).list('member')[0].memo,'동쪽 입구');
 assert.throws(()=>repo.list(''));
});
test('동일 위치는 중복 없이 수정하고 삭제한다',()=>{
 const repo=createPinRepository(memory());const first=repo.save('a',point)[0];
 const next=repo.save('a',{...point,name:'수정 이름'});assert.equal(next.length,1);assert.equal(next[0].id,first.id);
 assert.equal(repo.remove('a',first.id).length,0);
});
test('손상된 저장 데이터는 안전하게 무시한다',()=>{
 assert.equal(cleanPins([{...point,id:'a'},{...point,id:'a'},{...point,id:'b',lat:null}]).length,1);
 assert.deepEqual(createPinRepository({getItem:()=>'{broken'}).list('a'),[]);
});
test('저장 한도와 공간 부족을 성공으로 처리하지 않는다',()=>{
 const rows=Array.from({length:MAX_PINS},(_,i)=>({...point,id:'p'+i,lat:30+i/1000}));
 assert.throws(()=>upsertPin(rows,point),/100개/);
 assert.throws(()=>createPinRepository({getItem:()=>null,setItem(){throw Error('quota');}}).save('a',point),/quota/);
 assert.throws(()=>upsertPin([],{...point,name:' '}));
});
test('편의시설은 실제 응답 좌표만 사용한다',()=>{
 const data=amenitiesFrom({nearby_parking:[{parking_id:'p',lat:35,lng:127,distance_m:21},{parking_id:'missing'}],nearby_toilets:[{toilet_id:'t',lat:35.1,lng:127.1}]});
 assert.equal(data.parking.length,1);assert.equal(data.toilet.length,1);assert.equal(data.parking[0].distance,21);
});
test('현재 위치는 새로운 GPS 좌표를 요청한다',async()=>{
 let options;const geo={getCurrentPosition(ok,fail,opts){options=opts;ok({coords:{latitude:35.9,longitude:127.2}});}};
 assert.deepEqual(await getCurrentPoint(geo),{lat:35.9,lng:127.2,label:'현재 위치'});assert.equal(options.maximumAge,0);
});
test('위치 거부·미지원·잘못된 좌표는 오류로 처리한다',async()=>{
 await assert.rejects(getCurrentPoint(null));
 await assert.rejects(getCurrentPoint({getCurrentPosition(ok,fail){fail(Error('denied'));}}));
 await assert.rejects(getCurrentPoint({getCurrentPosition(ok){ok({coords:{latitude:NaN,longitude:0}});}}));
});
test('모든 시간대 예보는 같은 위치를 사용하고 실패를 표시한다',async()=>{
 const calls=[];const result=await weatherAt(point,{weather:async p=>{calls.push(p);if(calls.length===2)throw Error('unavailable');return{available:true,temp_c:10};}});
 assert.equal(calls.length,3);assert.ok(calls.every(p=>p.lat===point.lat&&p.lng===point.lng));assert.equal(Object.values(result).filter(v=>!v.available).length,1);
});
