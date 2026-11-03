"""Unpack the supplied V2 design and connect data/account actions to our API."""
import base64
import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    bundle = (ROOT/'design/prototype_v2.html').read_text(encoding='utf-8')
    def payload(kind):
        return json.loads(re.search(r'<script type="__bundler/'+kind+r'">(.*?)</script>',bundle,re.S)[1])
    manifest, external, html = payload('manifest'), payload('ext_resources'), payload('template')
    out = ROOT/'frontend_v2'; assets=out/'assets'; assets.mkdir(parents=True,exist_ok=True)
    urls = {}
    for key, item in manifest.items():
        data = base64.b64decode(item['data'])
        if item.get('compressed'): data = gzip.decompress(data)
        ext = {'application/javascript':'.js','text/javascript':'.js','text/css':'.css','image/png':'.png','image/svg+xml':'.svg','font/woff2':'.woff2'}.get(item['mime'],'.bin')
        (assets/(key+ext)).write_bytes(data)
        urls[key]='/v2-assets/'+key+ext
    resources={item['id']:urls[item['uuid']] for item in external}
    for key, url in urls.items(): html=html.replace(key,url)
    for key, url in resources.items(): html=html.replace(key,url)
    html=html.replace('<head>','<head><meta name="viewport" content="width=device-width, initial-scale=1"><script>window.__resources='+json.dumps(resources).replace('</','<\\/')+';</script>')
    html,n=re.subn(r"URL:\s*'data:[^,]+;base64,[^']+'","URL: '/api/v2/data'",html)
    assert n==1
    # Keep interpolation placeholders inert until the component runtime mounts.
    html=re.sub(r'(?<![\w-])src="(\{\{[^\"]+\}\})"',r'sc-camel-src="\1"',html)
    html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Crect width=%2232%22 height=%2232%22 rx=%228%22 fill=%22%230F6E7E%22/%3E%3C/svg%3E">')

    def method(name, body):
        nonlocal html
        pat=r'\n  (?:async )?'+name+r'\([^\n]*\) \{.*?(?=\n  (?:async )?\w+\()'
        html,n=re.subn(pat,lambda m:'\n'+body+'\n',html,count=1,flags=re.S)
        if n!=1: raise ValueError('Cannot find method '+name)

    method('componentDidMount', '''  componentDidMount() {
    var patch = {}, self = this;
    try {
      var raw = JSON.parse(window.localStorage.getItem(this.K().KEY) || '{}');
      ['prefs','cond','favs','schedules','groups'].forEach(function(k) { if (raw[k] != null) patch[k] = raw[k]; });
      this._storedGroups = patch.groups || null;
    } catch(e) {}
    patch.accounts = []; patch.me = '';
    this.setState(patch); this.load();
    this.callAuth('/me').then(function(r) { self.applyMember(r.user); }).catch(function(e) { if(e.status!==401) self.setAuth({err:e.message}); });
  }''')
    method('persist', '''  persist() {
    try { var s=this.state; window.localStorage.setItem(this.K().KEY, JSON.stringify({prefs:s.prefs,cond:s.cond,favs:s.favs,schedules:s.schedules,groups:s.groups})); } catch(e) {}
  }''')
    method('setSession', '''  setSession() {
    // Server-issued HttpOnly cookies are the sole authentication credential.
    try { window.localStorage.removeItem(this.K().SKEY); window.sessionStorage.removeItem(this.K().SKEY); } catch(e) {}
  }
  async callAuth(path, body, method) {
    var response=await fetch('/api/auth'+path,{method:method || (body ? 'POST':'GET'),credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body ? JSON.stringify(body):undefined});
    var data=await response.json();
    if(!response.ok) { var e=new Error((data.error||{}).message || '요청에 실패했습니다.');e.status=response.status;throw e; }
    return data;
  }
  applyMember(u) {
    this.setSession();
    this.setState({accounts:[u],me:u.id,auth:{view:'login',loginId:'',pw:'',pw2:'',nick:'',remember:true,err:'',likes:[],fromSignup:false},tab:'home',sub:'',detail:'',route:'',group:''});
  }''')
    method('login', '''  async login() {
    var a=this.liveAuth({loginId:'login-id',pw:'login-pw'});
    if(this._authBusy) return;
    this._authBusy=true;
    try { var r=await this.callAuth('/login',{login_id:a.loginId.trim(),password:a.pw,remember:a.remember}); this.applyMember(r.user); }
    catch(e) { this.setAuth({err:e.message,pw:''}); }
    finally { this._authBusy=false; }
  }''')
    # Preserve the design's input validation and retain a password only in transient JS memory until submission.
    html=html.replace("    // 비밀번호는 다음 단계로 넘기지 않고 바로 지움 (시연 모드에서는 저장·전송하지 않음)","    this._pendingSignup = {login_id:loginId,password:a.pw,nickname:nick,remember:a.remember};")
    method('finishInterests', '''  async finishInterests() {
    var a=this.state.auth;
    if(!a.likes.length) return this.setAuth({err:'관심 운동을 1개 이상 골라 주세요.'});
    if(this._authBusy) return;
    this._authBusy=true;
    try {
      var r;
      if(a.fromSignup) {
        if(!this._pendingSignup) return this.setAuth({view:'signup',err:'가입 정보를 다시 입력해 주세요.'});
        r=await this.callAuth('/signup',Object.assign({},this._pendingSignup,{sports:a.likes}));
      } else r=await this.callAuth('/interests',{sports:a.likes},'PUT');
      this._pendingSignup=null; this.applyMember(r.user); this.say(r.user.nickname+'님, 환영해요');
    } catch(e) { this.setAuth({err:e.message}); }
    finally { this._authBusy=false; }
  }''')
    method('logout', '''  async logout() {
    try {
      await this.callAuth('/logout',{}); this._pendingSignup=null; this.setSession();
      this.setState({me:'',accounts:[],tab:'home',sub:'',detail:'',route:'',group:'',gform:null,form:null,sheet:'',codeOk:{},auth:{view:'login',loginId:'',pw:'',pw2:'',nick:'',remember:true,err:'',likes:[],fromSignup:false}});
    } catch(e) { this.say(e.message); }
  }''')
    method('toggleLike', '''  async toggleLike(code) {
    var u=this.account(this.state.me); if(!u || this._authBusy) return;
    var likes=u.likes.slice(), i=likes.indexOf(code); if(i>=0) likes.splice(i,1); else likes.push(code);
    if(!likes.length) return this.say('관심 운동을 1개 이상 선택해 주세요.');
    this._authBusy=true;
    try { var r=await this.callAuth('/interests',{sports:likes},'PUT'); this.setState({accounts:this.state.accounts.map(function(x){return x.id===r.user.id?r.user:x;})}); }
    catch(e) { this.say(e.message); } finally {this._authBusy=false;}
  }''')
    replacements={
      '시연 모드 안내':'DB 연결 안내',
      '인증 서버가 아직 연결되지 않았어요. 비밀번호는 저장하거나 확인하지 않고, 등록된 아이디만 맞으면 로그인돼요. 시연용 아이디: jimin, seoyeon, doyun, hajun':'회원가입 후 로그인해 주세요. 회원정보와 관심 종목은 Oracle DB에 저장됩니다.',
      '시연 모드: 가입 정보(아이디·닉네임·관심 종목)는 이 브라우저에만 저장되고, 비밀번호는 저장하지 않아요. 실제 서비스에서는 백엔드가 비밀번호를 해시로 저장해요.':'가입 정보와 관심 종목은 서버 DB에 저장되며, 비밀번호는 소금값을 더한 해시로 저장됩니다.',
      "meAcc.demo ? '시연용 계정' : '이 브라우저에 저장된 가입 정보'":"'Oracle DB에 저장된 회원정보'",
      '로그인은 시연 모드예요. 인증 서버가 연결되지 않아 비밀번호는 저장·확인하지 않고, 가입 정보(아이디·닉네임·관심 종목)만 이 브라우저에 저장돼요':'회원정보와 관심 종목은 Oracle DB에 저장돼요. 다른 기기에서도 같은 계정으로 로그인할 수 있어요',
      '실제 서비스에서는 Oracle의 EXERCISE_GROUP·GROUP_MEMBER 테이블에 저장해요':'이 기능의 기기 간 공유는 아직 지원하지 않아요',
      ' (seoyeon으로 로그인하면 모임장 화면을 볼 수 있어요)':'',
      '이 브라우저의 시연 데이터(가입 정보·모임·일정·즐겨찾기)를 모두 지울까요?':'이 브라우저의 모임·일정·즐겨찾기를 지울까요? DB 회원정보는 유지됩니다.',
      "accounts: K.DEMO.map(function (u) { return Object.assign({}, u); }), me: ''":"accounts: self.state.accounts, me: self.state.me",
    }
    for old,new in replacements.items():
        if old not in html: raise ValueError('Missing replacement '+old[:60])
        html=html.replace(old,new)
    from .connect_activity_v2 import connect
    html=connect(html)
    from .connect_main_features import connect as connect_main
    html=connect_main(html)
    (out/'index.html').write_text(html,encoding='utf-8')
    print('V2 connected HTML and',len(manifest),'local assets written.')


if __name__=='__main__': main()
