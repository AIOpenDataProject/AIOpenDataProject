// Main's location, filters, search, server recommendations, map, and weather flow in V2.
class MainFeatures {
  initMainFeatures() {
    this.setState({mainFilters:V2MainLogic.defaults(),mainBase:null,mainBounds:null,mainMoved:false,mainSheet:'',mainMapReady:false,mainRouteReady:false,mainMapError:'',mainParsed:'',mainWeather:{},mainConfig:{external_apis_enabled:false},mainRec:{items:[],loading:true},mainLocationQuery:''});
    fetch('/api/config').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(c=>this.setState({mainConfig:c})).catch(()=>this.setState({mainMapError:'지도 설정을 불러오지 못했어요.'}));
  }
  componentDidUpdate() {
    if(!this.state.ready || !this.state.me){this.disposeMainMaps();return;}
    if(this._mainUser!==this.state.me){
      this._mainUser=this.state.me;let saved=null;
      try{saved=JSON.parse(sessionStorage.getItem('v2.main.base.'+this.state.me) || 'null');}catch(e){}
      if(saved && !(Number.isFinite(saved.lat) && Number.isFinite(saved.lng) && Math.abs(saved.lat)<=90 && Math.abs(saved.lng)<=180 && typeof saved.label==='string'))saved=null;
      if(JSON.stringify(saved)!==JSON.stringify(this.state.mainBase || null)){this.setState({mainBase:saved});return;}
    }
    const center=this.center() || [35.8203,127.1088],f=this.state.mainFilters || V2MainLogic.defaults();
    const key=JSON.stringify([center[0],center[1],f.mode,this.state.cond.slot]);
    if(this._mainRequestKey!==key){this._mainRequestKey=key;this.loadMainServices(key);}
    this.syncMainMaps();
  }
  disposeMainMaps() {
    for(const key of ['_mainMap','_routeMap'])if(this[key]){this[key].destroy();this[key]=null;}
  }
  center() {
    const b=this.state.mainBase;return b?[b.lat,b.lng]:(this.D.centers[this.state.prefs.region] || [35.8203,127.1088]);
  }
  slotDate(slot) {
    const d=new Date();
    if(slot==='evening'){d.setHours(19,0,0,0);if(d<=new Date())d.setDate(d.getDate()+1);}
    else if(slot==='tmrAM'){d.setDate(d.getDate()+1);d.setHours(7,0,0,0);}
    else if(slot==='weekend'){const add=(6-d.getDay()+7)%7;d.setDate(d.getDate()+add);d.setHours(10,0,0,0);if(d<=new Date())d.setDate(d.getDate()+7);}
    return d;
  }
  mainAt(slot) {
    if(!slot || slot==='now')return '';
    const d=this.slotDate(slot);return this.ymd(d)+'T'+String(d.getHours()).padStart(2,'0')+':00:00+09:00';
  }
  async mainGet(path,params) {
    const q=new URLSearchParams();Object.entries(params || {}).forEach(([k,v])=>{if(v!=='' && v!=null)q.set(k,v);});
    const res=await fetch(path+'?'+q,{cache:'no-store'}),body=await res.json();if(!res.ok)throw new Error(body.error?.message || '서버 조회에 실패했어요.');return body;
  }
  async loadMainServices(key) {
    const me=this.state.me,c=this.center(),mode=(this.state.mainFilters || {}).mode || 'WALK';
    this.setState({mainRec:Object.assign({},this.state.mainRec,{loading:true,error:''})});
    const slots=['now','evening','tmrAM'];
    const params={lat:c[0],lng:c[1],mode,at:this.mainAt(this.state.cond.slot),limit:5000};
    const weatherPromise=Promise.all(slots.map(slot=>this.mainGet('/api/weather',{lat:c[0],lng:c[1],at:this.mainAt(slot)}).catch(()=>({available:false,reason:'FETCH_FAILED'}))));
    try{
      const data=await this.mainGet('/api/recommendations',params);
      if(this._mainRequestKey===key && this.state.me===me)this.setState({mainRec:Object.assign({},data,{loading:false})});
    }catch(e){if(this._mainRequestKey===key && this.state.me===me)this.setState({mainRec:{items:[],loading:false,error:e.message}});}
    const forecast=await weatherPromise;
    if(this._mainRequestKey===key && this.state.me===me)this.setState({mainWeather:Object.fromEntries(slots.map((s,i)=>[s,forecast[i]]))});
  }
  mainFilter(patch) {
    this.setState({mainFilters:Object.assign(V2MainLogic.defaults(),this.state.mainFilters,patch),mainParsed:'',ex:Object.assign({},this.state.ex,{limit:20,sel:''})});
  }
  resetMainFilters() {
    this.setState({mainFilters:V2MainLogic.defaults(),mainBounds:null,mainMoved:false,mainParsed:'',ex:Object.assign({},this.state.ex,{q:'',sport:'',io:'all',all:false,sel:'',limit:20})});
  }
  matchesMain(s) {
    return V2MainLogic.matches(s,this.state.mainFilters,this.state.ex,this.center(),this.state.tab==='map'?this.state.mainBounds:null);
  }
  setMainBase(base) {
    try{const key='v2.main.base.'+this.state.me;if(base)sessionStorage.setItem(key,JSON.stringify(base));else sessionStorage.removeItem(key);}catch(e){}
    this.setState({mainBase:base,mainBounds:null,mainMoved:false});
  }
  clearMainSessionBase() {
    try{sessionStorage.removeItem('v2.main.base.'+this.state.me);}catch(e){}
    this._mainUser='';
  }
  async askMainLocation() {
    if(!navigator.geolocation){this.say('현재 위치를 지원하지 않아 지역 중심을 사용해요.');return;}
    const me=this.state.me;this.say('현재 위치를 확인하고 있어요');
    navigator.geolocation.getCurrentPosition(pos=>{
      if(this.state.me!==me)return;
      this.setMainBase({lat:pos.coords.latitude,lng:pos.coords.longitude,label:'현재 위치',gps:true});
      this.setState({mainSheet:'',prefs:Object.assign({},this.state.prefs,{region:'전북 전체'})});
      this.say('현재 위치를 기준으로 조회했어요');
    },()=>this.say('위치를 가져오지 못했어요. 지역 또는 시설을 기준 위치로 선택해 주세요.'),{enableHighAccuracy:true,timeout:8000,maximumAge:60000});
  }
  searchMain(text,keepMap) {
    const q=String(text || '').trim(),parsed=V2MainLogic.parse(q,this.D.name,this.D.munis);
    const prefs=Object.assign({},this.state.prefs);if(parsed.muni)prefs.region=parsed.muni;
    const f=parsed.natural?parsed.filters:(this.state.mainFilters || V2MainLogic.defaults());
    const ex=Object.assign({},this.state.ex,{q:parsed.query,sport:parsed.sport || '',io:parsed.io,sel:'',limit:20});
    const labels=[parsed.sport?this.D.name[parsed.sport]:'전체 종목',parsed.filters.fee==='FREE'?'무료':'',parsed.filters.parking?'주차':'',parsed.filters.toilet?'화장실':'',parsed.io==='in'?'실내':'',parsed.muni,parsed.filters.maxDist<30?parsed.filters.maxDist+'km 이내':''].filter(Boolean);
    this.setState({prefs,mainFilters:f,mainBounds:null,mainMoved:false,mainParsed:parsed.natural?labels.join(' · '):'',cond:Object.assign({},this.state.cond,{slot:parsed.natural?parsed.slot:this.state.cond.slot}),tab:keepMap?'map':'places',sub:'',ex,detail:'',route:'',group:'',sheet:''});
  }
  goPlaces(code,q) {
    if(q){this.searchMain(q,false);return;}
    this.setState({tab:'places',sub:'',detail:'',route:'',group:'',sheet:'',mainParsed:'',ex:Object.assign({},this.state.ex,{sport:code || '',q:'',limit:20,sel:''})});
  }
  showOnMap(id) {
    const s=this.D.byId[id];if(!s)return;
    this.setState({tab:'map',sub:'',detail:'',route:'',group:'',mainBounds:null,mainMoved:false,mainRoute:s.isRoute?id:'',mainFilters:Object.assign(V2MainLogic.defaults(),{mode:(this.state.mainFilters || {}).mode || 'WALK'}),prefs:Object.assign({},this.state.prefs,{region:s.muni}),ex:Object.assign({},this.state.ex,{q:'',sport:s.isRoute?'CYCLING':'',io:'all',all:true,sel:id,limit:20})});
  }
  mainCandidates(s,code) {
    if(this.state.mainRec?.loading || this.state.mainRec?.error)return [];
    const f=this.state.mainFilters || V2MainLogic.defaults(),ex=this.state.ex;
    return (this.state.mainRec?.items || []).filter(it=>{
      const id=it.kind==='ROUTE'?'R'+it.route_id:this.D.facSite[it.place_id];
      if(id!==s.id || (code && it.sport_code!==code))return false;
      return (f.fee==='ALL' || it.fee_type===f.fee) && (ex.io!=='in' || it.is_indoor) && (ex.io!=='out' || !it.is_indoor);
    });
  }
  siteCard(s,cen,gCount) {
    const route=!!s.isRoute,dist=cen?this.km(cen[0],cen[1],s.lat,s.lng):null,fav=this.state.favs.includes(s.id),gn=(gCount || {})[s.id] || 0;
    const candidates=this.mainCandidates(s,this.state.ex.sport),best=candidates[0];
    return {id:s.id,name:s.name,kind:route?'자전거 추천코스':s.kindLabel,muni:s.muni,icon:route?this.K().IC.bike:s.icon,tint:route?this.K().TINT.bike:s.tint,
      sports:route?'자전거':(s.codes.length?s.codes.slice(0,3).map(c=>this.D.name[c]).join(' · '):'종목 정보 없음'),
      dist:dist!=null?this.fmtDist(dist):s.muni,io:route?'실외':this.ioTxt(s),hasGroups:gn>0,groupsLabel:'모집 중인 모임 '+gn+'개',
      scoreText:best?'추천 '+best.score.total+'점 · 약 '+best.travel_min_est+'분':(dist!=null?'예상 이동 '+V2MainLogic.travel(dist,(this.state.mainFilters || {}).mode)+'분':''),
      favFill:fav?'#F26B4A':'none',favLabel:fav?'즐겨찾기에서 빼기':'즐겨찾기에 담기',favPressed:fav?'true':'false',fav:()=>this.toggleFav(s.id),go:()=>this.openDetail(s.id)};
  }
  recommend() {
    const data=this.state.mainRec;if(!data || data.loading || data.error)return [];
    const pools={},K=this.K(),D=this.D,p=this.state.prefs,likes=this.myLikes();
    for(const it of data.items || []){
      const id=it.kind==='ROUTE'?'R'+it.route_id:D.facSite[it.place_id],s=D.byId[id];if(!s || !this.matchesMain(s))continue;
      if(p.region!=='전북 전체' && s.muni!==p.region)continue;
      if(it.open_status==='CLOSED')continue;
      if(p.setting==='indoor' && !it.is_indoor)continue;if(p.setting==='outdoor' && it.is_indoor)continue;
      const code=it.sport_code;if(!K.META[code])continue;
      const list=pools[code] || (pools[code]=[]);if(!list.some(x=>x.s.id===id))list.push({s,it});
    }
    const groups=Object.entries(pools).map(([code,items])=>{
      const meta=K.META[code],liked=likes.includes(code),social=p.withWho==='group' && meta[1]!=='solo' || p.withWho==='solo' && meta[1]==='solo';
      const intensity={low:1,mid:2,high:3}[p.intensity];
      const intensityBonus=intensity && intensity===meta[2]?2:0;
      const durationBonus=this.state.cond.mins===30 && meta[1]==='solo' || this.state.cond.mins===90 && meta[1]==='team'?2:0;
      return {code,items,liked,rank:items[0].it.score.total+(liked?8:0)+(social?3:0)+intensityBonus+durationBonus};
    }).sort((a,b)=>b.rank-a.rank);
    return groups.slice(0,3).map((g,i)=>{
      const it=g.items[0].it,code=g.code,m=K.META[code],gn=(this.state.groups || []).filter(x=>x.sport===code && this.visible(x,this.state.me) && this.gStatus(x,new Date())==='RECRUITING').length;
      return {code,name:D.name[code],icon:K.IC[m[0]],tint:K.TINT[m[0]],rankLabel:(i+1)+'순위 추천 · 서버 '+it.score.total+'점',rankC:'#0F6E7E',
        meta:(g.liked?'관심 종목 · ':'')+((this.state.mainFilters || {}).mode==='CAR'?'자동차':(this.state.mainFilters || {}).mode==='BIKE'?'자전거':'도보')+' 이동 기준',
        whyText:it.reasons.join(' · ')+(data.weather_used?'':' · 날씨 점수 제외'),count:g.items.length,groupsLabel:gn?'모집 중 모임 '+gn:'모임 찾기',
        places:g.items.slice(0,2).map(x=>({name:x.s.name,open:x.it.open_status==='OPEN'?'운영 중':x.it.open_status==='CLOSED'?'운영시간 아님':'운영시간 확인 필요',openColor:x.it.open_status==='OPEN'?'#1F7A4D':'#7C8691',go:()=>this.openDetail(x.s.id)})),
        more:()=>this.goPlaces(code),groups:()=>this.goGroups(code)};
    });
  }
  async syncMainMaps() {
    const cfg=this.state.mainConfig || {};if(!cfg.external_apis_enabled || !cfg.kakao_js_key)return;
    if(!this._mainLoadingNodes)this._mainLoadingNodes=new WeakSet();
    if(!this._mainFailedNodes)this._mainFailedNodes=new WeakSet();
    const el=document.getElementById('v2-live-map'),routeEl=document.getElementById('v2-route-map');
    if(!el && this._mainMap){this._mainMap.destroy();this._mainMap=null;}
    if(!routeEl && this._routeMap){this._routeMap.destroy();this._routeMap=null;}
    for(const [node,key,ready] of [[el,'_mainMap','mainMapReady'],[routeEl,'_routeMap','mainRouteReady']]){
      if(!node || this._mainLoadingNodes.has(node) || this._mainFailedNodes.has(node))continue;
      if(!this[key] || this[key].el!==node){
        this._mainLoadingNodes.add(node);
        try{await V2MapAdapter.loadSdk(cfg.kakao_js_key);if(!node.isConnected)return;this[key]?.destroy();this[key]=new V2MapAdapter.Controller(node,{center:this.center()});this.setState({[ready]:true,mainMapError:''});}
        catch(e){this._mainFailedNodes.add(node);this.setState({mainMapError:e.message,[ready]:false});}
        finally{this._mainLoadingNodes.delete(node);}
      }
      if(!this[key])continue;
      const route=key==='_routeMap'?this.D.byId[this.state.route]:this.D.byId[this.state.mainRoute];
      const center=this.center(),items=key==='_routeMap'?[]:(this._mainVisibleSites || []);
      const signature=JSON.stringify([items.map(s=>s.id),this.state.ex.sel,route?.id,center]);
      if(this[key].signature===signature)continue;this[key].signature=signature;
      this[key].update(items,{center,baseLabel:this.state.mainBase?.label || this.state.prefs.region+' 중심',selected:key==='_routeMap'?'':this.state.ex.sel,route:route?.points,
        fitKey:JSON.stringify([this.state.prefs.region,center,route?.id]),select:id=>{const s=this.D.byId[id];if(s?.isRoute)this.showOnMap(id);else this.setEx({sel:id});},moved:()=>this.setState({mainMoved:true})});
    }
  }
  renderVals() {
    const V=this.renderBaseVals(),st=this.state,f=st.mainFilters || V2MainLogic.defaults(),base=st.mainBase,center=this.center();
    V.showMainTools=V.showMain && (V.isHome || V.isMap || V.isPlaces || V.subRec);
    V.mainBaseLabel=base?base.label:(st.prefs.region==='전북 전체'?'전북특별자치도청':st.prefs.region+' 중심');
    V.mainFilterLabel='필터'+((f.fee!=='ALL')+f.parking+f.toilet+(f.maxDist<30)+(f.mode!=='WALK')?' · '+((f.fee!=='ALL')+f.parking+f.toilet+(f.maxDist<30)+(f.mode!=='WALK')):'');
    V.mainParsed=st.mainParsed || '';V.hasMainParsed=!!V.mainParsed;V.mainLoading=!!st.mainRec?.loading;V.mainError=st.mainRec?.error || '';V.hasMainError=!!V.mainError;
    V.mainOpenFilters=()=>this.setState({mainSheet:'filters'});V.mainOpenLocation=()=>this.setState({mainSheet:'location',mainLocationQuery:''});V.mainOpenWeather=()=>this.setState({mainSheet:'weather'});V.mainClose=()=>this.setState({mainSheet:''});
    V.mainHasSheet=!!st.mainSheet;V.mainIsFilter=st.mainSheet==='filters';V.mainIsLocation=st.mainSheet==='location';V.mainIsWeather=st.mainSheet==='weather';
    V.mainTitle={filters:'검색 필터',location:'기준 위치',weather:'날씨 예보'}[st.mainSheet] || '';
    V.mainReset=()=>this.resetMainFilters();V.mainApply=()=>this.setState({mainSheet:''});V.mainLocate=()=>this.askMainLocation();
    const options=(list,current,pick)=>list.map(([id,name])=>({name,cls:id===current?'on':'',pressed:id===current?'true':'false',pick:()=>pick(id)}));
    V.mainFees=options([['ALL','전체'],['FREE','무료'],['PAID','유료']],f.fee,fee=>this.mainFilter({fee}));
    V.mainModes=options([['WALK','도보'],['BIKE','자전거'],['CAR','자동차']],f.mode,mode=>this.mainFilter({mode}));
    V.mainNeeds=[{name:'주차장',cls:f.parking?'on':'',pick:()=>this.mainFilter({parking:!f.parking})},{name:'화장실',cls:f.toilet?'on':'',pick:()=>this.mainFilter({toilet:!f.toilet})}];
    V.mainDistance=f.maxDist;V.mainDistanceLabel=f.maxDist<30?f.maxDist+'km 이내':'제한 없음';V.mainDistanceChange=e=>this.mainFilter({maxDist:Number(e.target.value)});
    V.mainIOS=options([['all','전체'],['in','실내'],['out','실외']],st.ex.io,io=>this.setEx({io,sel:''}));
    V.mainLocationQuery=st.mainLocationQuery || '';V.mainLocationInput=e=>this.setState({mainLocationQuery:e.target.value});
    const query=V.mainLocationQuery.trim().toLowerCase();
    V.mainLocationResults=this.D.sites.filter(s=>!query || s.search.includes(query)).slice(0,8).map(s=>({name:s.name,address:s.road || s.parcel,pick:()=>{this.setMainBase({lat:s.lat,lng:s.lng,label:s.name,gps:false});this.setState({mainSheet:'',prefs:Object.assign({},st.prefs,{region:s.muni})});}}));
    V.mainResetLocation=()=>{this.setMainBase(null);this.setState({mainSheet:''});};
    V.mainSearchEnter=e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();this.searchMain(st.ex.q,st.tab==='map');}};
    V.mainMapReady=!!(st.mainMapReady && this._mainMap?.el.isConnected);V.mainMiniMap=!V.mainMapReady;V.mainRouteReady=!!(st.mainRouteReady && this._routeMap?.el.isConnected);V.mainMiniRoute=!V.mainRouteReady;
    V.mainLiveDisplay=(st.mainConfig || {}).external_apis_enabled?'block':'none';V.mainRouteDisplay=V.mainLiveDisplay;
    V.mainLiveVisibility=V.mainMapReady?'visible':'hidden';V.mainRouteVisibility=V.mainRouteReady?'visible':'hidden';
    V.mainMapMessage=st.mainMapError || (V.mainMapReady?'카카오맵 · 시설 위치':((st.mainConfig || {}).external_apis_enabled?'지도 준비 중':'지도 API 연결 대기 · 좌표 지도'));
    V.mainCanRetryMap=!!st.mainMapError;V.mainRetryMap=()=>{this._mainFailedNodes=new WeakSet();V2MapAdapter.reset();this.setState({mainMapError:''});this.syncMainMaps();};
    V.mainResearch=()=>{if(this._mainMap)this.setState({mainBounds:this._mainMap.bounds(),mainMoved:false,ex:Object.assign({},st.ex,{sel:'',limit:20})});};V.mainCanResearch=!!(st.mainMapReady && st.mainMoved);
    V.mainRetry=()=>{this._mainRequestKey='';this.forceUpdate();};
    const weatherLabels={NO_API_KEY:'날씨 키 미설정',DISABLED:'외부 API 연결 대기',OUT_OF_RANGE:'예보 범위 밖',FETCH_FAILED:'예보를 가져오지 못했어요'};
    V.mainWeatherNote=(st.mainConfig || {}).external_apis_enabled?'기상청 예보를 사용해요. 조회 실패나 예보 범위 밖인 경우 날씨 점수를 제외합니다.':'외부 API는 현재 연결 대기 상태예요. API 활성화 후 기상청 예보를 표시하며, 조회 실패 시 날씨 점수를 제외합니다.';
    V.mainWeatherCards=['now','evening','tmrAM'].map(slot=>{const w=st.mainWeather?.[slot],label=this.label(this.K().SLOT,slot);return {label,available:!!w?.available,text:w?.available?Math.round(w.temp_c)+'° · '+(w.precip_type==='없음'?w.sky:w.precip_type):(weatherLabels[w?.reason] || '예보 준비 중'),detail:w?.available?'강수 '+w.pop+'% · 바람 '+w.wind_ms+'m/s · '+w.issued_at.slice(11,13)+'시 발표':'날씨 없이 거리·종목·편의시설 점수로 추천해요',pick:()=>this.setState({cond:Object.assign({},st.cond,{slot}),mainSheet:''})};});
    const weather=st.mainWeather?.[st.cond.slot] || st.mainWeather?.now;V.mainWeatherLabel=weather?.available?Math.round(weather.temp_c)+'° '+(weather.sky || ''):'날씨 · API 대기';
    V.recTeaser='관심 종목 · '+this.label(this.K().SLOT,st.cond.slot)+' · 서버 점수 기준';
    V.recCondLine=V.mainBaseLabel+' · '+this.label(this.K().SLOT,st.cond.slot)+' · '+({WALK:'도보',BIKE:'자전거',CAR:'자동차'}[f.mode])+' · '+(st.mainRec?.weather_used?'날씨 반영':'날씨 점수 제외');
    V.runRec=()=>this.setState({recStage:'result'});V.noRecs=!V.mainLoading && !V.mainError && !V.recs.length;
    const selected=this.D.byId[st.detail] || this.D.byId[st.route],best=selected?this.mainCandidates(selected)[0]:null;
    V.mainHasDetailScore=!!best;V.mainDetailTotal=best?'서버 추천 점수 '+best.score.total+'점':'';
    V.mainScoreParts=best?[['종목 적합성','sport'],['거리·접근성','distance'],['편의시설','amenity'],['날씨','weather']].map(([name,k])=>({name,value:best.score[k]==null?'제외':best.score[k]+' / '+(st.mainRec.score_weights || {})[k]})):[];
    V.mainDetailReasons=best?best.reasons.join(' · '):'';V.mainDirections=selected?V2MainLogic.directions(selected,base):'#';V.mainHasSelected=!!selected;
    V.mainRouteMap=()=>{if(st.route)this.showOnMap(st.route);};V.mainRouteFav=()=>{if(st.route)this.toggleFav(st.route);};V.mainRouteFavLabel=st.favs.includes(st.route)?'즐겨찾기 해제':'즐겨찾기';
    if(V.hasDetail && V.dt.quick)V.dt.quick=V.dt.quick.map(row=>row.k==='거리'?{k:'거리·이동',v:V.mainBaseLabel+'에서 '+this.fmtDist(this.km(center[0],center[1],selected.lat,selected.lng))+(best?' · 약 '+best.travel_min_est+'분':''),c:'#15191E'}:row);
    if(V.hasRoute){const route=this.D.byId[st.route],coords={};route.points.forEach(pt=>{if(!coords[pt[1]+','+pt[2]])coords[pt[1]+','+pt[2]]=null;});const unique=Object.keys(coords),fake=unique.map((key,i)=>({lat:Number(key.split(',')[0]),lng:Number(key.split(',')[1]),id:'x'+i,name:'',muni:''}));const map=this.mapVM(fake,'');unique.forEach((key,i)=>coords[key]=map.markers[i]);V.mainRouteLine=route.points.map(pt=>coords[pt[1]+','+pt[2]].x+','+coords[pt[1]+','+pt[2]].y).join(' ');}
    return V;
  }
}
