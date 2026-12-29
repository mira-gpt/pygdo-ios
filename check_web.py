"""Standalone Playwright check for the ios web client."""

from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).parent
posts = []
def respond(route):
    req = route.request
    name = req.url.split('/')[-1]
    if name.startswith('android.'):
        assert req.headers['authorization'].startswith('Bearer ')
        if name == 'android.signup.html':
            return route.fulfill(json={'username':'mock'})
        if req.method == 'POST':
            posts.append(req.post_data_json)
            return route.fulfill(json=dict(status='queued',request_id=posts[-1]['request_id']))
        return route.fulfill(json=dict(status='done',reply='Hi',request_id=name.split('=')[1]))
    if name in ['index.html','app.js','style.css','app.webmanifest']:
        return route.fulfill(path=root/name)
    route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/local/bin/chromium')
    p = browser.new_page(viewport={'width':375,'height':667}, has_touch=True)
    p.route('**/*',respond)
    p.add_init_script("""
        window.SpeechRecognition=class {
          start(){window.rec=this}
          abort(){}
        }
        window.say=()=>rec.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'Hello'}}]})
        HTMLMediaElement.prototype.play=async function(){}
        window.speechSynthesis.speak=u=>{window.spoken=u.text;window.voiceLang=u.lang}
    """)
    p.goto('https://example.test/index.html')
    p.select_option('#language','de-DE')
    p.reload()
    assert p.input_value('#language') == 'de-DE'
    p.tap('#connect')
    p.wait_for_selector('text=Connected')
    for key in ['read','mic','radio','send']:
        p.tap('#'+key)
    assert p.locator('[aria-pressed=true]').count() == 4
    assert p.evaluate("rec.lang === 'de-DE' && rec.interimResults")
    p.evaluate("rec.onresult({resultIndex:0,results:[{isFinal:false,0:{transcript:'Hallo'}}]})")
    assert p.inner_text('#preview') == 'Hallo'
    assert not p.input_value('#draft')
    p.wait_for_timeout(1200)
    assert not posts
    p.evaluate('say()')
    assert not p.text_content('#preview')
    p.tap('#send')
    p.wait_for_timeout(1200)
    assert not posts
    p.tap('#send')
    p.evaluate('say()')
    p.wait_for_selector('p.mira',timeout=6000)
    assert p.evaluate('window.spoken') == 'Hi'
    assert p.evaluate('window.voiceLang') == 'de-DE'
    p.select_option('#language','en-US')
    assert p.evaluate("rec.lang === 'en-US'")
    p.evaluate('say()')
    p.select_option('#language','de-DE')
    p.wait_for_timeout(1200)
    assert len(posts) == 1
    assert posts[0]['text']=='Hello Hello'
    p.evaluate("dispatchEvent(new Event('pagehide'))")
    assert p.locator('[aria-pressed=true]').count()==1
    p.fill('#draft','Manual')
    p.locator('#send').click(delay=700)
    p.wait_for_timeout(250)
    assert posts[-1]['text']=='Manual'
    assert p.locator('#send').get_attribute('aria-pressed')=='false'
    for width in [320,375,430]:
        p.set_viewport_size(dict(width=width,height=667))
        assert p.evaluate('document.body.scrollWidth <= innerWidth')
    browser.close()
    print('Mock chat, controls, speech preview, languages, pause and mobile widths OK')
