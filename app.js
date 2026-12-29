const el = id => document.getElementById(id)
const draft = el('draft'), stream = el('stream'), connect = el('connect')
const language = el('language'), preview = el('preview')
const speechLanguage = () => language.value || navigator.language
try {
  const saved = localStorage.getItem('mira-language')
  if (['de-DE','en-US'].includes(saved)) language.value = saved
} catch { /* Use device language when storage is unavailable. */ }
language.onchange = () => {
  try { localStorage.setItem('mira-language', language.value) } catch { /* Session only. */ }
  stopMic()
  silence()
}
const status = text => el('status').textContent = text
const on = id => el(id).getAttribute('aria-pressed') === 'true'
function set(id, active) {
  el(id).setAttribute('aria-pressed', String(active))
}
for (const id of ['mic','send','radio','read']) set(id, false)

let token, connected = false, busy = false, pending, autoTimer, recognizer, speaking = false
async function api(path, body) {
  const response = await fetch('/android.' + path, {
    method: body ? 'POST' : 'GET', body,
    credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: {Authorization:'Bearer ' + token, Accept:'application/json'},
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) throw Error('Server error ' + response.status)
  return response.json()
}
connect.onclick = async () => {
  if (location.protocol !== 'https:') return status('Connect requires HTTPS.')
  connect.disabled = true
  try {
    token = localStorage.getItem('mira-device')
    if (!token) {
      token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
      localStorage.setItem('mira-device', token)
    }
    const result = await api('signup.html', new URLSearchParams())
    if (!result.username) throw Error('Invalid account response')
    connected = true
    connect.textContent = 'Connected'
    status('Ready · ' + result.username)
  } catch (error) {
    connect.disabled = false
    status('Cannot connect: ' + error.message)
  }
}
function line(text, who) {
  const entry = document.createElement('p')
  entry.className = who
  entry.textContent = text
  el('log').append(entry)
  entry.scrollIntoView({block:'nearest'})
}
async function submit(automatic = false) {
  clearTimeout(autoTimer)
  const text = draft.value.trim()
  if (!text || busy || document.hidden) return
  if (!connected) return status('Tap Connect first.')
  if (automatic && /^[.$&/!]/.test(text)) return status('Hold Auto send to send commands manually.')
  busy = true
  status('Sending…')
  if (pending?.text !== text) pending = {text, request_id:crypto.randomUUID().replaceAll('-','')}
  const id = pending.request_id
  try {
    const result = await api('bridge.html', new URLSearchParams(pending))
    check(result,id)
    pending = null
    if (draft.value.trim() === text) draft.value = ''
    line(text,'you')
    status('Sent · waiting for reply')
    receive(result,id).catch(error => status('Sent · ' + error.message))
  } catch (error) {
    status('Delivery unconfirmed: ' + error.message)
  } finally { busy = false }
}
function check(data,id) {
  if (data.request_id !== id || !['queued','working','done'].includes(data.status))
    throw Error('Unexpected reply or expired request')
}
async function receive(data,id) {
  const until = Date.now()+180000
  while (data.status !== 'done') {
    await new Promise(resolve => setTimeout(resolve,1500))
    if (Date.now() > until) throw Error('Reply timed out')
    if (document.hidden) continue
    data = await api('bridge.html?request_id=' + id)
    check(data,id)
  }
  status('Ready')
  if (data.reply) {
    line(data.reply,'mira')
    if (on('read') && !document.hidden) speak(data.reply)
  }
}
draft.oninput = () => clearTimeout(autoTimer)
draft.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submit()
  }
}
const send = el('send')
let press, held = false
send.oncontextmenu = e => e.preventDefault()
send.onpointerdown = e => {
  send.setPointerCapture(e.pointerId)
  held = false
  press = setTimeout(() => { held = true; submit() },600)
}
send.onpointerup = send.onpointercancel = () => clearTimeout(press)
send.onclick = e => {
  if (held && e.detail) { held = false; return }
  clearTimeout(autoTimer)
  set('send', !on('send'))
  status(on('send') ? 'Auto send on · final speech only' : 'Manual send')
}

function stopMic() {
  clearTimeout(autoTimer)
  preview.textContent = ''
  const current = recognizer
  recognizer = null
  current?.abort()
  if (on('radio')) stream.volume = 1
}
function listen() {
  if (!on('mic') || recognizer || speaking || document.hidden) return
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Speech) {
    set('mic',false)
    return status('Use the iPhone keyboard mic, then hold Auto send.')
  }
  const session = new Speech()
  recognizer = session
  session.lang = speechLanguage()
  session.interimResults = true
  session.onspeechstart = () => {
    if (session !== recognizer) return
    clearTimeout(autoTimer)
    stream.volume = 0.2
  }
  session.onresult = e => {
    if (session !== recognizer) return
    clearTimeout(autoTimer)
    const interim = []
    let finalized = false
    for (let i=e.resultIndex; i<e.results.length; i++) {
      const result = e.results[i]
      if (result.isFinal) {
        draft.value = (draft.value + ' ' + result[0].transcript).trim()
        finalized = true
      } else interim.push(result[0].transcript)
    }
    preview.textContent = interim.join(' ')
    preview.scrollTop = preview.scrollHeight
    if (finalized && !interim.length && on('send')) autoTimer = setTimeout(() => submit(true),1000)
  }
  session.onerror = e => {
    if (session !== recognizer || e.error === 'no-speech') return
    set('mic',false)
    stopMic()
    status('Mic unavailable · use keyboard dictation')
  }
  session.onend = () => {
    if (recognizer !== session) return
    preview.textContent = ''
    stream.volume = 1
    recognizer = null
    setTimeout(listen,350)
  }
  try { session.start() } catch { session.onerror({}) }
}
el('mic').onclick = () => {
  set('mic',!on('mic'))
  status(on('mic') ? 'Listening · speech may be processed online' : 'Mic off')
  if (on('mic')) listen()
  else stopMic()
}
let voiceGeneration = 0
function speak(text) {
  speaking = true
  stopMic()
  const generation = voiceGeneration
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = speechLanguage()
  utterance.onend = utterance.onerror = () => {
    if (generation !== voiceGeneration || speechSynthesis.pending) return
    speaking = false
    setTimeout(listen,350)
  }
  speechSynthesis.speak(utterance)
}
function silence() {
  voiceGeneration++
  window.speechSynthesis?.cancel()
  speaking = false
  listen()
}
el('read').onclick = () => {
  if (!window.speechSynthesis) return status('Read aloud unavailable')
  set('read',!on('read'))
  if (!on('read')) silence()
}
function radioOff() {
  set('radio',false)
  stream.pause()
  stream.removeAttribute('src')
  stream.load()
}
stream.onerror = () => {
  if (on('radio')) {
    radioOff()
    status('Radio unavailable')
  }
}
el('radio').onclick = () => {
  if (on('radio')) return radioOff()
  set('radio',true)
  stream.src = '/video.stream_asset.html?_asset=audio.m3u8'
  stream.play().catch(() => stream.onerror())
}
function pause() {
  set('mic',false)
  set('send',false)
  clearTimeout(press)
  stopMic()
  silence()
  radioOff()
  status('Paused · mic, auto send and radio off')
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
window.addEventListener('pagehide',pause)
