// These methods are injected into the supplied V2 component by server.build_v2.
class ActivityMethods {
  componentDidMount() {
    var patch={groups:[],schedules:[],accounts:[],me:''},self=this;
    try {
      var text=window.localStorage.getItem(this.K().KEY),raw=JSON.parse(text || '{}');
      ['prefs','cond','favs'].forEach(function(k){if(raw[k]!=null)patch[k]=raw[k];});
      if((raw.groups || raw.schedules) && !window.localStorage.getItem(this.K().KEY+'-before-db-activity')) window.localStorage.setItem(this.K().KEY+'-before-db-activity',text);
    } catch(e) {}
    this.setState(patch);this.load();
    this.callAuth('/me').then(function(r){self.applyMember(r.user);}).catch(function(e){if(e.status!==401)self.setAuth({err:e.message});});
    this._activityTimer=setInterval(function(){if(self.state.me && self.state.ready && !document.hidden && !self._activityBusy)self.refreshActivity(true).catch(function(){});},15000);
    this._onActivityFocus=function(){if(self.state.me && !self._activityBusy)self.refreshActivity(true).catch(function(){});};
    window.addEventListener('focus',this._onActivityFocus);
  }
  componentWillUnmount() {
    if(this._tt)clearTimeout(this._tt);
    clearInterval(this._activityTimer);
    window.removeEventListener('focus',this._onActivityFocus);
  }
  load() {
    var self=this;
    this.setState({err:''});
    fetch('/api/v2/data',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(d){self.prep(d);self.setState({ready:true});}).catch(function(e){self.setState({err:'DB 데이터를 불러오지 못했어요. '+e.message});});
  }
  persist() {
    try{var s=this.state;window.localStorage.setItem(this.K().KEY,JSON.stringify({prefs:s.prefs,cond:s.cond,favs:s.favs}));}catch(e){}
  }
  applyMember(u) {
    var self=this;this.setSession();this._activityVersion=(this._activityVersion || 0)+1;
    this.setState({accounts:[u],me:u.id,groups:[],schedules:[],codeOk:{},auth:{view:'login',loginId:'',pw:'',pw2:'',nick:'',remember:true,err:'',likes:[],fromSignup:false},tab:'home',sub:'',detail:'',route:'',group:''},function(){self.refreshActivity().catch(function(e){self.say(e.message);});});
  }
  async logout() {
    try{
      await this.callAuth('/logout',{});this._pendingSignup=null;this.setSession();this._activityVersion=(this._activityVersion || 0)+1;
      this.setState({me:'',accounts:[],groups:[],schedules:[],tab:'home',sub:'',detail:'',route:'',group:'',gform:null,form:null,sheet:'',codeOk:{},auth:{view:'login',loginId:'',pw:'',pw2:'',nick:'',remember:true,err:'',likes:[],fromSignup:false}});
    }catch(e){this.say(e.message);}
  }
  async callActivity(path,body,method) {
    var response=await fetch('/api/activity'+path,{method:method || (body?'POST':'GET'),credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    var data=await response.json();
    if(!response.ok){var e=new Error((data.error || {}).message || '저장하지 못했습니다.');e.status=response.status;throw e;}
    return data;
  }
  async refreshActivity(quiet) {
    var me=this.state.me;if(!me)return;
    var version=this._activityVersion || 0,serial=(this._activitySerial || 0)+1;this._activitySerial=serial;
    try{
      var result=await this.callActivity('/state');
      if(me!==this.state.me || version!==(this._activityVersion || 0) || serial!==this._activitySerial)return;
      var selected=this.state.group,previous=(this.state.groups || []).filter(function(g){return g.id===selected;})[0];
      if(previous && previous.visibility==='PRIVATE' && !result.groups.some(function(g){return g.id===selected;}) && this.state.codeOk[selected]){
        try{var preview=await this.callActivity('/groups/'+selected+'/preview',{code:this.state.codeOk[selected]});result.groups.push(preview.group);result.profiles=result.profiles.concat(preview.profiles);}catch(e){if(e.status===403 || e.status===404)this.setState({group:'',codeOk:{}});else throw e;}
      }
      if(me!==this.state.me || version!==(this._activityVersion || 0) || serial!==this._activitySerial)return;
      var own=this.account(me),seen={};seen[me]=true;
      var accounts=own?[own]:[];
      result.profiles.forEach(function(u){if(!seen[u.id]){seen[u.id]=true;accounts.push(u);}});
      this.setState({groups:result.groups,schedules:result.schedules,accounts:accounts});
    }catch(e){
      if(e.status===401){this._activityVersion=(this._activityVersion || 0)+1;this.setState({me:'',accounts:[],groups:[],schedules:[],codeOk:{},auth:{view:'login',loginId:'',pw:'',pw2:'',nick:'',remember:true,err:'로그인이 만료되었습니다. 다시 로그인해 주세요.',likes:[],fromSignup:false}});}
      if(!quiet)this.say(e.message);throw e;
    }
  }
  async mutateActivity(path,body,method) {
    if(this._activityBusy)throw new Error('처리 중입니다. 잠시 기다려 주세요.');
    this._activityBusy=true;this._activityVersion=(this._activityVersion || 0)+1;
    try{var result=await this.callActivity(path,body,method);await this.refreshActivity();return result;}
    finally{this._activityBusy=false;}
  }
  async joinGroup(id,code) {
    try{await this.mutateActivity('/groups/'+id+'/join',{code:code || ''});this.setState({gConfirm:''});this.say('모임에 참여했어요');}
    catch(e){this.say(e.message);}
  }
  async leaveGroup(id) {
    try{await this.mutateActivity('/groups/'+id+'/leave',{});this.setState({gConfirm:'',group:''});this.say('참여를 취소했어요');}
    catch(e){this.say(e.message);}
  }
  async cancelGroup(id) {
    try{await this.mutateActivity('/groups/'+id+'/cancel',{});this.setState({gConfirm:''});this.say('모임을 취소했어요 · 참여 기록은 남아요');}
    catch(e){this.say(e.message);}
  }
  async findByCode() {
    var live=this.dom('join-code'),code=this.normCode(live!==null?live:this.state.codeInput);
    if(code.length!==6)return this.setState({codeErr:'참여 코드는 숫자 6자리예요.'});
    try{
      var r=await this.callActivity('/groups/lookup',{code:code}),ok=Object.assign({},this.state.codeOk),g=r.group;
      ok[g.id]=code;
      var groups=(this.state.groups || []).filter(function(x){return x.id!==g.id;});groups.push(g);
      var accounts=this.state.accounts.slice();r.profiles.forEach(function(u){if(!accounts.some(function(x){return x.id===u.id;}))accounts.push(u);});
      this.setState({groups:groups,accounts:accounts,codeOk:ok,codeSheet:false,codeInput:'',codeErr:'',group:g.id,gConfirm:'',detail:'',route:''});
    }catch(e){this.setState({codeErr:e.message});}
  }
  async regenCode(id) {
    try{var r=await this.mutateActivity('/groups/'+id+'/regenerate-code',{});this.setState({gConfirm:''});this.say('새 참여 코드 '+r.group.code+' · 이전 코드는 사용할 수 없어요');}
    catch(e){this.say(e.message);}
  }
  async saveGroupForm() {
    var f=this.state.gform;if(!f)return;
    if(!f.placeId || !f.sport)return this.setGForm({warn:'장소와 운동 종목을 골라 주세요.'});
    try{
      var r=await this.mutateActivity('/groups'+(f.id?'/'+f.id:''),{placeId:f.placeId,sport:f.sport,title:f.title,desc:f.desc || '',date:f.date,start:f.start,end:f.end,max:f.max,visibility:f.visibility || 'PUBLIC'},f.id?'PUT':'POST');
      this.setState({gform:null,group:r.group.id,gConfirm:''});
      this.say(r.group.visibility==='PRIVATE'?'초대 전용 모임 저장 · 참여 코드 '+r.group.code:(f.id?'모임을 수정했어요':'모임을 만들었어요'));
    }catch(e){this.setGForm({warn:e.message});}
  }
  async saveForm() {
    var f=this.state.form;if(!f)return;
    if(!f.siteId || !f.sport)return this.setForm({warn:'장소와 운동 종목을 골라 주세요.'});
    try{
      var result=await this.mutateActivity('/schedules'+(f.id?'/'+f.id:''),{siteId:f.siteId,sport:f.sport,date:f.date,time:f.time,dur:f.dur,memo:f.memo || ''},f.id?'PUT':'POST');
      this.setState({form:null,tab:'my',sub:'sched',schedSel:f.date,detail:'',route:'',group:''});this.say(result.overlap?'저장했어요 · 같은 시간대에 다른 일정이 있어요':(f.id?'일정을 수정했어요':'개인 운동 일정을 DB에 저장했어요'));
    }catch(e){this.setForm({warn:e.message});}
  }
  async changeSchedule(id,done) {
    try{await this.mutateActivity('/schedules/'+id,{done:done},'PATCH');this.say(done?'운동 완료! 수고했어요':'완료를 취소했어요');}
    catch(e){this.say(e.message);}
  }
  async deleteSchedule(id) {
    try{await this.mutateActivity('/schedules/'+id,null,'DELETE');this.say('일정을 삭제했어요');}
    catch(e){this.say(e.message);}
  }
}
