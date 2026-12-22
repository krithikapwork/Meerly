"""Run from repo root with Python Playwright, Chromium and ffmpeg.
Optional argument is the screenshot filename prefix. All network calls are intercepted.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse, parse_qs, quote
import shutil, subprocess
wav = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', 'assets/lessons/hare-rama/line-1.mp3', '-t', '3', '-f', 'wav', '-'])
import sys
prefix = sys.argv[1] if len(sys.argv) > 1 else None
name = 'Vishnu Sahasranamam • Chapter 1 — Introduction and practice'
names = [name, 'Prahlada', 'Full', 'Video', 'Broken'] + ['Lesson ' + str(i) for i in range(20)]
errors = []
fail = ""
version = "first"
audio_requests = []
clip_version = "2"

def entry(n, folder):
    return dict(name=n, id='?file=' + quote(folder+'/'+n if folder else n) + '&folder=' + folder + '&v=' + clip_version, mimeType='audio/wav' if n.endswith('.wav') else 'text/plain')

def route(r):
    u = urlparse(r.request.url)
    if u.hostname == 'app.test':
        p = Path(u.path.lstrip('/') or 'index.html')
        if not p.is_file():
            return r.abort()
        if p.name == 'config.js':
            return r.fulfill(content_type='application/javascript', body='window.MEERLY_R2_URL="https://r2.test";window.MEERLY_BUILD="Meerly v51"')
        return r.fulfill(path=p)
    if u.hostname != 'r2.test':
        if 'drive/v3' in u.path:
            errors.append('drive')
        return r.abort()
    q = parse_qs(u.query)
    if q.get('class') == ['meerly-class-9999']:
        return r.fulfill(status=403,headers={'Access-Control-Allow-Origin':'*'})
    assert q.get('class') in (['sampleClassCode123'],['meerly-class-0123'],['meerly-class-nj-gk-level2'],['meerly-class-nj-god-stuti-class'])
    h = {'Access-Control-Allow-Origin': '*'}
    f = q.get('folder', [''])[0]
    n = q.get('file', [''])[0]
    n = n.split('/')[-1]
    if (fail == 'slow' and f == 'Prahlada' and not n) or fail == n == '004.wav':
        held.append(r)
        return
    if fail == 'root' or f == 'Broken' or fail == n == 'assignment.txt':
        return r.fulfill(status=503, headers=h)
    if not f and (not n):
        return r.fulfill(headers=h, json=[dict(name=x, id=x, mimeType='folder') for x in names] + [entry('assignment.txt', ''),dict(name='version.txt',id=version,mimeType='version')])
    count = 52 if f == name else 2
    files = {'lines.txt': ('Meerly YouTube lesson\nhttps://www.youtube.com/watch?v=abcdefghijk' if f == 'Video' else 'Meerly full-song lesson\nsource.wav') + ''.join(('\n0:%02d.00-0:%02d.00' % (i, i + 1) for i in range(count))), 'captions.txt': '\n'.join(['Shuklambaradharam Vishnum Shashivarnam Chaturbhujam Prasanna Vadanam Dhyayet Sarva Vighnopashantaye'] * count), 'captions-devanagari.txt': '\n'.join(['शुक्लाम्बरधरं विष्णुं शशिवर्णं चतुर्भुजम् प्रसन्नवदनं ध्यायेत् सर्वविघ्नोपशान्तये'] * count)}
    if f == 'Full':
        files['000 - full.wav'] = wav
    elif f != 'Video':
        files.update({'%03d.wav' % i: wav for i in range(1, count + 1)})
    if n.endswith(".wav"):
        audio_requests.append(n)
    if n:
        return r.fulfill(headers=h, body=name + '\n4-12\nPrahlada\n1-2' if n == 'assignment.txt' else files[n], content_type=entry(n, f)['mimeType'])
    return r.fulfill(headers=h, json=[entry(x, f) for x in files])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'))
    t=b.new_page(service_workers="block",viewport={"width":390,"height":844},has_touch=True)
    t.set_default_timeout(6000)
    t.route("**/*",route)
    t.on("pageerror",lambda e:errors.append(str(e)))
    home="https://app.test/"
    t.goto(home)
    def join(value):
        t.fill("#classInput",value)
        t.tap("#joinClass>button")
    join("123")
    t.wait_for_selector("#driveMsg:has-text('Check your class name')")
    join("9999")
    t.wait_for_selector("#driveMsg:has-text('unavailable')")
    join(" 0123 ")
    t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=0123"
    t.goto(home)
    t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=0123"
    t.tap("#gearBtn")
    t.tap("#changeClass")
    join("NJ GK Level2 ")
    t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=nj-gk-level2"
    t.tap("#gearBtn")
    t.tap("#changeClass")
    t.wait_for_url(home+"?class="); t.wait_for_selector("#classList button")
    assert t.locator("#classList button").all_inner_texts()==["0123","nj-gk-level2"]
    # Nothing is lost by looking: a class reopens from the list or by itself.
    t.goto(home); t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=nj-gk-level2"
    t.tap("#className"); t.locator("#classList button").first.tap()
    t.wait_for_url(home+"?class=0123"); t.wait_for_selector(".current-practice")
    t.tap("#className")
    join("nj god-stuti Class")
    t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=nj-god-stuti-class"
    assert t.inner_text("#className")=="Class: nj-god-stuti-class ›"
    t.tap("#gearBtn")
    assert t.inner_text("#classNow")=="Your class: nj-god-stuti-class"
    assert t.inner_text("#aboutVersion")=="Meerly v51 · Class: nj-god-stuti-class"
    t.tap("#changeClass")
    join(home+"?class=sampleClassCode123")
    t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=sampleClassCode123"
    assert not t.is_visible("#className") and "sampleClassCode123" not in t.inner_text("body")
    t.goto(home+"?class=9999"); t.wait_for_selector("#driveMsg:has-text('unavailable')")
    assert t.locator("#classList button").all_inner_texts()==["0123","nj-gk-level2","nj-god-stuti-class","Private class"]
    t.locator("#classList button").last.tap(); t.wait_for_url(home+"?class=sampleClassCode123")
    t.wait_for_selector(".current-practice")
    t.tap("#gearBtn"); t.tap("#downloads form button"); assert not t.is_visible("#downloads")
    t.tap("#gearBtn"); t.touchscreen.tap(5,400); assert not t.is_visible("#downloads")
    t.close()
    # An iPhone icon starts in the class used last, then follows links as usual.
    t=b.new_page(service_workers="block",viewport={"width":390,"height":844},has_touch=True)
    t.route("**/*",route)
    t.add_init_script("Object.defineProperty(navigator,'standalone',{value:true});if(!localStorage.length)localStorage.setItem('meerly.student.class','nj-gk-level2')")
    t.goto(home+"?class=0123"); t.wait_for_selector(".current-practice")
    assert t.url==home+"?class=nj-gk-level2"
    t.tap("#className"); t.wait_for_selector("#myClasses:visible"); assert t.url==home+"?class="
    t.close()
    print("Class entry and restore passed",flush=True)
    for w, height in [(320, 568), (390, 844), (412, 915)]:
        fail = 'root'
        t = b.new_page(service_workers='block', viewport={'width': w, 'height': height}, has_touch=True, is_mobile=True)
        t.set_default_timeout(5500)
        t.route('**/*', route)
        t.on('pageerror', lambda e: errors.append(str(e)))

        def tap(s):
            t.locator(s).first.tap()

        def snap(s):
            t.wait_for_timeout(180)
            if prefix:
                t.screenshot(path=prefix + str(w) + s + '.png')
            assert t.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if s in ('practice', 'play', 'Full', 'Video'):
                assert t.evaluate("() => {\n       const list = document.querySelector('#lines').getBoundingClientRect();\n       const play = document.querySelector('.bottom-bar').getBoundingClientRect();\n       return list.bottom <= play.top && play.bottom <= innerHeight &&\n         [...document.querySelectorAll('.caption-text')].every(el =>\n           el.getBoundingClientRect().bottom <= el.parentElement.getBoundingClientRect().bottom + 1);\n    }"), (s, w)
            if s == 'Broken':
                assert not t.is_visible('#scriptToggle') and (not t.is_visible('#playBtn'))
            print(w, s, 'passed', flush=True)
        t.goto('https://app.test/?class=sampleClassCode123&folder=oldDriveFolder')
        t.wait_for_selector('#driveRetryBtn')
        fail = ''
        tap('#driveRetryBtn')
        t.wait_for_selector('.current-practice')
        snap('home')
        held = []
        fail = 'slow'
        tap('button.lesson:has-text("Prahlada")')
        t.wait_for_selector('.lesson-loading')
        tap('#practiceBack')
        fail = ''
        route(held.pop())
        t.wait_for_timeout(400)
        assert t.is_visible('#lessonsScreen') and not t.evaluate('MeerlyStudent.playing')
        fail = '004.wav'
        tap('.current-practice')
        t.wait_for_selector('.line',state='attached')
        assert t.locator('.line').count() == 9
        snap('practice')
        # Opening starts it, once the first clip has loaded.
        assert t.is_visible('#stopBtn') and not t.evaluate("document.querySelector('audio')?.currentTime")
        fail = ''
        route(held.pop())
        t.wait_for_function('MeerlyStudent.curMedia?.currentTime>0')
        tap('#stopBtn')
        assert t.is_enabled('#playBtn') and t.inner_text('#playLabel')=='Resume'
        assert not t.is_visible('#settingsBtn')
        tap('#scriptEnglish')
        line=lambda n: t.locator('#lines .line').nth(n-4)
        state=lambda: t.evaluate("MeerlyStudent.playing && MeerlyStudent.cur+1")
        def drag_end(n,part,delta):
            # Resting the pointer on the end handle, then moving it.
            line(n).scroll_into_view_if_needed()
            h=line(n).locator('.'+part).bounding_box()
            width=line(n).locator('.rail').bounding_box()['width']
            x,y=h['x']+h['width']/2,h['y']+h['height']/2
            t.mouse.move(x,y); t.mouse.down(); t.mouse.move(x+delta*width,y,steps=6); t.mouse.up()
        assert t.locator('.trimWave').count()==9 and t.locator('#lines .check').count()==9
        t.wait_for_function("document.querySelectorAll('.trimWave.plain').length===0")
        assert t.locator('.trimWave:visible').count()==1
        assert t.locator('#lines [aria-checked=true]').count()==9 and not t.is_visible('#clearPortions')
        looped=lambda: t.get_attribute('#repeatLesson','aria-pressed')
        assert looped()=='false'
        drag_end(4,'end',-.4); drag_end(4,'start',.2)
        part=t.evaluate("(()=>{const l=MeerlyStudent.current.lines[3];return [l.start,l.end]})()")
        assert abs(part[0]-.2)<.03 and abs(part[1]-.6)<.03, part
        assert not state()
        line(5).locator('.caption-text').tap(); assert state()==5
        assert t.locator('.trimWave:visible').count()==2 # active, and the shortened line
        checked=lambda: t.evaluate("[...document.querySelectorAll('#lines .check')].flatMap((b,i)=>b.getAttribute('aria-checked')==='true'?[i+4]:[])")
        box=lambda n: line(n).locator('.check').tap()
        every=lambda: (t.get_attribute('#checkAll','aria-checked'),t.inner_text('#checkAll'))
        lines=[4,5,6,7,8,9,10,11,12]
        assert checked()==lines and every()==('true','Clear all')
        box(6); assert state()==5 and 6 not in checked() and every()==('mixed','Select all')
        tap('#checkAll'); assert checked()==lines and state()==5
        tap('#checkAll'); assert checked()==[] and not state() and every()==('false','Select all')
        assert t.is_disabled('#playBtn')
        line(7).locator('.caption-text').tap(); assert state()==7 and checked()==[7]
        box(9); box(5); assert state()==7 and checked()==[5,7,9]
        assert t.locator('.in-loop').count()==3 and looped()=='false'
        tap('#stopBtn'); assert t.is_enabled('#playBtn')
        tap('#playBtn'); assert state()==7 # carries on where it stopped
        tap('#stopBtn'); box(7); tap('#playBtn'); assert state()==9
        tap('#stopBtn'); box(9); box(7); tap('#playBtn'); assert state()==5
        box(9)
        tap('#repeatLesson'); assert looped()=='true' and state()==5
        tap('#stopBtn'); tap('#repeatLesson'); assert looped()=='false'
        snap('range')
        tap('#checkAll'); assert checked()==lines
        # Line 4 was cut short above.
        assert t.is_visible('#clearPortions')
        tap('#clearPortions')
        assert not t.is_visible('#clearPortions')
        assert t.evaluate("MeerlyStudent.current.lines.filter(l=>l.el).every(l=>l.start===0&&l.end===1)")
        if w==390:
            for _ in range(4): tap('#faster')
            assert t.is_disabled('#faster') and t.inner_text('#rateLabel')=='2×'
        tap('#playBtn')
        t.wait_for_function('MeerlyStudent.curMedia?.currentTime>0.05')
        if w==390:
            assert t.evaluate('MeerlyStudent.curMedia.playbackRate===2')
            t.wait_for_function("phase.innerText==='Your turn · 1 of 2'")
            assert t.evaluate('MeerlyStudent.curMedia.volume > .04 && MeerlyStudent.curMedia.volume < .046')
        assert t.is_visible('#lines') and t.is_visible('#stopBtn')
        for _ in range(6 if w==390 else 2): tap('#slower')
        assert t.is_disabled('#slower') and t.inner_text('#rateLabel')=='0.5×'
        tap('#faster')
        assert t.inner_text('#rateLabel')=='0.75×'
        assert t.evaluate('MeerlyStudent.playing && MeerlyStudent.curMedia.playbackRate===0.75')
        snap('play')
        tap('#stopBtn')
        tap('[data-mode=along]')
        tap('#practiceBack')
        tap('.lesson-more') # 52 lines, listed as parts of at most 12
        t.wait_for_selector('.lesson-part')
        assert t.locator('.lesson-part').count()==5 and t.locator('.part-lines').last.inner_text().endswith('–52')
        snap('parts')
        t.locator('.lesson-part').nth(1).tap()
        t.wait_for_selector('.line',state='attached')
        assert 'Part 2 of 5' in t.inner_text('#lessonPart') and 10<=t.locator('.line').count()<=12
        t.wait_for_function('MeerlyStudent.curMedia?.currentTime>0')
        tap('#nextCard'); t.wait_for_function("lessonPart.textContent==='Part 3 of 5' && MeerlyStudent.curMedia?.currentTime>0")
        tap('#practiceBack')
        tap('button.lesson'); t.wait_for_function("lessonPart.textContent==='Part 1 of 5' && MeerlyStudent.curMedia?.currentTime>0")
        tap('#practiceBack')
        for lesson in ['Full', 'Broken', 'Video']:
            tap('button.lesson:has-text("' + lesson + '")')
            t.wait_for_selector('.lesson-retry' if lesson == 'Broken' else '.line')
            if lesson == 'Full':
                t.wait_for_function('document.querySelector("audio").currentTime>0.05')
            snap(lesson)
            tap('#practiceBack')
        fail = 'assignment.txt'
        t.reload()
        t.wait_for_selector('#driveRetryBtn')
        assert t.locator('button.lesson').first.is_visible() and (not t.is_visible('#connectDriveBtn'))
        fail = ''
        tap('#driveRetryBtn')
        t.wait_for_selector('.current-practice')
        t.reload()
        t.wait_for_selector('.current-practice')
        tap('.current-practice')
        t.wait_for_selector('.line',state='attached')
        assert t.inner_text('#rateLabel')=='0.75×'
        assert t.locator('[data-mode=along]').get_attribute('aria-checked') == 'true'
        if w == 390:
            t.on("dialog", lambda dialog: dialog.accept())
            t.wait_for_function("document.querySelector('audio')?.src.startsWith('blob:')")
            tap("#practiceBack"); tap("#gearBtn")
            t.wait_for_function("parseInt(storageStatus.innerText)>0")
            assert "100 MB" in t.inner_text("#storageStatus")
            if prefix:
                t.screenshot(path=prefix+"downloads.png")
            t.evaluate("localStorage.meerlyMode='unchanged'")
            def refresh(button):
                with t.expect_navigation():
                    tap(button)
                t.wait_for_selector(".current-practice")
                assert "class=sampleClassCode123" in t.url

            def open_audio():
                tap(".current-practice")
                t.wait_for_function("document.querySelectorAll('audio').length===9 && [...document.querySelectorAll('audio')].every(a=>a.src.startsWith('blob:'))",timeout=12000)
                tap("#practiceBack")
                tap("#gearBtn")
                t.wait_for_function("parseInt(storageStatus.innerText)>0")

            refresh("#refreshLessons")
            open_audio()
            audio_requests.clear()
            refresh("#refreshLessons")
            open_audio()
            assert not audio_requests, audio_requests
            clip_version="3"
            refresh("#refreshLessons")
            open_audio()
            assert len(audio_requests)==9
            version="second"
            refresh("#refreshLessons")
            tap("#gearBtn")
            t.wait_for_function("storageStatus.innerText.includes('0 lessons')")
            tap("#downloads form button")
            open_audio()
            assert t.get_attribute("[data-voice=soft]","aria-checked")=="true"
            tap("#downloads form button")
            tap(".current-practice")
            tap("[data-mode=along]"); assert not t.is_visible("#voiceBtn")
            tap("[data-mode=twice]"); tap("#voiceBtn"); tap("[data-voice=medium]")
            assert not t.is_visible("#voicePanel")
            tap("[data-mode=along]"); tap("#practiceBack"); tap("#gearBtn")
            refresh("#clearDownloads")
            assert t.get_attribute("[data-voice=medium]","aria-checked")=="true"
            assert t.evaluate("localStorage['meerly.student.meerlyMode']")=="along"
            tap("#gearBtn")
            t.wait_for_function("storageStatus.innerText.includes('0 lessons')")
            refresh("#resetStudent")
            assert t.evaluate("localStorage['meerly.student.meerlyMode']") is None
            assert t.get_attribute("[data-voice=soft]","aria-checked")=="true"
            assert t.evaluate("localStorage.meerlyMode")=="unchanged"
            t.evaluate("""async () => {
              const M=MeerlyStudent, store=M.audioStore;
              const keys=['a','b','c'].map(id=>'https://r2.test/?file=Full/'+id+'.wav');
              const data=new Blob([new Uint8Array(34000000)]);
              for(const k of keys.slice(0,2))await store.put(k,new Response(data));
              await store.match(keys[0]);
              await store.put(keys[2],new Response(data));
              if(await store.match(keys[1])||!(await store.match(keys[0])))throw Error('LRU');
              await M.syncLibrary('second',['Prahlada']);
              if(await store.match(keys[0]))throw Error('removed lesson');
            }""")
            print("Storage controls, version, replacement, LRU, removal and isolation passed",flush=True)
        t.close()
    assert not errors, errors
