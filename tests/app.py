"""Every flow of ApnaTube, on Safari's and Chrome's engines, with a stand-in for YouTube.
   pip install playwright && playwright install webkit chromium && python3 tests/app.py
   SHOTS=folder saves pictures. CHROME=path uses an installed Chrome."""
import os
SHOTS, CHROME = os.environ.get('SHOTS'), os.environ.get('CHROME')
import threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        if re.match(r'^/(@[^/]+|%40[^/]+|signin|login|signup|profile)/?$',self.path): self.path='/index.html'
        return super().do_GET()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1",8792),functools.partial(Q,directory=str(__import__("pathlib").Path(__file__).resolve().parent.parent))).serve_forever,daemon=True).start()
import json,re,sys,subprocess,time
from playwright.sync_api import sync_playwright
from urllib.parse import unquote
MOCK=r"""window.__p=[];window.YT={Player:function(el,o){el=typeof el==='string'?document.getElementById(el):el;const f=document.createElement('iframe');f.srcdoc='<body style="margin:0;height:100vh;background:linear-gradient(140deg,#2b4a57,#10222b)">';if(el.id)f.id=el.id;el.replaceWith(f);
const s={id:o.videoId,t:0,d:20,st:-1};const p=this;window.__p.push({s,o,f});const L=o.playerVars.list;
const fire=x=>{s.st=x;o.events.onStateChange&&o.events.onStateChange({data:x})};p.fire=fire;p.s=s;
Object.assign(p,{getPlaylist:()=>L&&L!=='PLprivate000000000'&&!L.includes('keptbyowner')?Array.from({length:L.includes('BIG')?200:16+(window.__more||0)},(_, i)=>('pl'+(L.includes('BIG')?'B':'A')+String(i).padStart(8,'0'))):null,
playVideo(){fire(1)},pauseVideo(){fire(2)},setPlaybackRate(r){p.rate=r;o.events.onPlaybackRateChange({data:r})},getAvailablePlaybackRates:()=>[1,1.25,1.5],isMuted:()=>!!p.m,mute(){p.m=1},unMute(){p.m=0},stopVideo(){s.st=5},loadVideoById(a){s.id=a.videoId;s.t=a.startSeconds||0;window.__loads=(window.__loads||0)+1;setTimeout(()=>window.__bad===s.id?o.events.onError({data:150}):fire(1),20)},
seekTo(t){s.t=t},getCurrentTime:()=>s.t,getDuration:()=>s.d,getPlaybackRate:()=>p.rate||1,getVideoData:()=>({video_id:s.id})});
if(!L){s.t=o.playerVars.start||0;window.__main=p}
setTimeout(()=>o.events.onReady&&o.events.onReady({target:p}),60)}};setTimeout(()=>window.onYouTubeIframeAPIReady(),30);"""
T={'vidFR000001':('How French Rhythm Really Works','Sample Language Channel'),'vidFR000002':('Ordering at a Café: Slow French Conversation','Sample Language Channel'),'vidCH000001':('Hanuman Chalisa, Slow and Clear','Sample Bhakti Channel'),'vidSQ000001':('SQL Window Functions, Explained Visually','Sample Data Channel')}
def handler(r):
    u=r.request.url
    if 'localhost' in u: return r.continue_()
    if 'iframe_api' in u: return r.fulfill(content_type='text/javascript',body=MOCK)
    if 'ytimg' in u:
        i=sum(map(ord,u.split('/vi/')[1][:11]));c=['#7a9e8e,#2d4a52','#c79a6b,#6b3f35','#8794b8,#333f63','#b7a07a,#4d5a41'][i%4].split(',')
        return r.fulfill(content_type='image/svg+xml',body=f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="{c[0]}"/><stop offset="1" stop-color="{c[1]}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="{90+i%140}" cy="95" r="46" fill="#fff" opacity=".16"/></svg>')
    if 'oembed' in u or 'noembed' in u:
        q=unquote(u); m=re.search(r'v=([\w-]{11})',q)
        if 'keptbyowner' in q: return r.fulfill(status=401,headers={'access-control-allow-origin':'*'},body='Unauthorized')
        if 'gone0000000' in q: return r.fulfill(status=404,headers={'access-control-allow-origin':'*'},body='Not Found')
        t=(T.get(m[1]) or ('Lesson %d: Building Everyday Sentences'%(int(re.sub(r'\D','',m[1]) or 0)+1),'Sample Language Channel')) if m else ('Beginner French Course' if 'BIG' not in q else 'Everything Channel','Sample Language Channel')
        if m and m[1]=='xssxssxssxs': t=('<img src=x onerror=window.__xss=1>','x" onerror="window.__xss=1')
        return r.fulfill(headers={'access-control-allow-origin':'*'},content_type='application/json',body=json.dumps({'title':t[0],'author_name':t[1]}))
    return r.abort()
n=0
def ok(name,c,extra=''):
    global n
    print(('PASS ' if c else 'FAIL ')+name,extra if not c else ''); n+=not c
URL='http://localhost:8792/'
def paste(pg,url,wait=500):
    if pg.locator('.film').count(): skip(pg)
    if pg.locator('.tab.plus').is_visible(): pg.click('.tab.plus')
    pg.fill('#f-link',url); pg.wait_for_timeout(wait)
def add(pg,url,new=None,whole=False,wait=500):
    here=pg.evaluate("here&&here.name"); paste(pg,url,wait)
    if whole: pg.click('.seg button >> text="Playlist"'); pg.wait_for_timeout(800)
    if new:
        pg.fill('#f-name',new); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    else: pg.click('.save') if pg.is_enabled('.save') else pg.evaluate('go(from)')
    pg.wait_for_timeout(300)
def location_ok(pg): return pg.evaluate('location.hash')=='#/add'
def say(pg): return ' '.join(pg.inner_text('#p-repeat').split())
def repeat(pg,want):
    for _ in range(6):
        if say(pg).startswith(want): return True
        pg.click('.pill'); pg.wait_for_timeout(40)
def skip(pg): pg.click('text=Get started'); pg.click('text=Skip for now')
def finish(pg,full=True):
    pg.evaluate("f=>{const p=__main;if(f){for(let t=p.s.t;t<=20;t+=1){p.s.t=t;wall=Date.now()-1000;tick()}}p.s.t=20;p.fire(0)}",full); pg.wait_for_timeout(120)
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
        dev=dict(p.devices['iPhone 13' if eng=='webkit' else 'Pixel 7']); dev.pop('default_browser_type',None)
        c=b.new_context(**dev,service_workers='block',accept_downloads=True); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if 'Content Security' in m.text else None); pg.route('**/*',handler)
        S=lambda f: SHOTS and pg.screenshot(path=f'{SHOTS}/{eng}_{f}.png')
        print('---',eng); pg.goto(URL); pg.wait_for_timeout(400); S('0_empty')
        add(pg,'https://youtu.be/vidFR000001?si=abc','French')
        ok('video added',pg.inner_text('h1')=='French' and 'How French Rhythm' in pg.inner_text('.grid'))
        paste(pg,'https://www.youtube.com/watch?v=plA00000000&list=PLABCDEFGHIJKLMNOP',500)
        ok('asks video or playlist',pg.is_visible('.seg button >> text="Playlist"')); pg.click('.seg button >> text="Playlist"'); pg.wait_for_timeout(60); w=pg.locator('.reader .screen').bounding_box(); ok('reader player at least 200x200',w['width']>=200 and w['height']>=200,w); pg.wait_for_timeout(900); S('1_add')
        pg.click('.save'); pg.wait_for_timeout(300)
        add(pg,'m.youtube.com/watch?v=vidFR000002'); S('2_collection')
        ok('order kept, playlist is one item',pg.locator('.card').count()==3)
        add(pg,'https://youtu.be/vidFR000002'); ok('no duplicates',pg.locator('.card').count()==3)
        for bad in ('hello','https://www.youtube.com/playlist?list=WL','https://youtu.be/gone0000000','https://www.youtube.com/playlist?list=PLprivate000000000'):
            paste(pg,bad,11500 if 'private' in bad else 600)
            ok('refuses '+bad[-22:],pg.is_visible('.note') and (pg.is_enabled('.save') and pg.click('.save'),location_ok(pg))[1] and pg.evaluate('db.collections.flatMap(c=>c.items).length')==3); pg.evaluate('go(from)'); pg.wait_for_timeout(200)
        # watching
        pg.click('.card .open >> nth=0'); pg.wait_for_timeout(500); ok('plays',pg.evaluate("__main.s.id")=='vidFR000001'); S('3_player')
        bx=pg.locator('#panel').bounding_box(); y=bx['y']+30; pg.mouse.move(300,y);pg.mouse.down();pg.mouse.move(120,y,steps=6);pg.mouse.up();pg.wait_for_timeout(300)
        ok('swipe: video to playlist',pg.evaluate("__main.s.id")=='plA00000000'); S('3b_playlist_item')
        def swipe(a,z):
            bx=pg.locator('#panel').bounding_box(); y=bx['y']+30; pg.mouse.move(a,y);pg.mouse.down();pg.mouse.move(z,y,steps=6);pg.mouse.up();pg.wait_for_timeout(350)
        pg.click('#p-queue .row.now + .row .open'); pg.wait_for_timeout(150); ok('inside the playlist: next video',pg.evaluate("__main.s.id")=='plA00000001')
        swipe(300,120); ok('swipe: playlist to the next item, not its next video',pg.evaluate("__main.s.id")=='vidFR000002')
        swipe(300,120); ok('last item stays put',pg.evaluate("__main.s.id")=='vidFR000002')
        swipe(120,300); ok('swipe back: playlist opens where I left it',pg.evaluate("__main.s.id")=='plA00000001')
        pg.evaluate("playWithin('plA00000000')"); pg.wait_for_timeout(150)
        ok('one player reused',pg.evaluate("__p.filter(x=>!x.o.playerVars.list).length")==1)
        pg.evaluate("__main.s.t=13;prev=13;__main.fire(2)")  # t of 20 => below end-15 rule, use long
        pg.evaluate("__main.s.d=600;__main.s.t=247;prev=247;__main.fire(2)"); pg.click('.queue-head'); pg.wait_for_timeout(250)
        ok('tapping 1 of 16 opens the playlist',pg.inner_text('h1')=='Beginner French Course'); S('4_playlist')
        ok('time left shown','5:53 left' in pg.inner_text('.list'))
        pg.reload(); pg.wait_for_timeout(400); pg.click('.head .btn'); pg.wait_for_timeout(500)
        ok('resumes exact second after closing',pg.evaluate("__main.o||__p.at(-1).o.playerVars.start")==247)
        pg.evaluate("__main.s.d=20;__main.s.t=0;prev=0;heard=0"); finish(pg); ok('playlist flows on by itself',pg.evaluate("__main.s.id")=='plA00000001')
        swipe(120,300); finish(pg); ok('plays my next pick by itself',pg.evaluate("__main.s.id")=='plA00000001'); swipe(120,300); pg.evaluate('db.manual=true'); finish(pg); ok('a single video stops and offers the next',pg.is_visible('text=Up next') and pg.evaluate("__main.s.id")=='vidFR000001'); S('9b_next'); pg.click('text=Play next'); pg.wait_for_timeout(300); ok('play next',pg.evaluate("__main.s.id")=='plA00000001')
        pg.goto(URL); pg.wait_for_timeout(400); 
        # chanting
        add(pg,'https://youtu.be/vidCH000001','Morning prayers'); add(pg,'https://youtu.be/vidFR000001'); pg.click('.card .open >> nth=0'); pg.wait_for_timeout(400)
        manual=pg.evaluate('(()=>{const m=!!db.manual;db.manual=false;save();return m})()'); steps=[say(pg)]
        for _ in range(5): pg.click('.pill'); pg.wait_for_timeout(40); steps.append(say(pg))
        ok('one button, five steps, back to off',steps==['Repeat','Repeat once','Repeat collection','Repeat 1 of 11','Repeat always','Repeat'],steps)
        repeat(pg,'Repeat once'); finish(pg); ok('once: plays one more time, then is off',pg.evaluate("__main.s.id=='vidCH000001'&&__main.s.st==1") and say(pg)=='Repeat',say(pg)); finish(pg); pg.wait_for_timeout(250); ok('once: then it moves on',pg.evaluate("__main.s.id")=='vidFR000001')
        repeat(pg,'Repeat collection'); finish(pg); pg.wait_for_timeout(300); ok('collection: after the last, the first',pg.evaluate("__main.s.id")=='vidCH000001' and say(pg)=='Repeat collection',say(pg))
        finish(pg); pg.wait_for_timeout(300); ok('collection: and on again',pg.evaluate("__main.s.id")=='vidFR000001'); finish(pg); pg.wait_for_timeout(300)
        pg.evaluate('m=>{db.manual=m;save()}',manual); repeat(pg,'Repeat always'); finish(pg); finish(pg); ok('always: replays without end',pg.evaluate("__main.s.id=='vidCH000001'&&__main.s.st==1"))
        K=lambda: pg.evaluate('vid(now.v).rep.k'); repeat(pg,'Repeat 1 of'); pg.click('.count'); pg.wait_for_timeout(300); S('5_count'); pg.click('.picks >> text="11"'); pg.wait_for_timeout(200); k0=K()
        finish(pg); ok('full play counts',K()==k0+1 and say(pg)=='Repeat 2 of 11',say(pg))
        finish(pg,False); ok('skipping does not count',K()==k0+1)
        [pg.click('.pill') for _ in range(5)]; ok('going round the steps keeps the count',K()==k0+1 and say(pg)=='Repeat 2 of 11',say(pg))
        finish(pg);finish(pg); S('6_repeat')
        pg.goto(URL);pg.wait_for_timeout(400); S('7_home'); ok('count kept after closing',f'{k0+3} of 11 done' in pg.inner_text('.hero .open'))
        pg.click('.hero .open'); pg.wait_for_timeout(500)
        for _ in range(11-k0-3): finish(pg)
        S('8_done'); ok('stops quietly at 11',pg.is_visible('text=11 of 11 complete') and pg.evaluate("__main.s.st")==5 and 'vidCH000001' in pg.url)
        pg.click('text=Start again'); pg.wait_for_timeout(200); ok('start again from the first',say(pg)=='Repeat 1 of 11',say(pg))
        pg.click('.count'); pg.wait_for_timeout(200); pg.fill('.picks input','22'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('any number works',say(pg)=='Repeat 1 of 22',say(pg))
        pg.evaluate("(()=>{const R=vid('vidCH000001').rep;window.__r=JSON.stringify(R);vid('vidCH000001').rep={on:true,n:0,k:4,heard:0};drawRepeat()})()"); ok('repeat from the first release still works',say(pg)=='Repeat always',say(pg)); pg.evaluate("(()=>{vid('vidCH000001').rep=JSON.parse(__r);save();drawRepeat()})()")
        pg.evaluate("window.__bad='vidFR000001'"); pg.click('#p-next'); pg.wait_for_timeout(300); ok('blocked video explained, in the same words as on Add',pg.is_visible('text=This video plays only on YouTube') and pg.is_visible('text=Open in YouTube')); S('9_blocked')
        # small player
        pg.evaluate('leave()'); pg.wait_for_timeout(200); ok('nothing playing: leaving closes the player',pg.is_hidden('#player'))
        pg.goto(URL+'#/collections'); pg.wait_for_timeout(300); pg.click('.shelf:last-of-type .card .open >> nth=1'); pg.wait_for_timeout(500); pg.evaluate('leave()'); pg.wait_for_timeout(300); S('10_mini')
        w=pg.locator('#screen').bounding_box(); ok('small player keeps playing, 200x200 or more',pg.evaluate("__main.s.st")==1 and w['width']>=200 and w['height']>=200 and pg.is_visible('.shelf'),w)
        k=pg.evaluate("now.v"); finish(pg); ok('small player goes on in a playlist',pg.evaluate("now.v")!=k and pg.is_visible('.shelf') and pg.evaluate("__main.s.st")==1)
        ld=pg.evaluate("__loads"); pg.click('#m-open'); pg.wait_for_timeout(300); ok('opens big again without restarting',pg.evaluate("__loads")==ld and pg.is_visible('#panel'))
        pg.keyboard.press('>'); ok('speed is remembered',pg.evaluate("db.rate")==1.25); pg.keyboard.press('k'); ok('K pauses',pg.evaluate("__main.s.st")==2); pg.keyboard.press('k'); pg.keyboard.press('<')
        pg.click('#p-share') if eng=='x' else None
        pg.evaluate('leave()'); pg.wait_for_timeout(200); pg.click('#m-close'); pg.wait_for_timeout(150); ok('close stops it',pg.is_hidden('#player') and pg.evaluate("__main.s.st")==5)
        pg.goto(URL+'#/c/'+pg.evaluate("db.collections.find(c=>c.name=='Morning prayers').id")); pg.wait_for_timeout(300)
        # manage
        pg.click('[aria-label="Collection options"]'); pg.click('text=Change order'); pg.wait_for_timeout(300)
        g=pg.locator('.grip').nth(0).bounding_box(); gx,gy=g['x']+20,g['y']+20; pg.mouse.move(gx,gy);pg.mouse.down();pg.mouse.move(gx,gy+90,steps=8);pg.mouse.up(); pg.click('text=Done'); pg.wait_for_timeout(200)
        ok('drag to reorder is saved',pg.evaluate("JSON.parse(localStorage['apnatube.v1']).collections.find(c=>c.name=='Morning prayers').items.map(i=>i.yt).join()")=='vidFR000001,vidCH000001')
        add(pg,'https://youtu.be/xssxssxssxs'); ok('code in a title is harmless',pg.evaluate("window.__xss")is None and '<img' in pg.inner_text('.grid'))
        pg.click('.card > .icon >> nth=2'); pg.click('dialog >> text=Delete video') if pg.locator('dialog >> text=Delete video').count() else pg.click('dialog >> text=Delete playlist'); pg.click('.pair >> text=Delete'); pg.wait_for_timeout(300); ok('delete an item',pg.locator('.card').count()==2); pg.click('#toast >> text=Undo'); pg.wait_for_timeout(300); ok('undo brings it back',pg.locator('.card').count()==3); pg.click('.card > .icon >> nth=2'); pg.click('dialog >> text=Delete video'); pg.click('.pair >> text=Delete'); pg.wait_for_timeout(300)
        pg.click('.card > .icon >> nth=0'); pg.click('dialog >> text=Move to'); S('11_menu'); pg.click('dialog >> text=French'); pg.wait_for_timeout(200); ok('move refuses a duplicate',pg.locator('.card').count()==2)
        pg.click('[aria-label="Collection options"]'); pg.wait_for_timeout(200); pg.click('dialog >> text=Rename'); pg.fill('input.title','Prayers'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); ok('rename in place',pg.inner_text('h1')=='Prayers' and pg.evaluate("JSON.parse(localStorage['apnatube.v1']).collections.some(c=>c.name=='Prayers')"))
        n1=pg.evaluate('db.collections.length'); pg.click('[aria-label="Collection options"]'); pg.click('dialog >> text=Delete collection'); pg.click('.pair >> text=Delete'); pg.wait_for_timeout(300); a1=pg.evaluate('db.collections.length'); pg.click('#toast >> text=Undo'); pg.wait_for_timeout(200); ok('delete with undo',a1==n1-1 and pg.evaluate('db.collections.length')==n1)
        pg.goto(URL); pg.wait_for_timeout(300); pg.click('#view .gear'); pg.wait_for_timeout(200); S('12_settings')
        with pg.expect_download() as d: pg.click('text=Save a backup')
        d.value.save_as('/tmp/apnatube-b.json'); before=pg.evaluate("localStorage['apnatube.v1']"); pg.evaluate("localStorage.removeItem('apnatube.v1')"); pg.goto('about:blank'); pg.goto(URL); pg.wait_for_timeout(300)
        ok('empty after wipe',pg.locator('.blank').count()==1); pg.click('#view .gear'); pg.set_input_files('input[type=file]','/tmp/apnatube-b.json'); pg.wait_for_timeout(300)
        ok('backup restores everything',json.loads(pg.evaluate("localStorage['apnatube.v1']"))['collections']==json.loads(before)['collections'])
        pg.goto(URL+'?text=Look%20https%3A%2F%2Fyoutu.be%2FvidSQ000001'); pg.wait_for_timeout(700); ok('shared link opens the add screen','SQL Window' in pg.inner_text('.found')); pg.goto(URL); pg.wait_for_timeout(200); pg.evaluate("(()=>{const d=new DataTransfer();d.setData('text','https://youtu.be/vidFR000002');document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))})()"); pg.wait_for_timeout(600); ok('paste anywhere',location_ok(pg) and 'Ordering' in pg.inner_text('.found'))
        # feed
        pg.goto(URL); pg.wait_for_timeout(300); r=pg.evaluate('''()=>{const keep=JSON.stringify(db),D=864e5,n=Date.now();const V=(id,y,a)=>({id,type:'video',yt:y,added:n-a*D});
          db=blank();db.collections=[{id:'p',name:'P',items:[V('a','aaaaaaaaaaa',30)]},{id:'q',name:'Q',items:[V('b','bbbbbbbbbbb',1),V('c','ccccccccccc',60),V('d','ddddddddddd',10),V('e','eeeeeeeeeee',10),{id:'l',type:'playlist',yt:'PLx',title:'L',ids:['l0000000001','l0000000002','l0000000003'],added:n-9*D}]}];db.at={l:'l0000000001'};
          Object.assign(vid('ddddddddddd'),{t:100,d:500});vid('l0000000001').done=true;vid('eeeeeeeeeee').done=true;vid('aaaaaaaaaaa').done=true;vid('aaaaaaaaaaa').p=5;db.habit={p:{s:[0,0,0,0],at:n}};db.habit.p.s[SLOT()]=6;
          const f=feed(),ids=f.map(x=>x.id),why=Object.fromEntries(f.map(x=>[x.id,x.why]));db.habit.p.s=[0,0,0,0];db.habit.p.s[(SLOT()+1)%4]=6;const g=feed().map(x=>x.id);db=JSON.parse(keep);return {ids,why,g}}''')
        ok('feed: unfinished first',r['g'][0]=='ddddddddddd',r); ok('feed: a playlist gives only its next video',[i for i in r['ids'] if i[0]=='l']==['l0000000002'],r)
        ok('feed: finished ones leave',"eeeeeeeeeee" not in r['ids']); ok('feed: a daily habit returns only at its hour','aaaaaaaaaaa' in r['ids'] and 'aaaaaaaaaaa' not in r['g'],r); ok('feed: tells why',r['why'].get('aaaaaaaaaaa')=='Usually around now' and r['why']['bbbbbbbbbbb']=='New' and 'Waiting' in r['why']['ccccccccccc'],r)
        # reliable and accurate
        pg.goto(URL); pg.wait_for_timeout(300); n0=pg.evaluate("db.collections.length"); pg.evaluate("localStorage.removeItem('apnatube.v1.day')"); pg.reload(); pg.wait_for_timeout(300)
        pg.evaluate("localStorage.setItem('apnatube.v1','{v:1,broken')"); pg.reload(); pg.wait_for_timeout(300)
        ok('damaged library: comes back from the daily copy',pg.evaluate("db.collections.length")==n0 and n0>0 and 'broken' in pg.evaluate("localStorage['apnatube.v1.damaged']")); pg.evaluate("save()")
        r=pg.evaluate('''()=>{const C=db.collections[0],keep=JSON.stringify(db),it={id:'zz',type:'video',yt:'zzzzzzzzzzz'};const o={};now={C,it,v:'zzzzzzzzzzz'};mini=false;$('endcard').hidden=true;ytOK=true;const old=yt;let T=0;yt={getCurrentTime:()=>T,getDuration:()=>1000,getPlaybackRate:()=>1};
          heard=0;prev=0;T=45;wall=Date.now()-45000;tick();o.slow=heard;T=500;wall=Date.now()-500;tick();o.jump=heard;T=960;keepPlace();o.done=vid('zzzzzzzzzzz').done;o.again=resumeAt(vid('zzzzzzzzzzz'));now=null;yt=old;ytOK=false;db=JSON.parse(keep);save();return o}''')
        ok('slow background timer still counts, a jump does not',r['slow']==45 and r['jump']==45,r); ok('leaving in the credits means watched',r['done'] is True and r['again']==0,r)
        # what could be shared never holds anything private, and changes are dated
        r=pg.evaluate('''()=>{const keep=JSON.stringify(db),o={};const pub=JSON.stringify([db.collections,db.videos]);o.leak=/"(t|d|done|p|rep|k|heard|s)":/.test(pub);o.kept=Object.values(db.seen).some(v=>v.done);
          const C=db.collections[0],it=C.items[0],other=db.collections[1];o.dated=db.collections.every(c=>c.made&&c.changed);C.changed=other.changed=5;learnState();vid(idsOf(it)[0]).t=99;save();o.progressOnly=C.changed===5;
          C.name+='!';save();o.changed=C.changed>5&&other.changed===5;undoable('x',()=>C.items.splice(0,1));o.gone=!!db.gone[it.id];document.querySelector('#toast button').click();o.back=!db.gone[it.id]&&db.collections[0].items[0].id===it.id;db=JSON.parse(keep);learnState();save();return o}''')
        ok('private progress never sits in a collection',not r['leak'] and r['kept'],r); ok('changes and deletions are dated by themselves',r['dated'] and r['progressOnly'] and r['changed'] and r['gone'] and r['back'],r)
        # a big library stays quick
        r=pg.evaluate('''()=>{const keep=JSON.stringify(db);for(let c=0;c<60;c++){const items=[];for(let i=0;i<50;i++){const y='z'+String(c*100+i).padStart(10,'0');items.push({id:'i'+c+'-'+i,type:'video',yt:y,added:Date.now()-i*1e7});db.videos[y]={title:'T'+y,by:'B',at:Date.now()};vid(y).t=i}db.collections.push({id:'big'+c,name:'Big '+c,items})}
          let t=performance.now();save();const s=performance.now()-t;t=performance.now();drawHome();const h=performance.now()-t;const size=lastRaw.length;db=JSON.parse(keep);learnState();save();return {s,h,size}}''')
        ok('3,000 videos: saving and Home stay quick',r['s']<250 and r['h']<600 and r['size']<2e6,r); print('     ',{k:round(v) for k,v in r.items()})
        # two tabs, one of them old
        p2=c.new_page(); p2.route('**/*',handler); p2.goto(URL); p2.wait_for_timeout(300)
        p2.evaluate("(()=>{window.addEventListener('storage',e=>e.stopImmediatePropagation(),true)})()"); pg.goto(URL); pg.wait_for_timeout(200)
        r=pg.evaluate("(()=>{db.collections[0].name='From tab one';db.collections.push({id:'one',name:'One',items:[]});vid('oneoneoneon').t=11;save();return db.collections.length})()")
        p2.evaluate("(()=>{lastRaw=lastRaw;const d=JSON.parse(lastRaw);db=Object.assign(blank(),d);})()") if 0 else None
        p2.evaluate("(()=>{db.collections.push({id:'two',name:'Two',items:[]});vid('twotwotwotw').t=22;save()})()") # the browser may still show this tab the old copy for a moment
        pg.wait_for_timeout(700); pg.evaluate('save()'); p2.wait_for_timeout(700); k=p2.evaluate("(()=>{save();const d=JSON.parse(localStorage.getItem('apnatube.v1'));return {n:d.collections.map(c=>c.name),a:(d.seen.oneoneoneon||{}).t,b:(d.seen.twotwotwotw||{}).t}})()")
        ok('an old tab never undoes a newer one','From tab one' in k['n'] and 'One' in k['n'] and 'Two' in k['n'] and k['a']==11 and k['b']==22,k)
        pg.wait_for_function("localStorage.getItem('apnatube.v1').includes('\"two\"')"); pg.evaluate("(()=>{catchUp();undoable('x',()=>{db.collections=db.collections.filter(c=>c.id!='two')})})()"); p2.evaluate("(()=>{vid('twotwotwotw').t=33;save()})()") # the browser may still show this tab the old copy for a moment
        pg.wait_for_timeout(700); pg.evaluate("save()"); p2.wait_for_timeout(700); k=p2.evaluate("(()=>{vid('twotwotwotw').t=34;save();return [db.collections.some(c=>c.id=='two'),JSON.parse(localStorage.getItem('apnatube.v1')).collections.some(c=>c.id=='two')]})()"); ok('deleted stays deleted in the other tab',k==[False,False],k); p2.close()
        # when things fail
        pg.evaluate("window.__d=draw;(()=>{const f=drawHome;drawHome=()=>{throw new Error('test')};route();drawHome=f})()"); ok('a broken page says so and offers a way out',pg.is_visible('text=Your library is safe')); pg.goto('about:blank'); pg.goto(URL); pg.wait_for_timeout(200)
        # native feel
        ta=pg.evaluate("[...document.querySelectorAll('body,#view,#view *,#panel,#sheet')].map(e=>getComputedStyle(e).touchAction)")
        ok('pinch zoom blocked everywhere',all('pinch' not in t and t not in('auto','manipulation') for t in ta),set(ta))
        for path in ('', '#/c/'+pg.evaluate("db.collections[0].id")):
            pg.goto(URL+path); pg.wait_for_timeout(200); ok('nothing sticks out '+(path[:3] or 'home'),pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        # big list
        t0=time.time(); pg.goto(URL); pg.wait_for_timeout(200); add(pg,'https://www.youtube.com/playlist?list=PLBIGBIGBIGBIGBIG','Big',wait=1100); pg.click('.card .open'); pg.wait_for_timeout(500); pg.click('.queue-head'); pg.wait_for_timeout(300)
        ok('200-video list draws gradually',pg.locator('.row').count()<60,pg.locator('.row').count()); ok('no errors',not errs,errs)
        pg.evaluate("(()=>{const f=col=>db.collections.find(c=>c.name==col);db.collections=db.collections.filter(c=>c.name!='Big');const c=f('French');db.last={c:c.id,i:c.items[1].id,v:'plA00000001'};db.at[c.items[1].id]='plA00000001';Object.assign(vid('plA00000001'),{t:247,d:600,done:false});save()})()"); st=c.storage_state(); c.close()
        if eng=='chromium':
            for th in ('light','dark'):
                c=b.new_context(viewport={'width':1280,'height':800},color_scheme=th,storage_state=st,service_workers='block'); pg=c.new_page(); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(500); SHOTS and pg.screenshot(path=f'{SHOTS}/d_{th}_home.png')
                pg.click('.hero .open') if pg.locator('.hero .open').count() else pg.wait_for_timeout(500)
                SHOTS and pg.screenshot(path=f'{SHOTS}/d_{th}_player.png'); pg.keyboard.press('t'); pg.wait_for_timeout(300); SHOTS and pg.screenshot(path=f'{SHOTS}/d_{th}_theatre.png'); pg.evaluate('leave()'); pg.wait_for_timeout(300); SHOTS and pg.screenshot(path=f'{SHOTS}/d_{th}_mini.png'); print('desk fit',pg.evaluate("[document.documentElement.scrollHeight,innerHeight]")); c.close()
        b.close()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); c=b.new_context(); pg=c.new_page(); pg.goto(URL); pg.wait_for_timeout(1500); c.set_offline(True); pg.reload(); pg.wait_for_timeout(500); ok('opens without internet',pg.is_visible('text=Get started')); b.close()
# The visitor count: which page kind, never which video, collection or link.
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); c=b.new_context(service_workers='block'); pg=c.new_page()
    root=__import__('pathlib').Path(__file__).resolve().parent.parent
    def live(r):
        u=r.request.url
        if u.startswith('https://apnatube.vercel.app/_vercel'): return r.fulfill(content_type='text/javascript',body='window.__loaded=1')
        if u.startswith('https://apnatube.vercel.app/'):
            f=root/(u.split('vercel.app/')[1].split('?')[0].split('#')[0] or 'index.html'); t={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'}.get(f.suffix,'application/octet-stream')
            csp=json.loads((root/'vercel.json').read_text())['headers'][0]['headers'][0]['value']
            return r.fulfill(content_type=t,body=f.read_bytes(),headers={'content-security-policy':csp}) if f.exists() else r.fulfill(status=404)
        return handler(r)
    pg.route('**/*',live); pg.goto('https://apnatube.vercel.app/?text=https://youtu.be/vidFR000001'); pg.wait_for_timeout(800); 
    pg.fill('#f-name','Private name'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); pg.click('.card .open >> nth=0'); pg.wait_for_timeout(500)
    q=pg.evaluate("vaq.map(a=>a[0]=='beforeSend'?a[1]({url:'https://apnatube.vercel.app/?text=secret#/play/x/y/vidFR000001'}).url:JSON.stringify(a[1]))"); s=' '.join(q)
    ok('visitor count works and stays private',pg.evaluate('window.__loaded')==1 and '/watch' in s and not any(w in s for w in ('vidFR','secret','Private','#','?')),q)
    b.close()
with sync_playwright() as p:
    b=p.webkit.launch(); c=b.new_context(**{k:v for k,v in p.devices['iPhone 13'].items() if k!='default_browser_type'},service_workers='block'); pg=c.new_page()
    def silent(r):
        u=r.request.url
        if 'localhost' in u: return r.continue_()
        if 'iframe_api' in u: return r.fulfill(content_type='text/javascript',body='')
        return handler(r)
    pg.route('**/*',silent); pg.clock.install(); pg.goto(URL); pg.wait_for_timeout(50); pg.clock.run_for(400); skip(pg); ok('iPhone in Safari hears about the Home Screen first',pg.is_visible('text=add it to your Home Screen first'))
    pg.evaluate("(()=>{db.collections.push({id:'c',name:'C',items:[{id:'i',type:'video',yt:'vidFR000001',added:1}]});save();go('play/c/i/vidFR000001')})()"); pg.clock.run_for(16000); pg.wait_for_timeout(100); ok('YouTube silent: a message, not a black box',pg.is_visible('text=Could not reach YouTube') and pg.is_visible('text=Try again'))
    c2=b.new_context(service_workers='block'); q=c2.new_page(); q.route('**/*',lambda r: r.abort() if '/app.js' in r.request.url else r.continue_()); q.goto(URL); q.wait_for_timeout(3600); ok('app file missing: a message, not an empty page',q.is_visible('text=ApnaTube did not load')); b.close()
# An iPhone opens its keyboard only for a box that is selected during the tap itself, so every way in is checked for exactly that.
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
        c=b.new_context(**{k:v for k,v in p.devices['iPhone 13' if eng=='webkit' else 'Pixel 7'].items() if k!='default_browser_type'},service_workers='block'); pg=c.new_page(); pg.route('**/*',handler); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.add_init_script("(()=>{const f=HTMLElement.prototype.focus;window.__f=[];HTMLElement.prototype.focus=function(o){__f.push([this.id,window.event?window.event.type:'none']);return f.call(this,o)};addEventListener('DOMContentLoaded',()=>{const r=window.draw;window.__d=0;window.draw=()=>{__d++;return r()}})})()")
        V=lambda i,y:"{id:'%s',type:'video',yt:'%s',added:1}"%(i,y)
        data="(()=>{db=blank();db.collections=[{id:'a',name:'A',items:[%s,{id:'l',type:'playlist',yt:'PLABCDEFGHIJKLMNOP',title:'List',by:'',added:1,ids:['plA00000000','plA00000001']}]},{id:'e',name:'Empty',items:[]}];save()})()"%V('v','vidFR000001')
        print('--- keyboard',eng)
        def tapped(name,sel,box='f-link'):
            pg.evaluate('__f.length=0;__d=0'); pg.tap(sel); pg.wait_for_timeout(250); f=pg.evaluate('__f'); at=pg.evaluate("[document.activeElement.id,document.activeElement.isConnected,scrollY,__d]")
            ok('cursor ready from the tap: '+name,[box,'click'] in f and at[:3]==[box,True,0],(f,at)); ok('drawn once: '+name,at[3]==1,at)
        pg.goto(URL); pg.wait_for_timeout(300); skip(pg); pg.wait_for_timeout(100); tapped('first screen','text=Add a link'); pg.evaluate(data)
        for name,hash,sel in (('plus on Home','','.tab.plus'),('end of Home','','text=Add something new'),('plus on Collections','collections','.tab.plus'),('empty shelf','collections','text=Add the first one'),('plus inside a collection','c/a','.tab.plus'),('empty collection','c/e','text=Add a link')):
            pg.goto(URL+'#/settings'); pg.goto(URL+'#/'+hash); pg.wait_for_timeout(150); tapped(name,sel)
        pg.goto(URL+'#/settings'); pg.goto(URL+'#/collections'); pg.wait_for_timeout(150); pg.tap('.tab.plus'); pg.wait_for_timeout(100)
        pg.keyboard.type('youtu.be/vid'); pg.evaluate('document.activeElement.blur()'); pg.tap('.tab.plus'); pg.wait_for_timeout(100)
        ok('plus again: my text stays, cursor returns',pg.evaluate("[document.activeElement.value]")==['youtu.be/vid'],pg.evaluate("document.activeElement.outerHTML.slice(0,80)"))
        r=pg.evaluate("(async()=>{const real=about,i=$('f-link'),put=v=>{i.value=v;i.dispatchEvent(new Event('input'))},n=()=>db.collections.reduce((a,c)=>a+c.items.length,0),was=n();about=(...a)=>new Promise(r=>setTimeout(()=>r(real(...a)),300));put('https://youtu.be/vidFR000001');await new Promise(r=>setTimeout(r,250));put('https://youtu.be/vidFR000002x');const e=new KeyboardEvent('keydown',{key:'Enter'});await new Promise(r=>setTimeout(r,180));i.focus();i.dispatchEvent(e);await new Promise(r=>setTimeout(r,170));const o=[document.activeElement.id,n()-was,document.querySelectorAll('.offer').length];about=real;return o})()"); ok('a changed link drops the late answer of the one before',r==['f-link',0,0],r); pg.fill('#f-link','hello'); pg.wait_for_timeout(500); ok('wrong link: keyboard stays to fix it',pg.evaluate("document.activeElement.type")=='url')
        pg.fill('#f-link','https://youtu.be/vidFR000001'); pg.wait_for_timeout(700); ok('found: keyboard goes, so the button shows',pg.is_visible('.save') and pg.evaluate("document.activeElement===document.body"))
        pg.go_back(); pg.wait_for_timeout(200); ok('back goes to where I was, in one step',pg.evaluate('location.hash')=='#/collections' and pg.is_visible('h1:has-text("Collections")'))
        pg.go_forward(); pg.wait_for_timeout(200); ok('forward works',pg.is_visible('#f-link'))
        pg.evaluate("(()=>{db.collections.push({id:'one',name:'One',items:[{id:'o',type:'video',yt:'vidFR000002',added:1}]});save()})()"); pg.goto(URL+'#/settings'); pg.goto(URL+'#/collections'); pg.wait_for_timeout(200)
        r=pg.evaluate("[...document.querySelectorAll('.rail')].map(e=>{const c=[...e.children].map(x=>x.getBoundingClientRect());return [Math.round(c[0].left),Math.round(innerWidth-c[0].right),c[1]?Math.round(innerWidth-c[1].left):null,e.scrollWidth-e.clientWidth]})")
        ok('one video fills its row, edge to edge',r[-1][0]==r[-1][1] and r[-1][3]==0,r); ok('with more, the next one shows at the edge',r[0][2]>40 and r[0][3]>0,r)
        pg.goto(URL+'#/collections'); pg.wait_for_timeout(150); pg.tap('.tab >> nth=0'); pg.wait_for_timeout(150); ok('other pages open as before',pg.evaluate('location.hash')=='#/' and pg.is_visible('.feed')); ok('no errors',not errs,errs); b.close()
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); c=b.new_context(viewport={'width':1280,'height':800},service_workers='block'); pg=c.new_page(); pg.route('**/*',handler); pg.goto(URL); skip(pg); pg.click('text=Add a link'); pg.keyboard.type('https://youtu.be/vidFR000001'); pg.wait_for_timeout(700); ok('no collection yet: the cursor moves on to its box',pg.evaluate("document.activeElement.id")=='f-name'); pg.keyboard.type('One'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); pg.evaluate("go('add')"); pg.wait_for_timeout(200); pg.keyboard.type('https://youtu.be/vidFR000002'); pg.wait_for_timeout(700); ok('on a computer the cursor stays in the box',pg.evaluate("document.activeElement.id")=='f-link'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); ok('and Enter adds it',pg.evaluate("db.collections.length+','+db.collections[0].items.length")=='1,2'); b.close()
# Where am I: the whole collection, numbered, the one playing marked and in sight.
with sync_playwright() as p:
    for eng,w,h in (('webkit',390,760),('chromium',390,760),('webkit',1400,760),('webkit',320,568)):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); pg=b.new_page(viewport={'width':w,'height':h}); pg.route('**/*',handler); errs=[]; pg.on('pageerror',lambda e:'access control' in str(e) or errs.append(str(e))); pg.goto(URL); pg.wait_for_timeout(200)
        pg.evaluate("(()=>{const v=k=>({id:'v'+k,type:'video',yt:'vidFR'+String(k).padStart(6,'0'),added:1});db=blank();db.collections=[{id:'a',name:'Ten',items:[...Array.from({length:9},(_,k)=>v(k)),{id:'p',type:'playlist',yt:'PLABCDEFGHIJKLMNOP',title:'Long list',by:'',added:1,ids:Array.from({length:200},(_,k)=>'plA'+String(k).padStart(8,'0'))}]}];save();go('play/a/v6/vidFR000006')})()"); pg.wait_for_timeout(500)
        S1=lambda: pg.evaluate("(()=>{const q=document.querySelector('#p-queue').getBoundingClientRect(),n=document.querySelector('.row.now'),r=n.getBoundingClientRect();return {at:document.querySelector('#p-at').textContent,n:n.querySelector('.n').textContent,seen:r.top>=q.top-1&&r.top<Math.min(q.bottom,innerHeight),rows:[...document.querySelectorAll('#p-queue section:last-child .n')].map(e=>+e.textContent)}})()"); r=S1()
        ok(f'{eng} {w}: 7 of 10, the whole collection in order, mine marked and in sight',r=={'at':'7 of 10','n':'7','seen':True,'rows':list(range(1,11))},r); ok('only the list scrolls, not the page',w==320 or pg.evaluate('document.documentElement.scrollHeight<=innerHeight'),pg.evaluate('document.documentElement.scrollHeight'))
        pg.click('#p-queue .row >> nth=0 >> .open'); pg.wait_for_timeout(300); ok('an earlier one is a tap away',S1()['at']=='1 of 10'); pg.evaluate("go('play/a/p/plA00000149')"); pg.wait_for_timeout(500); r=S1(); ok('deep in a long playlist: 150 of 200, in sight, not all 200 drawn',r['n']=='150' and r['seen'] and r['at']=='10 of 10' and '150 of 200' in pg.inner_text('.queue-head >> nth=0') and pg.locator('#p-queue section >> nth=0 >> .row').count()<60,(r['n'],r['seen'],pg.locator('#p-queue .row').count()))
        n0=pg.evaluate("document.querySelector('#p-queue .n').textContent"); pg.evaluate("document.querySelector('#p-queue').scrollTop=0"); pg.wait_for_timeout(500); n1=pg.evaluate("[document.querySelector('#p-queue .n').textContent,document.querySelector('#p-queue').scrollTop]"); ok('scrolling up brings the earlier ones, without a jump',int(n1[0])<int(n0) and n1[1]>0,(n0,n1)); ok('no errors',not errs,errs); b.close()
# A playlist as one, or as single videos. The latest ones, later. And swiping anywhere below the video.
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); c=b.new_context(viewport={'width':390,'height':760},has_touch=True,service_workers='block'); pg=c.new_page(); pg.route('**/*',handler); errs=[]; pg.on('pageerror',lambda e:'access control' in str(e) or errs.append(str(e))); pg.goto(URL); pg.wait_for_timeout(200)
        count1=lambda: pg.evaluate("db.collections[0]?db.collections[0].items.length:0"); label1=lambda: pg.inner_text('.save').strip(); PL1='https://www.youtube.com/playlist?list=PLABCDEFGHIJKLMNOP'
        def paste1(u): pg.evaluate("go('');go('add')"); pg.wait_for_timeout(200); pg.fill('#f-link',u); pg.wait_for_timeout(1300)
        def menu1(what): pg.click('[aria-label="Collection options"]'); pg.click('dialog >> text='+what); pg.wait_for_timeout(1300)
        pg.evaluate("localStorage.setItem(SKIP,'1')"); paste1(PL1); ok(f'{eng}: a playlist: one or single videos, one is chosen',pg.locator('.seg button').all_inner_texts()==['Playlist','Single videos'] and pg.get_attribute('.seg button >> nth=0','aria-pressed')=='true')
        pg.fill('#f-name','Course'); pg.click('text=Single videos'); pg.click('.save'); pg.wait_for_timeout(300); ok('as single videos: each on its own, in order',count1()==16 and pg.evaluate("db.collections[0].items.every((i,k)=>i.type==='video'&&i.yt.endsWith(String(k).padStart(8,'0')))"),count1()); ok('Home is not flooded: only the next one',pg.evaluate("feed().length")==1,pg.evaluate("feed().length"))
        pg.evaluate("(()=>{const c=db.collections[0];c.items=c.items.filter(i=>i.yt!=='plA00000003');save()})()"); pg.evaluate("window.__more=2"); menu1('Check for new videos'); ok('the latest join at the end, a deleted one stays deleted',count1()==17 and pg.evaluate("!db.collections[0].items.some(i=>i.yt==='plA00000003')&&db.collections[0].items.at(-1).yt==='plA00000017'") and '2 new videos added' in pg.inner_text('#toast'),(count1(),pg.inner_text('#toast')))
        pg.click('#toast >> text=Undo'); pg.wait_for_timeout(200); ok('Undo takes the new ones out',count1()==15,count1()); menu1('Check for new videos'); ok('asked again: nothing new',pg.inner_text('#toast')=='No new videos' and count1()==15,(pg.inner_text('#toast'),count1()))
        pg.evaluate("window.__more=5"); paste1(PL1); pg.click('text=Single videos'); ok('the same link again: only what is not there yet',label1()=='Add 6 new to Course',label1()); pg.click('.save'); pg.wait_for_timeout(300); ok('and nothing twice',count1()==21 and pg.evaluate("new Set(db.collections[0].items.map(i=>i.yt)).size")==21,count1()); paste1(PL1); pg.click('text=Single videos'); ok('all there: it says so',label1()=='Already in Course' and pg.is_disabled('.save'),label1())
        pg.evaluate("window.__more=0"); paste1(PL1); pg.click('.adding .chip >> text=New collection'); pg.fill('#f-name','Whole'); pg.click('.save'); pg.wait_for_timeout(300); one=pg.evaluate("JSON.stringify(db.collections[0].items)"); pg.click('.card .icon'); pg.click('dialog >> text=Change to single videos'); pg.wait_for_timeout(300); ok('a playlist I have can be changed later',count1()==16 and pg.locator('.card').count()>=12,count1()); pg.click('#toast >> text=Undo'); pg.wait_for_timeout(300); ok('and back',pg.evaluate("JSON.stringify(db.collections[0].items)")==one and not pg.evaluate("Object.keys(db.collections[0].from||{}).length"))
        # swiping: from the buttons and from the list, while a tap stays a tap
        pg.evaluate("(()=>{const v=k=>({id:'s'+k,type:'video',yt:'vidFR'+String(k).padStart(6,'0'),added:1});db.collections=[{id:'sw',name:'Swipe',items:[v(1),v(2),v(3)]}];save();go('play/sw/s1/vidFR000001')})()"); pg.wait_for_timeout(500); at1=lambda: pg.inner_text('#p-at')
        def drag(sel,dx,dy=0):
            r=pg.locator(sel).bounding_box(); x,y=r['x']+r['width']/2,r['y']+r['height']/2; pg.mouse.move(x,y); pg.mouse.down(); [pg.mouse.move(x+dx*k/6,y+dy*k/6) for k in range(1,7)]; pg.mouse.up(); pg.wait_for_timeout(400)
        drag('#p-info',-160); a1=at1(); drag('#p-queue .row.now .name',-160); a2=at1(); drag('.tools',160); a3=at1(); ok('swipe on the title, the list and the buttons',(a1,a2,a3)==('2 of 3','3 of 3','2 of 3'),(a1,a2,a3)); pg.click('#p-queue .row >> nth=0 >> .open'); pg.wait_for_timeout(300); ok('a tap is still a tap',at1()=='1 of 3',at1()); ok('no errors',not errs,errs); b.close()
# A computer: the logo above a menu that lists my collections, one left edge for everything else.
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); c=b.new_context(viewport={'width':1400,'height':702},service_workers='block'); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(250)
        pg.evaluate("(()=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()});db.collections=[...Array.from({length:24},(_,k)=>({id:'c'+k,name:'Collection '+k,items:[v('v'+k,'vidFR000001')]})),{id:'l',name:'Lists',items:[{id:'p',type:'playlist',yt:'PLABCDEFGHIJKLMNOP',title:'List',by:'',added:1,ids:['plA00000000','plA00000001','plA00000002']}]}];save();route()})()"); pg.wait_for_timeout(250)
        X=lambda s: pg.evaluate("s=>[...document.querySelectorAll(s)].filter(e=>e.checkVisibility()).map(e=>Math.round(e.getBoundingClientRect().left))[0]",s)
        edge=[]; logo=[]
        for h,s in (('','.grid .card'),('collections','.where h1'),('collections','.shelf-head'),('c/c0','.where h1'),('c/c0','.grid .card'),('c/l/p','.row'),('settings','.where h1'),('add','.where h1')): pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(150); edge.append(X(s)); logo.append(X('.mark'))
        pg.evaluate("go('play/c0/v0/vidFR000001')"); pg.wait_for_timeout(300); logo.append(X('#p-top .mark svg')); W=[]
        for h in ('','collections','c/c0'): pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(150); W.append(pg.evaluate("Math.round(document.querySelector('#view .card').getBoundingClientRect().width)"))
        ok('a card is one size on every page',len(set(W))==1,W); pg.evaluate("go('')"); pg.wait_for_timeout(150); ok('collections are listed once on Home',pg.is_hidden('.filter') and pg.inner_text('#view h1')=='Home')
        mid=[]
        for h in ('settings','add'): pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(150); mid.append(pg.evaluate("(()=>{const r=document.querySelector('#view .page').getBoundingClientRect(),v=document.querySelector('#view'),s=getComputedStyle(v),b=v.getBoundingClientRect();return [Math.round(r.left-b.left-parseFloat(s.paddingLeft)),Math.round(b.right-parseFloat(s.paddingRight)-r.right)]})()"))
        G2=lambda: pg.evaluate("(()=>{toast('Added',()=>{});const c=e=>{const r=e.getBoundingClientRect();return r.left+r.width/2};return Math.round(c(document.querySelector('#toast'))-c(document.querySelector('#view .page,#view .step')))})()")
        off=[G2()]; pg.evaluate("go('profile/in')"); pg.wait_for_timeout(200); off.append(G2()); pg.evaluate("document.querySelector('#toast [aria-label=Close]').click();go('add')"); pg.wait_for_timeout(300)
        ok(f'computer {eng}: a message is centred on its page',all(abs(o)<=1 for o in off),off)
        ok(f'computer {eng}: a page of one column is in the middle',all(abs(a-b)<=1 and a>50 for a,b in mid),mid)
        ok(f'computer {eng}: one left edge, logo in one place',len(set(edge))==1 and max(logo)-min(logo)<=1,(edge,logo))
        pg.evaluate("go('')"); pg.wait_for_timeout(200); ok('the menu lists every collection and opens it',pg.locator('#mine .tab').count()==25); pg.click('#mine .tab >> text="Collection 3"'); pg.wait_for_timeout(200); ok('and shows which one is open',pg.inner_text('#view h1')=='Collection 3' and pg.inner_text('#mine [aria-current]')=='Collection 3' and pg.locator('#tabs [aria-current]').count()==1)
        pg.evaluate("document.querySelector('#tabs').scrollTo(0,9999)"); pg.wait_for_timeout(100); ok('a long list never slides under the logo',pg.evaluate("document.querySelector('#tabs').getBoundingClientRect().top>=document.querySelector('#view .mark').getBoundingClientRect().bottom"))
        pg.click('[aria-label="Collection options"]'); pg.click('dialog >> text=Rename'); pg.fill('input.title','Renamed'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); ok('a new name shows in the menu at once','Renamed' in pg.inner_text('#mine')); pg.set_viewport_size({'width':800,'height':700}); pg.wait_for_timeout(250); ok('a narrow window goes back to the bar at the bottom',pg.is_hidden('#mine') and pg.evaluate("document.querySelector('#tabs').getBoundingClientRect().bottom")==700); ok('no errors',not errs,errs); b.close()
# The same card has the same menu on Home and in Collections, and you stay where you are.
with sync_playwright() as p:
    b=p.webkit.launch(); c=b.new_context(**{k:v for k,v in p.devices['iPhone 13'].items() if k!='default_browser_type'},service_workers='block'); pg=c.new_page(); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(200)
    pg.evaluate("(()=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()});db.collections=[{id:'a',name:'A',items:[v('v','vidFR000001'),{id:'l',type:'playlist',yt:'PLABCDEFGHIJKLMNOP',title:'List',by:'',added:Date.now(),ids:['plA00000000','plA00000001']}]},{id:'b',name:'B',items:[]}];save()})()")
    pg.evaluate("Object.assign(about0('vidFR000001'),{title:'How French Rhythm Really Works',at:Date.now()});Object.assign(about0('plA00000000'),{title:'Lesson 1',at:Date.now()});save()") # names known, so the check never waits for them
    ids=lambda k: pg.evaluate("k=>db.collections.find(c=>c.id==k).items.map(i=>i.id).join()",k)
    def dots(sel,act): pg.tap(sel); pg.wait_for_timeout(120); pg.tap('dialog >> text='+act); pg.wait_for_timeout(200)
    for hash in ('','collections','c/a'):
        pg.evaluate("h=>go(h)",hash); pg.evaluate('route()'); pg.wait_for_timeout(200); off=pg.evaluate("[...document.querySelectorAll('.card')].map(e=>{const i=e.querySelector(':scope>.icon').getBoundingClientRect(),g=document.createRange();g.selectNodeContents(e.querySelector('.name'));const l=g.getClientRects()[0];return Math.abs(i.top+i.height/2-l.top-l.height/2)})"); ok('three dots level with the title on '+(hash or 'Home'),off and max(off)<2.5,off)
    for hash,where in (('','Home'),('collections','Collections')):
        pg.evaluate("h=>go(h)",hash); pg.evaluate('route()'); pg.wait_for_timeout(200); S=f'[aria-label="Options for How French Rhythm Really Works"]'
        dots(S,'Delete video'); q=pg.inner_text('dialog .ask')+' '+pg.inner_text('dialog .sub'); before=ids('a'); pg.tap('.pair >> text=Cancel'); pg.wait_for_timeout(120); ok('deleting on '+where+' asks first, Cancel keeps it',q=='Delete this video from A? It stays on YouTube.' and before==ids('a')=='v,l' and not pg.locator('dialog[open]').count(),q); dots(S,'Delete video'); pg.tap('.pair >> text=Delete'); pg.wait_for_timeout(200); gone=ids('a'); pg.tap('text=Undo'); pg.wait_for_timeout(200); ok('delete and undo on '+where,gone=='l' and ids('a')=='v,l' and pg.evaluate('location.hash')=='#/'+hash,(gone,ids('a')))
        pg.tap(S); pg.wait_for_timeout(120); pg.tap('dialog >> text=Move to'); pg.wait_for_timeout(120); pg.tap('dialog >> .act >> text=B'); pg.wait_for_timeout(200); ok('move on '+where+' keeps me there',ids('b')=='v' and pg.evaluate('location.hash')=='#/'+hash,ids('b')); pg.tap('text=Undo'); pg.wait_for_timeout(200)
    P=lambda: ' '.join(pg.evaluate("[...document.querySelectorAll('.bar')].find(e=>e.checkVisibility()).querySelector('.where').innerText").split())
    LEFT=pg.evaluate("[document.querySelector('.mark').getBoundingClientRect().left]"); arrows=[]
    for h in ('collections','c/a','c/a/l','settings','add','play/a/v/vidFR000001'):
        pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(250); arrows.append(pg.evaluate("[...document.querySelectorAll('.bar')].filter(e=>e.checkVisibility()).map(e=>[e.querySelector('.mark').getBoundingClientRect().left,[...e.querySelectorAll('.mark path,.where path')].filter(x=>x.checkVisibility()&&x.getAttribute('d')==PATHS.next).length>0,[...e.querySelectorAll('path')].some(x=>x.getAttribute('d')==PATHS.back)])[0]"))
    G=[]
    for h in ('','collections','c/a','c/b','c/a/l','settings','add','play/a/v/vidFR000001'):
        pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(200); G.append(pg.evaluate("[...document.querySelectorAll('.gear')].filter(e=>e.checkVisibility()).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.right),Math.round(r.top+r.height/2)]})"))
    ok('settings in the same corner on every page',all(len(g)==1 and g[0][0]==G[0][0][0] and abs(g[0][1]-G[0][0][1])<=1 for g in G),G)
    pg.evaluate("go('c/a')"); pg.wait_for_timeout(150); pg.tap('#view .gear'); pg.wait_for_timeout(200); w=' '.join(pg.inner_text('#view .where').split()); pg.tap('#view .gear'); pg.wait_for_timeout(150); ok('my page from inside a collection: one name on top, the cross goes back there',w=='Settings' and pg.evaluate('location.hash')=='#/c/a',w)
    pg.evaluate("go('play/a/v/vidFR000001')"); pg.wait_for_timeout(500); pg.evaluate('__main.fire(1)'); pg.tap('#p-top .gear'); pg.wait_for_timeout(250); ok('settings from a video: it keeps playing small',pg.evaluate('location.hash')=='#/settings' and pg.evaluate('mini&&!!now')); pg.evaluate('closePlayer()')
    for h in ('','collections','c/a','c/a/l','add'):
        pg.evaluate("h=>go(h)",h); pg.wait_for_timeout(150); pg.tap('#view .gear'); pg.wait_for_timeout(150); lab=pg.get_attribute('#view .gear','aria-label'); pg.tap('#view .gear'); pg.wait_for_timeout(150); ok(f'settings closes back to where I was: {h or "home"}',lab=='Close' and pg.evaluate('location.hash')=='#/'+h,(lab,pg.evaluate('location.hash')))
    pg.evaluate("go('play/a/v/vidFR000001')"); pg.wait_for_timeout(500); pg.evaluate('__main.fire(1)'); pg.tap('#p-top .gear'); pg.wait_for_timeout(200); pg.tap('#view .gear'); pg.wait_for_timeout(200); ok('from a video, closing settings returns to it, still playing',pg.evaluate('location.hash')=='#/play/a/v/vidFR000001' and pg.evaluate('!!now&&!mini&&playing'))
    pg.tap('#p-top .gear'); pg.wait_for_timeout(200); pg.tap('#m-close'); pg.tap('#view .gear'); pg.wait_for_timeout(200); ok('a video I closed does not come back',not pg.evaluate('!!now') and '/play' not in pg.evaluate('location.hash'))
    pg.evaluate("go('c/a')"); pg.evaluate("go('settings')"); pg.wait_for_timeout(100); pg.keyboard.press('Escape'); pg.wait_for_timeout(150); ok('Escape closes settings too',pg.evaluate('location.hash')=='#/c/a')
    ok('top line: logo in one place, arrows one way, on every page',all(x==[LEFT[0],True,False] for x in arrows),(LEFT,arrows))
    pg.evaluate("go('c/a')"); pg.wait_for_timeout(200); pg.tap('.tab.plus'); pg.wait_for_timeout(200); ok('adding from a collection: its name is in the path',P()=='A Add',P()); pg.tap('.where button'); pg.wait_for_timeout(200); ok('and tapping it steps back',pg.evaluate('location.hash')=='#/c/a')
    pg.evaluate("go('play/a/l/plA00000000')"); pg.wait_for_timeout(500); pg.evaluate('__main.fire(1)'); pg.tap('#p-where'); pg.wait_for_timeout(200); ok('the path: the collection opens, the video keeps playing small',pg.evaluate('location.hash')=='#/c/a' and pg.evaluate('mini&&!!now'))
    pg.evaluate('closePlayer()'); pg.evaluate("go('c/a/l')"); pg.wait_for_timeout(200); pg.tap('.where button'); pg.wait_for_timeout(200); a1=pg.evaluate('location.hash'); pg.tap('.mark'); pg.wait_for_timeout(200); ok('the path: playlist to its collection, logo to Home',a1=='#/c/a' and pg.evaluate('location.hash')=='#/',a1)
    words=pg.evaluate("fetch('app.js').then(r=>r.text()).then(t=>/'Remove|Removed'|`Remove/.test(t))"); ok('one word: delete, never remove',words is False)
    pg.evaluate("go('c/a')"); pg.wait_for_timeout(200); pg.tap('[aria-label="Collection options"]'); pg.tap('dialog >> text=Delete collection'); ok('a collection says what goes with it',pg.inner_text('dialog .ask')=='Delete A?' and ' '.join(pg.inner_text('dialog .sub').split())=='Its 3 videos go with it. They stay on YouTube.',pg.inner_text('dialog')); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    # a new collection by name
    CH=lambda: pg.evaluate("[...document.querySelectorAll('.page .chip')].map(e=>(e.ariaPressed=='true'?'*':'')+e.innerText.trim())")
    pg.evaluate("go('')"); pg.wait_for_timeout(150); pg.tap('.tab.plus'); pg.wait_for_timeout(150); ok('Add shows the collections before anything is pasted, one chosen',CH()[0]=='New collection' and CH()[1][0]=='*' and sum(x[0]=='*' for x in CH())==1 and pg.input_value('#f-name')==CH()[1][1:],CH())
    ok('an empty box says where links come from',pg.is_visible('text=tap Share, then Copy link') and pg.get_attribute('.out','href')=='https://www.youtube.com/'); pg.fill('#f-link','french & lessons'); pg.wait_for_timeout(400); ok('words instead of a link: search YouTube for them',pg.get_attribute('.out','href')=='https://www.youtube.com/results?search_query=french%20%26%20lessons',pg.get_attribute('.out','href')); pg.fill('#f-link',''); pg.wait_for_timeout(400)
    pg.tap('.save'); ok('Add is always there; with no link it says so, cursor ready',pg.inner_text('.under .tells')=='Paste a YouTube link first' and pg.evaluate("document.activeElement.id")=='f-link')
    pg.tap('.adding .chip >> text=New collection'); ok('New collection: the box empties, cursor ready, that one filled',pg.input_value('#f-name')=='' and [x for x in CH() if x[0]=='*']==['*New collection'] and pg.evaluate("document.activeElement.id")=='f-name',CH()); pg.fill('#f-link','https://youtu.be/vidFR000001'); pg.wait_for_timeout(600); pg.tap('.save'); ok('no name yet: it says so, cursor in that box',pg.inner_text('.under .tells')=='Name your collection first' and pg.evaluate("document.activeElement.id")=='f-name'); pg.fill('#f-link',''); pg.wait_for_timeout(300)
    pg.fill('#f-name','Songs'); ok('only a name: it adds the collection, with a plus',pg.inner_text('.save').strip()=='Add collection' and pg.locator('.save svg').count()==1); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('and opens it',pg.evaluate("db.collections[0].name")=='Songs' and pg.inner_text('.where h1')=='Songs' and pg.is_visible('text=Nothing here yet'))
    k=pg.evaluate('db.collections.length'); pg.tap('.tab.plus'); pg.tap('.adding .chip >> text=New collection'); pg.keyboard.type('songs'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('the same name means the one there is, never a second one',pg.evaluate('db.collections.length')==k and pg.inner_text('.save')=='Add to Songs' and pg.inner_text('.under .tells')=='Paste a YouTube link first',pg.inner_text('.save'))
    G=lambda: pg.evaluate("db.collections.map(c=>c.name+c.items.length).join()"); g0=G()
    def add1(link,name=None):
        pg.evaluate("go('')"); pg.wait_for_timeout(150); pg.tap('.tab.plus'); pg.wait_for_timeout(150)
        if name: pg.fill('#f-name',name)
        pg.fill('#f-link',link); pg.wait_for_timeout(600); pg.tap('.save'); pg.wait_for_timeout(250)
    add1('https://youtu.be/vidFR000003','Fresh one'); g1=G(); pg.tap('#toast >> text=Undo'); pg.wait_for_timeout(250); ok('after adding, Undo takes it out, with the collection made for it',g1=='Fresh one1,'+g0 and G()==g0 and pg.evaluate('location.hash')=='#/collections' and not pg.locator('#toast.show').count(),(g0,g1,G()))
    add1('https://youtu.be/vidFR000003','Songs'); g1=G(); pg.tap('#toast >> [aria-label=Close]'); pg.wait_for_timeout(300); ok('Close puts the message away, and it stays added',G()==g1!=g0 and not pg.locator('#toast.show').count(),(g0,g1))
    add1('https://youtu.be/vidFR000002','Songs'); pg.evaluate("db.collections.find(c=>c.name=='Songs').name='Tunes';save()"); pg.tap('.card .open >> nth=-1'); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#toast button').click()"); pg.wait_for_timeout(300); ok('Undo while it plays: it stops, and what I changed since stays',G()==g1.replace('Songs','Tunes') and pg.evaluate('!now') and pg.inner_text('.where h1')=='Tunes',(G(),g1,pg.evaluate('location.hash')))
    pg.evaluate("(()=>{const c=db.collections.find(c=>c.name=='Tunes');c.name='Songs';c.items=[];save();go('collections')})()"); pg.wait_for_timeout(200)
    pg.tap('.tab.plus'); pg.tap('.adding .chip >> text=New collection'); pg.fill('#f-name','x'*60); ok('a name stops at 40 characters',len(pg.input_value('#f-name'))==40)
    pg.fill('#f-link','https://www.youtube.com/playlist?list=PLkeptbyowner000'); pg.wait_for_timeout(4200); ok('a playlist its owner keeps on YouTube: said clearly, with what works instead',pg.is_disabled('.save') and pg.inner_text('.found b')=='This playlist plays only on YouTube' and 'one by one' in pg.inner_text('.found .note') and pg.get_attribute('.out','href').endswith('PLkeptbyowner000'),pg.inner_text('.found')); pg.fill('#f-link','https://youtu.be/keptbyowner'); pg.wait_for_timeout(600); ok('a video too',pg.inner_text('.found b')=='This video plays only on YouTube',pg.inner_text('.found'))
    pg.evaluate("go('c/b')"); pg.wait_for_timeout(150); pg.tap('.tab.plus'); pg.fill('#f-link','https://youtu.be/vidFR000001'); pg.wait_for_timeout(600); ok('from inside B: B is chosen',CH()[1]=='*B' and pg.inner_text('.save')=='Add to B',CH())
    pg.tap('.page .chip >> text=A'); ok('already there: says so, cannot add twice',pg.inner_text('.save')=='Already in A' and pg.is_disabled('.save'))
    pg.tap('.page .chip >> text=Songs'); pg.tap('.save'); pg.wait_for_timeout(200); ok('it goes where I chose',pg.evaluate("db.collections.find(c=>c.name=='Songs').items.length")==1 and pg.inner_text('.where h1')=='Songs' and pg.inner_text('#toast').startswith('Added to Songs'),pg.inner_text('#toast'))
    pg.evaluate("go('')"); pg.wait_for_timeout(150); pg.tap('.tab.plus'); pg.wait_for_timeout(150); ok('from Home: the one I added to last is chosen',CH()[1]=='*Songs',CH())
    pg.fill('#f-link','https://youtu.be/vidCH000001'); pg.wait_for_timeout(600); pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('apnatube.v1'));db=Object.assign(blank(),d)})()"); pg.tap('.save'); pg.wait_for_timeout(200); ok('saved even if another tab wrote meanwhile',pg.evaluate("JSON.parse(localStorage.getItem('apnatube.v1')).collections.find(c=>c.name=='Songs').items.length")==2)
    pg.evaluate("(()=>{window.__k=JSON.stringify(db);db.collections=[];save();go('collections');route()})()"); pg.wait_for_timeout(200); pg.tap('.blank .btn'); ok('no collections: the button goes straight to naming one',pg.evaluate("document.activeElement.id")=='f-name'); pg.keyboard.type('First'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); ok('named before any video',pg.evaluate("db.collections.map(c=>c.name).join()")=='First'); pg.evaluate("(()=>{replaceLibrary(JSON.parse(__k));go('')})()"); pg.wait_for_timeout(150)
    pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('apnatube.v1'));d.days={'2026-12-25':900};localStorage.setItem('apnatube.v1',JSON.stringify(d))})()"); pg.goto('about:blank'); pg.goto(URL+'#/collections'); pg.wait_for_timeout(250); pg.evaluate('save()'); ok('watching time is no longer counted, and old counts are dropped',not pg.is_visible('text=this week') and pg.evaluate("!localStorage.getItem('apnatube.v1').includes('days')") and pg.evaluate('db.collections.length')>0)
    # a fresh start
    pg.evaluate("(()=>{localStorage.setItem('apnatube.v1.copy',JSON.stringify(db));localStorage.setItem('apnatube.theme','dark');document.documentElement.dataset.theme='dark';db.manual=true;save();go('settings')})()"); was=pg.evaluate("JSON.stringify([db.collections.map(c=>[c.name,c.items]),db.seen,db.manual])"); pg.wait_for_timeout(200)
    pg.tap('text=Reset everything'); ok('reset everything asks first',pg.inner_text('dialog .ask')=='Reset everything?'); pg.tap('.pair >> text=Cancel'); pg.wait_for_timeout(120); ok('Cancel keeps it all',pg.evaluate("db.collections.length")>0)
    pg.tap('text=Reset everything'); pg.tap('.pair >> text=Reset'); pg.wait_for_timeout(250); left=pg.evaluate("[db.collections.length,Object.keys(db.seen).length,Object.keys(db.videos).length,!!db.manual,document.documentElement.dataset.theme||'',Object.keys(localStorage).join()]"); ok('a fresh start, copies gone too',left==[0,0,0,False,'','apnatube.v1'] and pg.is_visible('text=Get started'),left)
    pg.tap('#toast >> text=Undo'); pg.wait_for_timeout(250); ok('undo brings everything back',pg.evaluate("JSON.stringify([db.collections.map(c=>[c.name,c.items]),db.seen,db.manual])")==was and pg.evaluate("document.documentElement.dataset.theme")=='dark')
    pg.evaluate("go('')"); pg.wait_for_timeout(200); dots('[aria-label^="Options for Lesson 1"]','Mark as watched'); ok('on Home a playlist card marks only the video it shows',pg.evaluate("[!!vid('plA00000000').done,!!vid('plA00000001').done]")==[True,False])
    b.close()
# A phone on its side: the video as large as it goes. YouTube's player is never covered or blocked.
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
        for w,hh in ((667,375),(852,393),(844,340),(915,412)):
            c=b.new_context(viewport={'width':w,'height':hh},is_mobile=True,has_touch=True,service_workers='block'); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(250)
            pg.evaluate("(()=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()});db.collections=[{id:'a',name:'Movies',items:[v('v','vidFR000001'),v('w','vidCH000001')]}];save();go('play/a/v/vidFR000001')})()"); pg.wait_for_timeout(500)
            B=lambda s: pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}",s); v,m=B('#screen'),B('#p-top .mark')
            fits=v[1]>=0 and v[3]<=hh+1 and v[0]>=0 and v[2]<=w; big=(v[3]-v[1]>=hh-1) or (v[2]-v[0]>=w-121); ok(f'sideways {eng} {w}x{hh}: all of the video, as large as it goes, logo and settings beside it',fits and big and m[2]<=v[0] and B('#p-top .gear')[0]>=v[2] and B('#p-top .gear')[2]<=w,(v,m,B('#p-top .gear')))
            hit=pg.evaluate("([l,t,r,b])=>[[.5,.5],[.02,.05],[.98,.05],[.02,.95],[.98,.95]].every(([x,y])=>document.elementFromPoint(l+(r-l)*x,t+(b-t)*y).tagName=='IFRAME')",v); ok('every part of the player can be touched',hit and pg.evaluate("[...document.querySelectorAll('*')].every(e=>getComputedStyle(e).pointerEvents!='none'||!e.contains(document.querySelector('#screen iframe')))")); ok('no errors',not errs,errs); c.close()
        b.close()
# Profiles. A stand-in server that keeps the same rules as supabase/: versions, conflicts, passcodes, one-time codes, only 'pub' collections shown.
import base64 as b64,copy,itertools
class Server:
    def __init__(s): s.P={}; s.S={}; s.n=itertools.count(1); s.down=False; s.calls=[]
    def open(s,u): k='t%d'%next(s.n); s.S[k]=u; return {'access':k,'refresh':'r'+k,'until':int(time.time())+3600}
    def code(s): return ('K7QF2MXR%04d'%next(s.n)).replace('0','A').replace('1','B')
    def end(s,u,but=None):
        for k in [k for k,v in s.S.items() if v==u and k!=but]: del s.S[k]
    def fn(s,b,who):
        P=s.P; u=b.get('username'); rule=lambda p: len(p)>=8
        if b['do']=='free': return (409,{'error':'taken','ideas':[u[:16]+'_42',u[:16]+'77',u[:16]+'_19']}) if u in P else (200,{'free':True})
        if b['do']=='who': return (200,{'ok':True}) if u in P else (404,{'error':'nobody'})
        if b['do']=='check': return (200,{'ok':True}) if u in P and b['code'].replace(' ','') in (P[u]['code'],P[u].get('before')) else (401,{'error':'wrong code'})
        if b['do']=='make':
            if u in P: return 409,{'error':'taken'}
            if not rule(b['passcode']): return 400,{'error':'rule'}
            if b['passcode'].lower().startswith('password'): return 400,{'error':'easy'}
            c=s.code(); P[u]={'pass':b['passcode'],'code':c,'v':0,'d':None}; return 200,{'username':u,'code':c,'session':s.open(u)}
        if b['do']=='in': return (200,{'username':u,'session':s.open(u)}) if u in P and P[u]['pass']==b['passcode'] else (401,{'error':'wrong'})
        if b['do']=='reset':
            if u not in P or b['code'].replace(' ','') not in (P[u]['code'],P[u].get('before')): return 401,{'error':'wrong code'}
            cur=b['code'].replace(' ','')==P[u]['code']; P[u]['before']=P[u]['code'] if cur else None; P[u]['pass']=b['passcode']; P[u]['code']=s.code(); s.end(u); return 200,{'username':u,'code':P[u]['code'],'session':s.open(u)}
        if b['do']=='report': return 200,{'ok':True}
        if who not in P: return 401,{'error':'signed out'}
        if b['do']=='code':
            if not b.get('fresh') and not P[who].pop('early',None): return 200,{'code':P[who]['code']}
            P[who]['before']=P[who]['code']; P[who]['code']=s.code(); return 200,{'code':P[who]['code'],'renewed':True}
        if b['do']=='passcode': P[who]['pass']=b['passcode']; s.end(who); return 200,{'username':who,'session':s.open(who)}
        if P[who]['pass']!=b['old']: return 401,{'error':'wrong'}
        if b['do']=='delete': del P[who]; s.end(who); return 200,{'ok':True}
    def __call__(s,r):
        u=r.request.url
        if 'supabase.co' not in u: return handler(r)
        if r.request.method=='OPTIONS': return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'})
        if s.down: return r.abort()
        b=json.loads(r.request.post_data or '{}'); who=s.S.get((r.request.headers.get('authorization') or '')[7:]); s.calls.append((u.split('.co')[1],b)); st,j=404,{}
        if '/functions/' in u: st,j=s.fn(b,who)
        elif 'refresh_token' in u: k=b['refresh_token'][1:]; st,j=(200,(lambda x:{'access_token':x['access'],'refresh_token':x['refresh'],'expires_at':x['until']})(s.open(s.S.pop(k)))) if k in s.S else (400,{})
        elif 'logout' in u: s.S.pop((r.request.headers.get('authorization') or '')[7:],None); st,j=200,{}
        elif 'apnatube_page' in u:
            p=s.P.get(b['who']); d=p and p['d']; L=[{'id':c['id'],'name':c['name'],'items':[{k:v for k,v in i.items() if k!='added'} for i in c['items'] if i.get('hide') is not True],'videos':{}} for c in (d or {}).get('collections',[]) if c.get('pub') is True and any(i.get('hide') is not True for i in c['items'])]; st,j=200,({'username':b['who'],'name':'','collections':L} if L else None)
        elif not who: st,j=403,{'message':'signed out'}
        elif 'apnatube_load' in u: p=s.P[who]; st,j=200,{'username':who,'version':p['v'],'data':p['d'] if p['v']!=b['known'] and p['d'] else None}
        elif 'apnatube_save' in u:
            p=s.P[who]
            if p['v']!=b['base']: st,j=200,{'ok':False,'version':p['v'],'data':p['d']}
            else: p['v']+=1; p['d']=json.loads(json.dumps(b['data'],sort_keys=True)); st,j=200,{'ok':True,'version':p['v']}
        r.fulfill(status=st,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(j))
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); sv=Server(); errs=[]
        def device(w=390,h=844,start=''):
            c=b.new_context(viewport={'width':w,'height':h},service_workers='block',has_touch=w<700); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.route('**/*',sv); g.goto(URL+start); g.wait_for_timeout(250); return g
        def fill(g,**k):
            for n,v in k.items(): g.fill(f'.form input[name={n}]',v)
        H=lambda g: g.evaluate('location.hash'); W=lambda g,ms=700: g.wait_for_timeout(ms); names=lambda g: sorted(g.evaluate("db.collections.map(c=>c.name)")); synced=lambda g: (g.evaluate('sync()'),W(g,200))
        seed="(()=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()});db.collections=[{id:'a',name:'Prayers',items:[v('v','vidCH000001')]},{id:'b',name:'Secret plans',items:[v('w','vidFR000001')]}];db.seen={vidCH000001:{t:7,d:20,rep:{on:true,m:'count',n:11,k:4,heard:0}}};save();route()})()"
        N=device(); vis=lambda g: g.evaluate("[...document.querySelectorAll('button,a')].filter(e=>e.checkVisibility()).map(e=>e.innerText.trim())")
        ok(f'landing {eng}: one line, one film, one button, and Log in',vis(N)==['Log in','Get started'] and N.locator('.film').count()==1 and N.is_hidden('#tabs') and N.evaluate('document.documentElement.scrollHeight<=innerHeight'),vis(N)); ok('the film plays by itself',N.evaluate("document.getAnimations().filter(a=>a.playState==='running').length>8"))
        N.click('text=Get started'); W(N,150); ok('get started: sign up, still no menu',N.inner_text('#view h1')=='Choose a username' and N.is_hidden('#tabs')); N.click('text=Log in instead'); W(N,100); ok('or log in, with a way to a new passcode',N.inner_text('#view h1')=='Welcome back' and N.is_visible('text=Forgot passcode?')); Y=lambda s: N.evaluate("s=>Math.round(document.querySelector(s).getBoundingClientRect().top)",s); y1=Y('.save'); ok('Forgot passcode is under its box, the main button after it',Y('[name=passcode]')<Y('.help')<y1); N.evaluate("go('add')"); W(N,150); ok('on a phone the main button is as low as on Add',N.viewport_size['width']>500 or abs(Y('.save')-y1)<=1,(y1,Y('.save'))); N.evaluate("go('');go('profile/in')"); W(N,150); N.click('#view .gear'); W(N,100); ok('the cross goes back to the first page',N.locator('.film').count()==1); skip(N); W(N,150); ok('skip: straight to the first video, and it does not ask again',N.locator('text=Add a link').count()==1 and N.is_visible('#tabs') and (N.reload(),W(N,200),N.locator('.film').count())[2]==0)
        A=device(); A.evaluate(seed); ok('someone with a library never sees it',A.locator('.film').count()==0); ok(f'profile {eng}: works without one, nothing is sent',not sv.calls)
        A.evaluate("go('settings')"); ok('one door for profile and settings',A.locator('.pair .btn').all_inner_texts()==['Log in','Sign up'] and A.inner_text('#view h1')=='Settings' and A.locator('text=Appearance').count()==1); A.click('.pair >> text=Sign up'); W(A,200); btn=lambda g: g.is_enabled('.form .save'); hint=lambda g: g.inner_text('.tells').strip()
        fill(A,username='Pritesh Kabra'); ok('a name tidies itself',A.input_value('[name=username]')=='pritesh_kabra' and hint(A)=='apnatube.vercel.app/@pritesh_kabra',hint(A)); A.click('.form .save'); W(A,300); ok('a free name: next, the passcode',H(A)=='#/profile/choose' and A.input_value('[name=username]')=='pritesh_kabra' and A.evaluate('document.activeElement.name')=='passcode',H(A))
        res=[(fill(A,passcode=x),btn(A),hint(A))[1:] for x in ('blue','blue-42','blueriver','two blue rivers','नमस्ते दुनिया')]; ok('one rule: 8 or more characters, and quiet while typing',res==[(False,''),(False,'')]+[(True,'')]*3 and A.inner_text('.lead')=='Use 8 or more characters.',res)
        fill(A,passcode='Password@12'); A.click('.form .save'); W(A,300); ok('an easy one: the server says so, and the cursor is back in the box',hint(A)=='Pick a passcode that is harder to guess' and A.evaluate('document.activeElement.name')=='passcode',hint(A))
        fill(A,passcode='Blue-river-42'); A.click('.form .save'); W(A); code=sv.P['pritesh_kabra']['code']
        ok('save and share, side by side, each with its picture',A.locator('.step .pair .btn').all_inner_texts()==['Share','Save'] and A.locator('.step .pair .btn svg').count()==2); ok('then the access code as a picture',H(A)=='#/profile/code' and A.locator('canvas.picture').count()==1 and code[:4] in A.get_attribute('canvas','aria-label'),H(A))
        ok('the library is in the profile: collections, progress, repeat count',[c['name'] for c in sv.P['pritesh_kabra']['d']['collections']]==['Prayers','Secret plans'] and sv.P['pritesh_kabra']['d']['seen']['vidCH000001']['rep']['k']==4)
        ok('the passcode is never kept on the device','Blue-river-42' not in A.evaluate('JSON.stringify(localStorage)'))
        A.click('text=Continue'); W(A,200); ok('continue: back to where I was, with a small dot as a reminder',H(A) in ('','#/') and A.locator('#view .initial.dot').count()==1,H(A)); A.click('#view .gear'); W(A,200); ok('not saved yet: one quiet line asks',A.locator('text=Save your access code').count()==1 and H(A)=='#/settings' and A.inner_text('#view .who')=='pritesh_kabra'); A.click('text=Save your access code'); W(A,300)
        with A.expect_download() as dl: A.click('.step .btn >> text=Save')
        raw=open(dl.value.path(),'rb').read(); ok('the picture is saved: a 1080 by 681 PNG, easy to find by name',raw[:8]==b'\x89PNG\r\n\x1a\n' and int.from_bytes(raw[16:20],'big')==1080 and int.from_bytes(raw[20:24],'big')==681 and dl.value.suggested_filename=='ApnaTube access code pritesh_kabra.png'); A.click('text=Continue'); W(A,200); A.evaluate("go('settings')"); W(A,150); ok('then the line and the code are gone from the device',A.locator('text=Save your access code').count()==0 and code not in A.evaluate('JSON.stringify(localStorage)'))
        NU=device(); NU.click('text=Get started'); fill(NU,username='brand_new'); NU.click('.form .save'); W(NU,300); fill(NU,passcode='blue river 42'); NU.click('.form .save'); W(NU,700); top=NU.locator('.pair .btn').first.bounding_box()['y']
        with NU.expect_download(): NU.click('.pair >> text=Save')
        W(NU,150); ok('someone new: saving changes nothing on the screen',NU.locator('.pair .btn').all_inner_texts()==['Share','Save'] and abs(NU.locator('.pair .btn').first.bounding_box()['y']-top)<1 and NU.inner_text('.step .more')=='Continue' and NU.inner_text('.step h1')=='Save your access code'); NU.click('text=Continue'); W(NU,200); ok('continue opens Home, with the code gone from the device',H(NU) in ('','#/') and NU.is_visible('text=Add a link') and NU.evaluate('!me.code'),H(NU)); NU.context.close(); sv.P.pop('brand_new')
        # another device, by address
        B=device(1280,800,'#/profile/in'); fill(B,username='pritesh_kabra',passcode='wrong-one-1'); B.click('.form .save'); W(B,300); ok('a wrong passcode says so kindly',hint(B).startswith('That does not match'),hint(B)); fill(B,passcode='Blue-river-42'); B.keyboard.press('Enter'); W(B)
        ok('sign in: everything is there',H(B) in ('','#/') and names(B)==['Prayers','Secret plans'] and B.evaluate("db.seen.vidCH000001.rep.k")==4 and B.evaluate("db.seen.vidCH000001.t")==7,(H(B),names(B)))
        A.evaluate("db.collections.find(c=>c.id==='a').items.push({id:'n1',type:'video',yt:'vidSQ000001',added:1});save()"); B.evaluate("db.collections.push({id:'z',name:'From the Mac',items:[]});db.seen.vidFR000001={t:9,d:20};save()"); W(A,1900); W(B,400); synced(A); synced(B); synced(A)
        ok('two devices at once: both changes stay on both',names(A)==names(B)==['From the Mac','Prayers','Secret plans'] and A.evaluate("col('a').items.length")==B.evaluate("col('a').items.length")==2 and A.evaluate("db.seen.vidFR000001.t")==9,(names(A),names(B)))
        I=lambda g: g.evaluate("col('a').items.map(i=>i.yt).join()"); i0=I(A)
        for g,y in ((A,'bothsides01'),(B,'bothsides02')): g.evaluate("y=>{for(const v of [y,'bothsides03'])col('a').items.push({id:uid(),type:'video',yt:v,added:Date.now()});save()}",y)
        synced(A); synced(B); synced(A); ok('both add to the same collection: both stay, the same video only once',I(A)==I(B) and sorted(I(A).split(','))==sorted(i0.split(',')+['bothsides01','bothsides02','bothsides03']),(i0,I(A),I(B)))
        A.evaluate("(()=>{const c=col('a');undoable('Video deleted',()=>{c.items=c.items.filter(i=>i.yt!=='bothsides01')})})()"); B.evaluate("(()=>{col('a').items.push({id:uid(),type:'video',yt:'bothsides04',added:1});save()})()"); synced(B); synced(A); m1=I(A); A.evaluate("document.querySelector('#toast button').click()"); W(A,200); synced(A); synced(B)
        ok('Undo brings back mine and keeps what the other device added','bothsides04' in m1 and 'bothsides01' not in m1 and I(A)==I(B) and 'bothsides01' in I(A) and 'bothsides04' in I(A),(m1,I(A),I(B)))
        A.evaluate("(()=>{const c=col('a');c.items=c.items.filter(i=>!i.yt.startsWith('bothsides'));save()})()"); synced(A); synced(B); ok('and deleted on one goes on both',I(A)==I(B)==i0,(i0,I(A),I(B)))
        A.evaluate("db.collections=db.collections.filter(c=>c.id!=='z');save()"); synced(A); synced(B); synced(A); ok('deleted on one, gone on both',names(A)==names(B)==['Prayers','Secret plans'],(names(A),names(B)))
        sv.down=True; A.evaluate("db.collections.push({id:'o',name:'Made offline',items:[]});save()"); synced(A); sv.down=False; A.evaluate("dispatchEvent(new Event('online'))"); W(A); synced(B); ok('made offline, saved once online','Made offline' in names(B))
        A.reload(); W(A); ok('still signed in after a reload',A.evaluate('me&&me.username')=='pritesh_kabra')
        k=A.evaluate('me.access'); A.evaluate("me.until=1;keepMe()"); synced(A); ok('an old pass renews itself',A.evaluate('me&&me.access')!=k and A.evaluate('!!me'))
        # my page
        A.evaluate("go('profile/page')"); W(A,200); ok('every collection starts private',A.locator('.page [aria-checked=true]').count()==0); V=device(start='#/@pritesh_kabra'); ok('and a page with nothing to show gives nothing away',V.inner_text('.blank b')=='Nothing to show yet' and 'Prayers' not in V.inner_text('body'))
        A.click('[role=switch][aria-label="Show Prayers"]'); W(A,900); V.reload(); W(V); body=V.inner_text('body'); ok('shown: a visitor without a profile sees it, and only it','Prayers' in body and 'Secret' not in body and 'Hanuman Chalisa' in body,body[:200])
        sent=json.dumps([c for c in sv.calls if 'page' in c[0]]); ok('a visitor sends only the name','pritesh_kabra' in sent and 'seen' not in sent)
        V.click('.card .open >> nth=0'); W(V,500); ok('a visitor can play it',H(V).startswith('#/play/@pritesh_kabra.a/') and V.evaluate("!!now")); V.click('#p-where'); W(V,300); ok('and the name leads back to the page',H(V)=='#/@pritesh_kabra'); 
        if V.evaluate('!!now'): V.evaluate('closePlayer()')
        ok('a visitor has the same menu as everyone, and a plus on every video',V.is_visible('#tabs') and V.locator('.card .icon[aria-label^="Add "]').count()==V.locator('.card').count()>0 and V.inner_text('.shelf-head .text')=='Add all')
        V.click('.shelf-head .text'); W(V,250); ok('all of it: Add asks where it goes, name filled in',H(V)=='#/add' and V.input_value('#f-name')=='Prayers' and V.input_value('#f-link')=='Prayers' and V.inner_text('.offer .meta')=='2 videos',V.inner_text('.page')); V.click('.save'); W(V,250); ok('then back to the same page, ticked, with the menu to my own',H(V)=='#/@pritesh_kabra' and V.inner_text('.shelf-head .text')=='Added' and V.locator('.card .icon[aria-label^="Added"]').count()==2 and V.is_visible('#tabs'),H(V)); ok('and add it, as a private copy of their own',names(V)==['Prayers'] and V.evaluate("db.collections[0].id!=='a'&&!db.collections[0].pub&&!db.collections[0].guest&&db.collections[0].items.length===2"))
        ok('someone new knows what it is, and is offered to keep it only after adding','curated by pritesh_kabra' in V.inner_text('.lead') and V.inner_text('.end button >> nth=0')=='Sign up to keep yours on every device'); V.click('.end button >> nth=0'); W(V,200); ok('and that opens the right page',H(V)=='#/profile'); V.evaluate("go('@pritesh_kabra')")
        # each video on its own, inside a collection that is shown
        got=lambda: V.evaluate("guests.flatMap(c=>c.items.map(i=>i.yt))"); A.evaluate("go('profile/page')"); W(A,150); A.click('.two >> text=Prayers'); W(A,200); sw=A.locator('.page [role=switch]'); ok('inside a shown collection every video starts on',H(A)=='#/profile/page/a' and sw.count()==3 and [x.get_attribute('aria-checked') for x in sw.all()]==['true']*3,H(A))
        sw.nth(1).click(); W(A,900); V.reload(); W(V); ok('one turned off: gone for visitors, the other stays',got()==['vidSQ000001'],got()); ok('its name is nowhere in what they get','vidCH000001' not in V.evaluate("JSON.stringify(pages)")); ok('it stays in my own library',A.evaluate("col('a').items.length")==2)
        A.evaluate("go('profile/page')"); W(A,150); ok('the list says how much is shown',A.inner_text('.two .sub >> nth=0')=='1 of 2 shown',A.inner_text('.two .sub >> nth=0')); synced(B); ok('and it is the same on my other device',B.evaluate("col('a').items.filter(i=>i.hide).length")==1)
        A.evaluate("go('profile/page/a')"); W(A,150); A.click('.page [role=switch] >> nth=2'); W(A,900); V.reload(); W(V); ok('all turned off: the page is empty, like a private one',V.locator('.blank').count()==1); A.click('.page [role=switch] >> nth=2'); A.click('.page [role=switch] >> nth=0'); W(A,900); V.reload(); W(V); ok('collection off: nothing in it is seen, whatever its videos say',V.locator('.blank').count()==1 and A.locator('.page [role=switch]').count()==1)
        A.click('.page [role=switch] >> nth=0'); W(A,900); V.reload(); W(V); ok('on again: my choices are still there',got()==['vidSQ000001'],got()); A.click('.page [role=switch] >> nth=1'); A.evaluate("go('profile/page')"); W(A,200)
        A.click('[role=switch][aria-label="Show Prayers"]'); W(A,900); V.reload(); W(V); ok('switched off: gone for visitors at once',V.locator('.blank').count()==1)
        # passcode and access code
        # logged in on one device, passcode forgotten, now on another one: every way out must work
        A.evaluate("me.code=null;keepMe();go('settings')"); W(A,200); A.click('text=Manage account'); W(A,200); A.click('.line >> text=Access code'); W(A,400); ok('a device that is logged in shows the access code, the same one, without asking',H(A)=='#/profile/code' and A.locator('input').count()==A.locator('.keys').count() and code[:4]+' '+code[4:8] in A.get_attribute('canvas','aria-label') and sv.P['pritesh_kabra']['code']==code,H(A))
        says=lambda g: (g.inner_text('.step h1'),g.inner_text('.step .lead')); ok('looking at it again: mine, nothing new to save',says(A)[0]=='Your access code' and A.inner_text('.step .more')=='Get a new access code',says(A))
        sv.P['pritesh_kabra']['early']=1; A.evaluate("go('profile/access');go('profile/code')"); W(A,400); ok('an account from before: it says that this one is new',says(A)==('Save your new access code','It replaces the one you had.') and A.inner_text('.step .more')=='Continue',says(A)); code=sv.P['pritesh_kabra']['code']; A.evaluate("go('settings')"); W(A,150); ok('and waits to be saved',A.is_visible('text=Save your access code')); A.evaluate('me.code=null;delete me.renewed;keepMe()')
        F=device(start='#/profile/reset'); fill(F,username='pritesh_kabra'); F.click('.form .save'); W(F,300); ok('the other device says where to find it','Open Account on a device where you are logged in' in F.inner_text('.aid')); F.context.close()
        sv.down=True; A.evaluate("go('profile/access');go('profile/code')"); W(A,400); ok('no internet: it says so and goes back',H(A)=='#/profile/access' and A.is_visible('#toast.show'),H(A)); sv.down=False
        A.evaluate("go('profile/access')"); W(A,150); A.click('.line >> text=New passcode'); W(A,200); ok('a new passcode asks only for the new one',A.locator('.form input').count()==1); fill(A,passcode='Green-hill-77'); A.click('.form .save'); W(A); synced(B); W(B,200)
        ok('the access code stays, and it says so',sv.P['pritesh_kabra']['pass']=='Green-hill-77' and sv.P['pritesh_kabra']['code']==code and 'Your access code stays the same' in A.inner_text('#toast') and H(A)=='#/settings',(H(A),A.inner_text('#toast')))
        A.evaluate("go('profile/code')"); W(A,400); A.click('text=Get a new access code'); W(A,500); new=sv.P['pritesh_kabra']['code']; ok('asked for a new one: it says that it is new, also after a reload',new!=code and says(A)==('Save your new access code','It replaces the one you had.') and new[:4]+' '+new[4:8] in A.get_attribute('canvas','aria-label') and (A.reload() or True) and (W(A,600) or True) and says(A)[0]=='Save your new access code',says(A))
        ok('new passcode: this device stays, the others sign in again',A.evaluate('!!me') and not B.evaluate('!!me') and names(B)!=[],(A.evaluate('!!me'),B.evaluate('!!me')))
        A.evaluate("go('profile/delete')"); W(A,200); fill(A,old='nope-nope-1'); A.click('.form .save'); W(A,300); ok('only deleting asks for the passcode, with a way out if it is forgotten',A.evaluate('!!me') and 'pritesh_kabra' in sv.P and A.is_visible('text=Forgot passcode?')); A.click('text=Forgot passcode?'); W(A,200); ok('and that leads to a new one',H(A)=='#/profile/passcode')
        B.evaluate("go('profile/reset')"); W(B,200); fill(B,username='nobody_at_all'); B.click('.form .save'); W(B,300); ok('forgot passcode: first the username, and it says if there is none',hint(B).startswith('No account has that username') and H(B)=='#/profile/reset',hint(B))
        B.evaluate("go('profile/reset-new')"); W(B,300); ok('no step can be jumped over',H(B)=='#/profile/reset',H(B)); fill(B,username='pritesh_kabra'); B.click('.form .save'); W(B,300); ok('then only the access code',H(B)=='#/profile/reset-code' and B.locator('[name=passcode]').count()==0); fill(B,code='ABCDEFGH2345'); B.click('.form .save'); W(B,300); ok('a wrong code is told before the next step',hint(B).startswith('Wrong access code') and H(B)=='#/profile/reset-code' and B.evaluate('document.activeElement.name')=='code',hint(B))
        fill(B,code=new.lower()); ok('a code tidies itself',B.input_value('[name=code]')==new[:4]+' '+new[4:8]+' '+new[8:]); B.click('.form .save'); W(B,300); ok('the right code: a new screen for the new passcode',H(B)=='#/profile/reset-new' and B.evaluate('!me') and sv.P['pritesh_kabra']['pass']=='Green-hill-77',H(B)); fill(B,passcode='Red-kite-905'); B.click('.form .save'); W(B); ok('the code sets a new passcode and signs in, with a fresh code',sv.P['pritesh_kabra']['pass']=='Red-kite-905' and B.evaluate('!!me') and H(B)=='#/profile/code' and sv.P['pritesh_kabra']['code']!=new); ok('after a forgotten passcode it says so as well',says(B)==('Save your new access code','It replaces the one you had.'),says(B)); ok('nothing was lost or doubled on the way',names(B)==['Made offline','Prayers','Secret plans'],names(B))
        ok('used once: a new one took its place',sv.P['pritesh_kabra']['code']!=new and sv.P['pritesh_kabra']['before']==new)
        TK=device(start='#/profile'); fill(TK,username='pritesh_kabra'); TK.click('.form .save'); W(TK,300); ideas=TK.locator('.ideas .chip').all_inner_texts(); ok('a taken name is told at once, with free ones to tap',TK.inner_text('.tells').startswith('That username is taken') and TK.evaluate('document.activeElement.name')=='username' and len(ideas)==3 and H(TK)=='#/profile',TK.inner_text('.tells')); TK.click('.ideas .chip >> nth=0'); ok('a tap fills it in',TK.input_value('[name=username]')==ideas[0]); TK.click('.form .save'); W(TK,300); TK.click('text=Change'); W(TK,200); ok('change: back to the name, still there',H(TK)=='#/profile' and TK.input_value('[name=username]')==ideas[0])
        fill(TK,username='late_name'); TK.click('.form .save'); W(TK,300); sv.P['late_name']={'pass':'x','code':'x','v':0,'d':None}; fill(TK,passcode='Blue-river-42'); TK.click('.form .save'); W(TK,400); ok('taken a second before me: back to choosing a name',H(TK)=='#/profile' and TK.evaluate('!me'),H(TK)); del sv.P['late_name']
        # someone with a library of their own opens another person's page
        B.evaluate("(()=>{col('a').pub=true;save()})()"); synced(B); L=device()
        L.evaluate("(()=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()});db.collections=[{id:'a',name:'Mine with the same id',items:[v('v','vidFR000001')]},{id:'q',name:'prayers ',items:[v('q1','vidCH000001')]}];db.seen={vidFR000001:{t:5,d:20}};db.last={c:'a',i:'v',v:'vidFR000001'};save();go('@pritesh_kabra')})()"); W(L); lib=lambda: L.evaluate("JSON.stringify([db.collections,db.last])"); was=lib()
        ok("another person's page: my own library is not shown on it",'Mine with' not in ' '.join(L.locator('#view h2').all_inner_texts()) and L.locator('.shelf').count()==1)
        L.click('.shelf .card .open >> nth=1'); W(L,500); ok('playing there never touches my library or my Home',lib()==was and L.evaluate("now.C.guest")=='@pritesh_kabra' and L.evaluate("now.v")=='vidSQ000001',lib()); L.reload(); W(L,900); ok('a reload there opens the same video again',H(L).startswith('#/play/@pritesh_kabra.a/') and L.evaluate("now&&now.v")=='vidSQ000001',H(L)); L.evaluate("closePlayer();go('@pritesh_kabra')"); W(L)
        L.click('.shelf-head .text'); W(L,250); L.click('.save'); W(L,250); ok('adding joins my collection of that name, without doubles',L.evaluate("db.collections.length")==2 and L.evaluate("col('q').items.map(i=>i.yt).join()")=='vidCH000001,vidSQ000001' and L.inner_text('.shelf-head .text')=='Added'); L.click('#toast button'); W(L,150); ok('and Undo takes it out',L.evaluate("col('q').items.length")==1 and L.inner_text('.shelf-head .text')=='Add all')
        L.click('.card .icon[aria-label^="Add "] >> nth=0'); W(L,700); ok('one video: the same Add page, my collections to choose from',H(L)=='#/add' and L.locator('.adding .chip').count()==3 and L.inner_text('.where').replace(chr(10),' ').strip().endswith('Add'),L.inner_text('.page')); L.click('.adding .chip >> nth=-1'); L.click('.save'); W(L,250); ok('goes where I chose, and I am back on the page',H(L)=='#/@pritesh_kabra' and sum(L.evaluate("db.collections.map(c=>c.items.length)"))==3,L.evaluate("db.collections.map(c=>c.items.length)")); L.click('#toast button'); W(L,200)
        L.click('.shelf .card .open >> nth=1'); W(L,500); ok('it can be added while it plays',L.is_visible('#p-add')); L.evaluate("playing=true;document.querySelector('#p-add').click()"); W(L,700); cover=L.evaluate("(()=>{const a=document.querySelector('.save').getBoundingClientRect(),b=document.querySelector('#player').getBoundingClientRect();return mini&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top})()"); L.evaluate("toast('Hello there',()=>{})"); W(L,300); lies=L.evaluate("(()=>{const a=document.querySelector('#toast').getBoundingClientRect(),b=document.querySelector('#player .screen').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top})()"); ok('the small player never covers the main button, and no message lies on the video',L.evaluate('mini') and not cover and not lies,(cover,lies)); L.evaluate("document.querySelector('#toast [aria-label=Close]').click();closePlayer();go('@pritesh_kabra')"); W(L,300)
        L.click('.shelf-head .text'); W(L,250); L.click('.save'); W(L,250); L.reload(); W(L); ok('coming back later it still says added',L.inner_text('.shelf-head .text')=='Added'); sv.down=True; L.evaluate("route()"); W(L,300); ok('no internet: the page stays',L.locator('.shelf').count()==1); L.reload(); W(L,400); ok('and a fresh start offers to try again',L.inner_text('.blank .btn')=='Try again'); sv.down=False
        L.evaluate("go('@nobody_here')"); W(L,400); x=L.inner_text('#view .blank'); L.evaluate("go('@<img src=x>')"); W(L,300); ok('a name that does not exist looks the same as a private one','Nothing to show yet' in x and L.locator('#view img').count()==0)
        L.evaluate("go('profile/in')"); W(L,150); fill(L,username='pritesh_kabra',passcode='Red-kite-905'); L.click('.form .save'); W(L,900); ok('signing in with videos here: same names become one, the rest comes along',sorted(n.strip().lower() for n in names(L))==['made offline','mine with the same id','prayers','secret plans'] or sorted(n.strip().lower() for n in names(L))==['made offline','prayers','secret plans'],names(L)); L.evaluate("go('@pritesh_kabra')"); W(L,400); ok('on my own page there is nothing to add or report',L.locator('.shelf-head .text').count()==0 and L.locator('text=Report').count()==0)
        L.context.close(); B.evaluate("sync()"); W(B,500)
        # leaving
        B.evaluate("go('settings')"); W(B,200); ok('my initial in the corner',B.evaluate("(go(''),document.querySelector('#view .gear').innerText)").lower()=='p'); B.evaluate("go('settings')"); W(B,100); sv.down=True; B.click('.line >> text=Log out'); W(B,400); ok('no internet: does not sign out and lose anything',B.evaluate('!!me')); sv.down=False; B.click('.line >> text=Log out'); W(B); kept=sorted(c['name'] for c in sv.P['pritesh_kabra']['d']['collections']); ok('sign out: this device is clean, the profile keeps everything',not B.evaluate('!!me') and names(B)==[] and len(kept)>=3)
        B.evaluate("go('profile/in')"); W(B,200); fill(B,username='pritesh_kabra',passcode='Red-kite-905'); B.click('.form .save'); W(B); ok('sign in again: all of it is back',names(B)==kept,names(B))
        A.evaluate("sync()"); W(A,300); A.evaluate("go('profile')"); W(A,200); fill(A,username='someone_else'); A.click('.form .save'); W(A,300); fill(A,passcode='Yellow-boat-3'); A.click('.form .save'); W(A); ok("another person's profile never takes this library",sv.P['someone_else']['d'] is None or sv.P['someone_else']['d']['collections']==[],sv.P['someone_else'])
        B.evaluate("go('profile/delete')"); W(B,200); fill(B,old='Red-kite-905'); B.click('.form .save'); W(B); ok('delete profile: gone from the server, collections stay here','pritesh_kabra' not in sv.P and names(B)==kept and not B.evaluate('!!me'))
        ok('no errors',not errs,errs); b.close()
# Plain addresses, as people share and type them.
with sync_playwright() as p:
    for eng in ('webkit','chromium'):
        b=p.webkit.launch() if eng=='webkit' else p.chromium.launch(executable_path=CHROME,args=['--no-sandbox']); bad=[]
        for w in ('block','allow'):
            c=b.new_context(service_workers=w); g=c.new_page(); g.goto(URL); g.wait_for_timeout(900 if w=='allow' else 100)
            for path,want in (('@Some_One','#/@some_one'),('@some_one/','#/@some_one'),('%40some_one','#/@some_one'),('signin','#/profile/in'),('login/','#/profile/in'),('signup','#/profile'),('profile','#/profile')):
                g.goto('about:blank'); g.goto(URL+path); g.wait_for_timeout(250); x=(g.evaluate('location.pathname'),g.evaluate('location.hash'),g.locator('#view .mark').count(),g.evaluate("getComputedStyle(document.body).fontFamily").split(',')[0].strip('"')); bad+=[] if x==('/',want,1,'Figtree') else [(w,path,x)]
            c.close()
        ok(f'addresses {eng}: a page, sign in and sign up, with a slash at the end too',not bad,bad); b.close()
# Every sentence starts on its own line.
with sync_playwright() as p:
    b=p.webkit.launch(); bad=[]
    for w in (320,390,430,768,1400):
        c=b.new_context(viewport={'width':w,'height':760},service_workers='block',user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'); pg=c.new_page(); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(200)
        for page in ('','settings','add','collections'):
            pg.evaluate("h=>go(h)",page); pg.wait_for_timeout(100); bad+=[[w,page,x] for x in pg.evaluate("[...document.querySelectorAll('#view p')].filter(e=>e.checkVisibility()&&[...e.querySelectorAll('.one'),e].some(x=>(x.className==='one'||!x.querySelector('.one'))&&/\\. [A-Z]/.test(x.textContent))).map(e=>e.textContent)")]
        c.close()
    ok('every sentence starts on its own line',not bad,bad); b.close()
# Nothing cut, covered or past the edge: every page, six screens, the longest names.
AUDIT="""()=>{const W=innerWidth,JOBS=[[".step h1",W<375?[26]:[32]],[".head h1",[32]],[".where h1",[21]],[".blank b,.who",[26]],[".lead:not(.who),.shelf-head h2,.part,.ask",[19]],[".btn:not(.start),.more,.line .grow,.tells>span,.found .note",[17]],[".field label",[15,19]],[".meta,.sub,.chip",[15]]];const bad=[],vis=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return e.checkVisibility()&&s.opacity!=='0'&&r.width>0&&r.height>0},tag=e=>e.tagName.toLowerCase()+(typeof e.className=='string'&&e.className?'.'+e.className.trim().split(/\\\\s+/)[0]:'')+(e.id?'#'+e.id:'')+' "'+(e.textContent||e.placeholder||e.getAttribute('aria-label')||'').trim().slice(0,24)+'"';
const dlg=document.querySelector('dialog[open]'),roots=dlg?[dlg]:[...document.querySelectorAll('main:not([hidden]),#tabs')],side='.rail,.filter',box=[];
for(const root of roots)for(const e of root.querySelectorAll('*')){if(!vis(e)||e.closest('iframe')||(e.closest('.film')&&!e.matches('.film')))continue;const r=e.getBoundingClientRect(),sc=e.closest(side),s=getComputedStyle(e);
 if(!sc&&(r.right>W+1||r.left<-1))bad.push('past the edge: '+tag(e));
 const words=[...e.childNodes].filter(n=>n.nodeType==3&&n.data.trim());
 if(words.length&&!e.closest('svg')){if((s.overflowX!='visible'||e.closest('button,.where'))&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&s.textOverflow!='ellipsis')bad.push('text too wide: '+tag(e));
  if(/\\b(Sign (in|out)|Profile|Remove|Login)\\b/i.test(words.map(n=>n.data).join(' ')))bad.push('a word we do not use: '+tag(e));
  if(![13,15,17,19,21,26,32].includes(parseFloat(s.fontSize))&&!e.closest('.say'))bad.push('not on the type scale: '+s.fontSize+' '+tag(e));if(!['400','500','600'].includes(s.fontWeight))bad.push('not one of the three weights: '+s.fontWeight+' '+tag(e));
  for(const [q,z] of JOBS)if(e.matches(q)&&!z.includes(parseFloat(s.fontSize)))bad.push('same job, other size: '+s.fontSize+' '+tag(e));
  if(e.closest('.where.path')&&e.tagName=='BUTTON'&&e.getBoundingClientRect().height>52)bad.push('a step in the top line is broken: '+tag(e));
  if(e.scrollHeight>e.clientHeight+3&&s.overflowY=='hidden'&&!e.closest('.name,.endcard'))bad.push('text cut: '+tag(e));
  for(const n of words){const g=document.createRange();g.selectNodeContents(n);let first=true;for(const q of g.getClientRects())box.push([e,q,root])}}
 else if(e.matches('svg,input,img,.switch,.btn,.chip'))box.push([e,r,root])}
for(const b of box){let q=b[1];for(let e=b[0];e&&e!==b[2];e=e.parentElement)if(getComputedStyle(e).overflowY!='visible'||getComputedStyle(e).overflowX!='visible'){const c=e.getBoundingClientRect();q={left:Math.max(q.left,c.left),right:Math.min(q.right,c.right),top:Math.max(q.top,c.top),bottom:Math.min(q.bottom,c.bottom)}}const hd=b[0].closest('#p-queue .list');if(hd)q={...q,top:Math.max(q.top,hd.parentNode.querySelector('.queue-head').getBoundingClientRect().bottom)};b[1]=q}
for(const e of document.querySelectorAll('input'))if(vis(e)&&!e.matches('.title,.picks *')&&getComputedStyle(e).fontSize!='19px')bad.push('typing is one size everywhere: '+tag(e));
const over='.thumb,.stack,.solo';
for(let i=0;i<box.length;i++)for(let j=i+1;j<box.length;j++){const [a,p,x]=box[i],[b,q,y]=box[j];if(x!==y||a===b||a.contains(b)||b.contains(a))continue;if(a.closest(over)&&a.closest(over)===b.closest(over))continue;
 if(a.closest('.name')&&b.closest('.name')===a.closest('.name'))continue;if(a.closest('.field')&&a.parentElement===b.parentElement&&(a.matches('label')||b.matches('label'))&&(a.matches('input')||b.matches('input')))continue;const w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>1.5&&h>3)bad.push('overlap: '+tag(a)+' / '+tag(b)+' '+Math.round(w)+'x'+Math.round(h))}
const v=document.querySelector('#view'),tb=document.querySelector('#tabs');if(!dlg&&v&&!v.hidden&&!tb.hidden&&W<960){scrollTo(0,1e6);const low=Math.max(0,...box.filter(([e])=>v.contains(e)).map(([e])=>e.getBoundingClientRect().bottom));if(low>tb.getBoundingClientRect().top+1)bad.push('under the bottom bar: '+Math.round(low));scrollTo(0,0)}
return [...new Set(bad)]}"""
LONG="Morning prayers and slow songs for the days when I need calm before the train leaves"[:80]
with sync_playwright() as p:
    b=p.webkit.launch(); total=0; seen=0
    for w,hh in ((320,568),(390,664),(430,850),(844,390),(768,1024),(960,700),(1400,702),(2200,1200)):
        c=b.new_context(viewport={'width':w,'height':hh},device_scale_factor=2,has_touch=w<900,is_mobile=w<900,service_workers='block',user_agent=p.devices['iPhone 13']['user_agent'] if w<900 else None); pg=c.new_page(); pg.route('**/*',handler); pg.goto(URL); pg.wait_for_timeout(300)
        def look(name):
            global total,seen
            pg.wait_for_timeout(280); r=pg.evaluate(AUDIT); seen+=1; total+=len(r); SHOTS and pg.screenshot(path=f'{SHOTS}/a_{w}_{name}.png')
            for x in r[:6]: print('   ',w,name,x)
        def at(h): pg.evaluate("h=>go(h)",h)
        look('first'); at('collections'); look('no_collections'); at('add'); look('add'); top=lambda: pg.evaluate("[...document.querySelectorAll('.adding>.field,.adding>.save')].map(e=>Math.round(e.getBoundingClientRect().top-document.querySelector('.adding').getBoundingClientRect().top)).join()"); top0=top()
        pg.fill('#f-link','not a link at all'); pg.wait_for_timeout(300); look('add_wrong')
        pg.evaluate("""n=>{const v=(i,y)=>({id:i,type:'video',yt:y,added:Date.now()}),pl=i=>({id:i,type:'playlist',yt:'PLABCDEFGHIJKLMNOP',title:'A complete beginner course in everyday spoken French with exercises and slow listening practice',by:'Sample Language Channel',added:Date.now(),ids:Array.from({length:16},(_, k)=>'plA'+String(k).padStart(8,'0'))});
          for(const [id,t] of [['longtitle01','Hanuman Chalisa 11 Times with Meaning, Slow and Clear for Beginners | Morning Path | Full HD Video'],['longtitle02','Supercalifragilisticexpialidociousandmoreandmoreandmoreandmoreandmoreandmoreandmoreandmoreandmoreand'],['longtitle03','\\u0939\\u0928\\u0941\\u092e\\u093e\\u0928 \\u091a\\u093e\\u0932\\u0940\\u0938\\u093e \\u0938\\u0941\\u092c\\u0939 \\u0915\\u093e \\u092a\\u093e\\u0920 \\u0927\\u0940\\u0930\\u0947 \\u0914\\u0930 \\u0938\\u094d\\u092a\\u0937\\u094d\\u091f']])Object.assign(about0(id),{title:t,by:'A Channel With Quite A Long Name Official',at:Date.now()});
          db.collections=[{id:'a',name:n,items:[v('v','longtitle01'),pl('l'),v('w','longtitle02'),v('x','longtitle03')]},{id:'m',name:'Movies',items:[v('o','longtitle01')]},{id:'u',name:'Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww',items:[v('q','longtitle03')]},{id:'e',name:'Empty',items:[]},{id:'z',name:'All lists',items:Array.from({length:14},(_, k)=>pl('z'+k))}];
          Object.assign(vid('longtitle02'),{t:500,d:9500});Object.assign(vid('longtitle03'),{t:0,d:300,done:true});save()}""",LONG)
        for name,h in (('home',''),('collections','collections'),('collection','c/a'),('one_video','c/m'),('one_word','c/u'),('empty','c/e'),('playlist','c/a/l'),('settings','settings')): at(h); look(name)
        keep=pg.evaluate('JSON.stringify(db.collections)'); pg.evaluate('db.collections=[]')
        for name,h in (('landing',''),('first_sign_up','profile'),('first_log_in','profile/in'),('first_reset','profile/reset'),('first_page','@a_very_long_name_123')): at(h); look(name)
        pg.evaluate('k=>{db.collections=JSON.parse(k)}',keep)
        for name,h in (('make','profile'),('sign_in','profile/in'),('reset','profile/reset')): at(h); look(name)
        pg.evaluate("draft={username:'wwwwwwwwwwwwwwwwwwww',code:'WWWWMMMMQQQQ'}")
        for name,h in (('make_long','profile'),('choose','profile/choose'),('reset_code','profile/reset-code'),('reset_new','profile/reset-new')): at(h); look(name)
        spots=[]; cur=[]
        for h in ('profile','profile/choose','profile/in','profile/reset','profile/reset-code','profile/reset-new'): at(h); pg.wait_for_timeout(200); cur.append(pg.evaluate('document.activeElement.name')); spots.append(pg.evaluate("[...document.querySelectorAll('.step h1,.field:first-child,.step .save')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round).join()}).join(' ')"))
        ok('%d wide: heading, username and button never move between steps'%w,len(set(spots))==1 and len(spots[0].split())==3,spots); ok('%d wide: the cursor waits in the first box to fill in'%w,cur==['username','passcode','passcode','username','code','passcode'],cur)
        pg.evaluate("draft={username:'',code:''}")
        pg.evaluate("localStorage.setItem('apnatube.v1.me',JSON.stringify({username:'a_very_long_name_123',access:'x',refresh:'y',until:9e9,version:1,code:'WWWWMMMMQQQQ'}));readMe()"); pg.evaluate("pages['a_very_long_name_123']={username:'a_very_long_name_123',collections:JSON.parse(JSON.stringify(db.collections)).map(c=>({...c,videos:{}}))}")
        for name,h in (('me','settings'),('my_page','profile/page'),('my_page_one','profile/page/a'),('passcode','profile/access'),('set_passcode','profile/passcode'),('code','profile/code'),('end_profile','profile/delete'),('someones_page','@a_very_long_name_123')): at(h); pg.wait_for_timeout(120); look(name); name=='code' and ok('%d wide: Share and Save sit where the button was'%w,abs(pg.evaluate("document.querySelector('.step .pair .btn').getBoundingClientRect().top")-int(spots[0].split()[2].split(',')[1]))<=1)
        pg.evaluate("me=null;keepMe()")
        at('settings'); pg.click('text=Reset everything'); look('ask_everything'); pg.keyboard.press('Escape'); at('collections'); at('add'); look('add_ready'); pg.click('.adding .chip >> text=New collection'); look('naming'); pg.keyboard.type('A new name that is really quite long for a phone'); look('naming_long')
        at('c/a'); pg.click('.card .icon >> nth=1'); pg.click('text=Delete playlist'); look('ask_playlist'); pg.keyboard.press('Escape'); pg.click('[aria-label="Collection options"]'); pg.click('text=Delete collection'); look('ask_collection'); pg.keyboard.press('Escape')
        at('c/a'); pg.click('[aria-label="Collection options"]'); look('menu'); pg.click('text=Rename'); look('rename'); pg.keyboard.press('Escape'); pg.click('[aria-label="Collection options"]'); pg.click('text=Change order'); look('order'); pg.click('text=Done')
        at('settings'); pg.evaluate("db.last={c:'a',i:'w',v:'longtitle02'};save()"); at(''); look('home_watching'); at('settings'); pg.evaluate('db.last=null;save()'); at(''); pg.wait_for_timeout(150); pg.click('.feed .card >> nth=0 >> .icon'); look('home_menu'); pg.keyboard.press('Escape')
        at('c/a'); pg.wait_for_timeout(100); look('collection2'); at('add'); look('add_inside')
        at('add'); pg.fill('#f-link','https://www.youtube.com/watch?v=longtitle01&list=PLABCDEFGHIJKLMNOP'); pg.wait_for_timeout(500); look('add_found'); pg.click('.seg button >> text="Playlist"'); pg.wait_for_timeout(900); look('add_playlist'); tops=[top0,top()]
        for u in ('','not a link at all but a good many words, more than anyone types','https://www.youtube.com/playlist?list=WL','https://youtu.be/keptbyowner','https://youtu.be/longtitle03','https://www.youtube.com/watch?v=longtitle03&list=PLABCDEFGHIJKLMNOP','https://www.youtube.com/watch?v=keptbyowner&list=PLABCDEFGHIJKLMNOP'): pg.fill('#f-link',u); pg.wait_for_timeout(500); tops.append(top())
        pg.fill('#f-link','https://www.youtube.com/watch?v=longtitle03&list=PLABCDEFGHIJKLMNOP'); pg.wait_for_timeout(500); pg.click('.seg button >> text="Playlist"'); tops.append(top()); pg.wait_for_timeout(900); pg.click('.adding .chip >> text=New collection'); pg.click('.save'); tops.append(top()); pg.fill('#f-link','https://www.youtube.com/playlist?list=PLkeptbyowner000'); pg.wait_for_timeout(3900); tops.append(top()); pg.click('.adding .chip >> nth=1')
        pg.fill('#f-link',''); pg.wait_for_timeout(300); pg.click('.save'); tops.append(top()); pg.click('.adding .chip >> text=New collection'); tops.append(top()); ok('%d wide: on Add the boxes and the button never move'%w,len(set(tops))==1,tops)
        at('play/a/v/longtitle01'); pg.wait_for_timeout(300)
        for m in ('off','once','collection','count','always'):
            if m=='count': look('watch_count'); pg.click('.count'); look('watch_choices'); pg.evaluate("vid(now.v).rep.k=5;drawRepeat()"); look('watch_reset')
            else: look('watch_'+m)
            pg.click('.pill')
        at('play/a/l/plA00000003'); look('watch_playlist'); at('play/z/z6/plA00000003'); pg.wait_for_timeout(200); repeat(pg,'Repeat collection'); look('watch_many'); repeat(pg,'Repeat 1 of'); pg.evaluate('vid(now.v).rep.n=1008;vid(now.v).rep.k=999;drawRepeat()'); look('watch_big_count'); at('play/u/q/longtitle03'); look('watch_word'); finish(pg); look('watch_end')
        at('play/a/v/longtitle01'); pg.wait_for_timeout(250); pg.evaluate('__main.fire(1)'); at('collections'); look('small_player'); c.close()
    ok(f'nothing cut, covered or past the edge ({seen} screens)',total==0,total); b.close()
print('failures',n)
raise SystemExit(1 if n else 0)
