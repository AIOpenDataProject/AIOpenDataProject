// Kakao SDK/overlays/polyline behavior ported from frontend/src/lib/kakao.js.
// The caller must explicitly enable external APIs. No provider requests occur otherwise.
(function(global){
  let sdkPromise=null,script=null;
  function loadSdk(key){
    if(global.kakao?.maps?.Map)return Promise.resolve();
    if(sdkPromise)return sdkPromise;
    sdkPromise=new Promise((resolve,reject)=>{
      const fail=()=>reject(new Error('지도를 불러오지 못했어요. JavaScript 키와 '+location.origin+' 도메인 등록을 확인해 주세요.'));
      script=document.createElement('script');script.src='https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey='+encodeURIComponent(key);
      const timeout=setTimeout(fail,12000);
      script.onerror=()=>{clearTimeout(timeout);fail();};
      script.onload=()=>{if(!global.kakao?.maps?.load){clearTimeout(timeout);fail();return;}global.kakao.maps.load(()=>{clearTimeout(timeout);resolve();});};
      document.head.appendChild(script);
    });return sdkPromise;
  }
  function reset(){sdkPromise=null;if(script){script.remove();script=null;}}
  function point(lat,lng){return new global.kakao.maps.LatLng(lat,lng);}
  class Controller {
    constructor(el,options){
      this.el=el;this.overlays=[];this.options=options;this.lastFit='';this.selected='';
      this.map=new global.kakao.maps.Map(el,{center:point(options.center[0],options.center[1]),level:8});
      this.map.addControl(new global.kakao.maps.ZoomControl(),global.kakao.maps.ControlPosition.RIGHT);
      this.onDrag=()=>this.options.moved?.();global.kakao.maps.event.addListener(this.map,'dragstart',this.onDrag);
      this.observer=global.ResizeObserver?new ResizeObserver(()=>this.map.relayout()):null;this.observer?.observe(el);
    }
    update(items,options){
      this.options=options;this.overlays.forEach(o=>o.setMap(null));this.overlays=[];
      const bounds=new global.kakao.maps.LatLngBounds();
      for(const s of items){
        const button=document.createElement('button');button.type='button';button.className='live-marker'+(s.id===options.selected?' selected':'');
        button.setAttribute('aria-label',s.name+' 선택');button.title=s.name;
        const icon=document.createElement('img');icon.src=s.icon || '';icon.alt='';button.appendChild(icon);
        const label=document.createElement('span');label.textContent=s.name;button.appendChild(label);
        button.onclick=e=>{e.stopPropagation();this.options.select?.(s.id);};
        const position=point(s.lat,s.lng);bounds.extend(position);
        const overlay=new global.kakao.maps.CustomOverlay({position,content:button,yAnchor:1,zIndex:s.id===options.selected?100:10,clickable:true});
        overlay.setMap(this.map);this.overlays.push(overlay);
      }
      if(this.base)this.base.setMap(null);
      const dot=document.createElement('div');dot.className='live-base';dot.title=options.baseLabel || '기준 위치';
      this.base=new global.kakao.maps.CustomOverlay({position:point(...options.center),content:dot,zIndex:50});this.base.setMap(this.map);
      if(this.route)this.route.setMap(null);
      if(options.route?.length){
        const path=options.route.map(p=>{const pt=point(p[1],p[2]);bounds.extend(pt);return pt;});
        this.route=new global.kakao.maps.Polyline({path,strokeWeight:4,strokeColor:'#0F6E7E',strokeOpacity:.9,strokeStyle:'dash'});this.route.setMap(this.map);
      }
      if(this.lastFit!==options.fitKey){
        this.lastFit=options.fitKey;this.map.relayout();
        if(items.length || options.route?.length)this.map.setBounds(bounds,45,30,45,30);
        else this.map.setCenter(point(...options.center));
      }
      if(options.selected!==this.selected){this.selected=options.selected;const s=items.find(s=>s.id===options.selected);if(s && !options.route?.length){this.map.setLevel(5);this.map.panTo(point(s.lat,s.lng));}}
    }
    bounds(){const b=this.map.getBounds(),sw=b.getSouthWest(),ne=b.getNorthEast();return {south:sw.getLat(),west:sw.getLng(),north:ne.getLat(),east:ne.getLng()};}
    destroy(){global.kakao.maps.event.removeListener(this.map,'dragstart',this.onDrag);this.observer?.disconnect();this.overlays.forEach(o=>o.setMap(null));this.base?.setMap(null);this.route?.setMap(null);}
  }
  global.V2MapAdapter={loadSdk,reset,Controller};
})(globalThis);
