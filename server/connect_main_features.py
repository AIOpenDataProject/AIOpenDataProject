"""Attach main's functional flows to the final V2 design without replacing its UI."""
from pathlib import Path
import re
import shutil

ROOT=Path(__file__).resolve().parents[1]


def connect(html):
    src=ROOT/'frontend_v2_src';assets=ROOT/'frontend_v2/assets'
    for name in ['main-logic.js','map-adapter.js','main-features.css']:shutil.copy2(src/name,assets/name)
    html=html.replace('<head>','<head><script src="/v2-assets/main-logic.js"></script><script src="/v2-assets/map-adapter.js"></script><link rel="stylesheet" href="/v2-assets/main-features.css">',1)
    html=html.replace('\n  renderVals() {','\n  renderBaseVals() {',1)
    source=(src/'main-features.js').read_text(encoding='utf-8')
    methods=list(re.finditer(r'\n  (?:async )?(\w+)\([^\n]*\) \{',source));add=[]
    for i,m in enumerate(methods):
        body=source[m.start():methods[i+1].start() if i+1<len(methods) else source.rfind('\n}')]
        pattern=r'\n  (?:async )?'+m[1]+r'\([^\n]*\) \{.*?(?=\n  (?:async )?\w+\()'
        if re.search(pattern,html,re.S):html=re.sub(pattern,lambda _:body+'\n',html,count=1,flags=re.S)
        else:add.append(body)
    html=html.replace('\n  K() {',''.join(add)+'\n  K() {',1)
    def swap(old,new,count=1):
        nonlocal html
        if old not in html:raise ValueError('Main feature injection missing: '+old[:90])
        html=html.replace(old,new,count)
    swap('this.setState(patch);this.load();','this.initMainFeatures();this.setState(patch);this.load();')
    swap('clearInterval(this._activityTimer);','clearInterval(this._activityTimer);this.disposeMainMaps();')
    swap("await this.callAuth('/logout',{});", "await this.callAuth('/logout',{});this.clearMainSessionBase();")
    # Enrich the existing route view model to reuse all place/map/favorite controls.
    swap('d.routes.forEach(function (r) { r.isRoute = true; byId[r.id] = r; });',"""d.routes.forEach(function (r) { r.isRoute=true;r.lat=r.points[0][1];r.lng=r.points[0][2];r.codes=['CYCLING'];r.ci={CYCLING:[]};r.indoor=false;r.outdoor=true;r.feeKey='FREE';r.icon=K.IC.bike;r.tint=K.TINT.bike;r.kind='bike';r.kindLabel='자전거 추천코스';r.facs=[];r.search=(r.name+' '+r.muni+' 자전거').toLowerCase();byId[r.id]=r; });""")
    swap('var list = base.filter(function (s) { return ex.all || s.codes.length; });',"""var list = base.filter(function (s) { return (ex.all || s.codes.length) && self.matchesMain(s); });
    if(V.isMap && ex.sport==='CYCLING')list=list.concat(D.routes.filter(function(r){return (p.region==='전북 전체' || p.region===r.muni) && (!q || r.search.indexOf(q)>=0) && self.matchesMain(r);}));
    self._mainVisibleSites=V.isMap?list:[];""")
    swap("V.plReset = function () { self.setState({ ex: Object.assign({}, self.state.ex, { q: '', sport: '', io: 'all', sel: '', limit: 20 }) }); };","V.plReset = function () { self.resetMainFilters(); };")
    swap('var unknownN = base.length - base.filter(function (s) { return s.codes.length; }).length;', 'var unknownN = base.filter(function(s){return !s.codes.length && self.matchesMain(s);}).length;')
    swap('V.routeCards = D.routes.map(function (r)', 'V.routeCards = D.routes.filter(function(r){return (p.region===\'전북 전체\' || r.muni===p.region) && (!q || r.search.indexOf(q)>=0) && self.matchesMain(r);}).map(function (r)')
    swap("&& D.routes.length > 0;", "&& V.routeCards.length > 0;")
    swap("V.onRegion = function (e) { self.save({ prefs:","V.onRegion = function (e) { self.setMainBase(null);self.save({ prefs:")
    swap('V.condGroups = [\n      condGroup(\'날씨 (직접 선택)\', \'weather\', K.W, 3),\n      condGroup(\'대기질 (직접 선택)\', \'air\', K.AIR.map(function (x) { return [x[0], x[1], \'\']; }), 4),', 'V.condGroups = [')
    swap('날씨·대기질은 API 연결 전이라 직접 골라요.','서버의 종목·거리·편의시설 점수를 사용해요. 외부 API 활성화 전에는 날씨 점수를 제외해요.')
    swap("'날씨·대기질 API와 카카오맵은 아직 연결 전이에요. 조건은 직접 고르고, 지도는 좌표로 그린 간이 지도예요'","'위치·이동수단·필터·문장 검색과 서버 추천을 연결했어요. 외부 API는 현재 비활성화되어 좌표 지도를 표시하고 날씨 점수는 제외해요'")
    swap("filter(function (s) { return s && !s.isRoute; });","filter(function (s) { return !!s; });")
    # Extra controls stay in the same V2 card/sheet language.
    controls=(src/'main-controls.html').read_text(encoding='utf-8')
    swap('<!-- ---------- HOME ---------- -->',controls+'\n<!-- ---------- HOME ---------- -->')
    swap('placeholder="시설 이름, 주소로 검색"','placeholder="시설·주소 또는 무료 러닝 주차처럼 검색"')
    swap('aria-label="지도에서 시설 검색"','aria-label="지도에서 시설 검색" sc-camel-on-key-down="{{ mainSearchEnter }}"')
    # Markers and the current projection remain usable when APIs are disabled.
    start=html.index('<div class="mapbg"',html.index('<!-- ---------- MAP ---------- -->'))
    stop=html.index('\n</div>\n<sc-if value="{{ hasMapSel }}"',start)
    block=html[start:stop]
    first=block.index('>')+1
    block=block[:first]+'<div id="v2-live-map" class="main-map-container" style="display: {{ mainLiveDisplay }}; visibility: {{ mainLiveVisibility }}"></div><sc-if value="{{ mainMiniMap }}">'+block[first:]+'</sc-if>'
    block=block.replace('카카오맵 연동 전 간이 지도','{{ mainMapMessage }}')
    html=html[:start]+block+html[stop:]
    swap('<sc-if value="{{ hasMapSel }}"', '<p class="main-map-status">{{ mainMapMessage }}</p><sc-if value="{{ mainCanRetryMap }}"><button type="button" class="btn btn-t btn-sm" sc-camel-on-click="{{ mainRetryMap }}">지도 다시 불러오기</button></sc-if><sc-if value="{{ mainCanResearch }}"><button type="button" class="btn btn-p btn-sm" sc-camel-on-click="{{ mainResearch }}">이 지역에서 다시 검색</button></sc-if><sc-if value="{{ hasMapSel }}"')
    # Display raw server score separately from preference tie-breaking.
    score='''<sc-if value="{{ mainHasDetailScore }}"><section class="main-score"><b>{{ mainDetailTotal }}</b><div class="main-score-parts"><sc-for list="{{ mainScoreParts }}" as="x"><div><span>{{ x.name }}</span><b>{{ x.value }}</b></div></sc-for></div><p class="small">{{ mainDetailReasons }}</p><p class="small">기준 시설의 점수예요. 날씨 미사용 시 나머지 항목을 100점으로 환산해요.</p></section></sc-if>
<a href="{{ mainDirections }}" target="_blank" rel="noopener" class="btn btn-p">카카오맵 길찾기</a>'''
    row_end=re.search(r'(<a href="\{\{ dt\.mapUrl \}\}"[^>]*>.*?</a>\s*</div>)',html,re.S)
    if not row_end:raise ValueError('Missing detail map action row')
    html=html[:row_end.end()]+'\n'+score+html[row_end.end():]
    # Preserve order, including revisits, in the offline course line.
    route_marker='<sc-for list="{{ rt.dots }}"'
    p=html.index(route_marker);open_div=html.rfind('<div class="mapbg"',0,p)
    end=html.index('\n</div>',p)
    part=html[open_div:end];head=part.index('>')+1
    part=part[:head]+'''<div id="v2-route-map" class="main-map-container" style="display: {{ mainRouteDisplay }}; visibility: {{ mainRouteVisibility }}"></div><sc-if value="{{ mainMiniRoute }}"><svg class="main-route-line" sc-camel-view-box="0 0 100 100" preserveAspectRatio="none" aria-label="경유지를 순서대로 이은 선"><polyline points="{{ mainRouteLine }}" fill="none" stroke="#0F6E7E" stroke-width="0.7" vector-effect="non-scaling-stroke"></polyline></svg>'''+part[head:]+'</sc-if>'
    html=html[:open_div]+part+html[end:]
    swap('<a href="{{ rt.mapUrl }}"','<button type="button" class="btn btn-t" sc-camel-on-click="{{ mainRouteMap }}">지도에서 경유지 보기</button><button type="button" class="btn btn-s" sc-camel-on-click="{{ mainRouteFav }}">{{ mainRouteFavLabel }}</button><a href="{{ mainDirections }}" target="_blank" rel="noopener" class="btn btn-p">출발지 길찾기</a><a href="{{ rt.mapUrl }}"')
    return html
