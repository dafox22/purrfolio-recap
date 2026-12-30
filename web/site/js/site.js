// The landing page: the wallet field, the rotating words, the store pop up, and opening the story.
// The story's own code is downloaded only after a wallet is sent (or the sample is asked for).

import { readWallet, shortAddress, wrong } from './wallet.js'

// The sample is the app's own example wallet. Its recap is made ahead by the server (GET /example),
// so it never costs a call. Public address, picked at random from recent traders.
const SAMPLE = { wallet: 'AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB', label: 'Sample wallet' }

const $ = (id) => document.getElementById(id)
const form = $('form')
const input = $('wallet')
const go = $('go')
const goText = go.querySelector('span')
const sample = $('sample')
const msg = $('msg')
const still = matchMedia('(prefers-reduced-motion: reduce)')

// ---- the words --------------------------------------------------------------------------------

const WORDS = ['your trader type.', 'your 2026 DNA.', 'what you got in early on.', "how many tokens didn't make it.", 'your longest streak.', 'your busiest month.', 'your first trade of the year.']
const slot = $('slot')
let word = 0
function turnWord() {
  if (document.hidden || storyOpen || still.matches || document.activeElement === input) return
  const old = slot.lastElementChild
  word = (word + 1) % WORDS.length
  const next = document.createElement('span')
  next.className = 'new'
  next.textContent = WORDS[word]
  for (const gone of slot.querySelectorAll('.old')) gone.remove()
  slot.style.width = `${slot.offsetWidth}px`
  old.className = 'old'
  slot.append(next)
  // The slot grows or shrinks to the new words, so the line stays in the middle.
  slot.style.width = `${Math.ceil(next.offsetWidth) + 1}px`
}
setInterval(turnWord, 3000)

// ---- the store pop up -------------------------------------------------------------------------

const store = $('store')
const storeHint = $('storeHint')
function openStore() {
  if (store.open) return
  storeHint.hidden = true
  // The browser keeps the focus inside, closes it with Esc and gives the focus back.
  store.showModal()
}
for (const button of document.querySelectorAll('[data-store]')) button.addEventListener('click', openStore)
$('storeX').addEventListener('click', () => store.close())
$('storeStay').addEventListener('click', () => store.close())
store.addEventListener('mousedown', (event) => {
  if (event.target !== store) return
  const box = store.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) store.close()
})
// The link only opens on a Seeker. Anywhere else nothing would happen, so say what to do.
$('storeGo').addEventListener('click', () => setTimeout(() => (storeHint.hidden = document.hidden), 900))

// ---- the field --------------------------------------------------------------------------------

function say(text, bad = false) {
  msg.textContent = text
  $('bar').classList.toggle('bad', bad)
  input.setAttribute('aria-invalid', String(bad))
}

let busy = false
function setBusy(on, label) {
  busy = on
  go.setAttribute('aria-busy', String(on))
  goText.textContent = on ? label : 'Show my 2026'
  input.readOnly = on
  sample.disabled = on
}

input.addEventListener('input', () => {
  form.classList.toggle('typed', input.value !== '')
  if (msg.textContent) say('')
})

const REASONS = {
  closed: 'Pasting a wallet is closed right now. You can still look at the sample wallet below.',
  daily: 'That is enough wallets from here for today. Come back tomorrow, or look at the sample wallet below.',
  busy: 'Mittens is busy with other wallets. Try again in a minute.',
  address: 'This is not a Solana address. A letter may be missing or wrong.',
  invalid: 'We cannot read this name. Check it for a typo.',
  unknown: 'No wallet has this name. Check it for a typo, or paste the address.',
  unsure: 'We cannot tell which wallet this name belongs to. Paste the address instead.',
}
const OFFLINE = 'No connection. Check your internet and try again.'
const FAILED = 'Something went wrong on our side. Try again in a minute.'

class Refused extends Error {
  constructor(data, status) {
    super('refused')
    this.data = data ?? {}
    this.status = status
  }
}
async function post(path, body) {
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {
    throw new Refused(null, 0)
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Refused(data, response.status)
  return data
}

async function submit() {
  if (busy) return
  const read = readWallet(input.value)
  if (!read) {
    say(wrong(input.value), true)
    input.focus()
    return
  }
  say('')
  setBusy(true, read.name ? 'Finding it' : 'Opening')
  try {
    const found = read.address ? { address: read.address } : await post('/api/web/resolve', { name: read.name })
    goText.textContent = 'Opening'
    const story = loadStory()
    story.catch(() => {})
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const job = await post('/api/web/recap', { wallet: found.address, timeZone })
    await show(await story, { wallet: found.address, name: found.name ?? null, label: found.name ?? shortAddress(found.address), job, example: false })
  } catch (error) {
    if (!(error instanceof Refused)) say(FAILED)
    else if (error.data.reason === 'sol') offerSns(read.name, error.data.suggest)
    else if (error.status === 0) say(OFFLINE)
    else say(REASONS[error.data.reason] ?? FAILED, [400, 404].includes(error.status))
  } finally {
    setBusy(false)
  }
}

// The .sol names moved to .sns: one click takes the new form of the same name.
function offerSns(name, suggest) {
  if (!suggest) return say('Names that end in .sol have moved to .sns. Try the .sns name, or paste the address.', true)
  say(`${name} has moved. `, true)
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'link'
  button.textContent = `Use ${suggest}`
  button.addEventListener('click', () => {
    input.value = suggest
    submit()
  })
  msg.append(button)
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  submit()
})

sample.addEventListener('click', async () => {
  if (busy) return
  say('')
  setBusy(true, 'Opening')
  try {
    await show(await loadStory(), { ...SAMPLE, name: null, job: null, example: true })
  } catch {
    say(navigator.onLine ? FAILED : OFFLINE)
  } finally {
    setBusy(false)
  }
})

// ---- the story --------------------------------------------------------------------------------

const stage = $('story')
let storyOpen = false
let loading = null
// The built story leaves window.purrfolioStory = { open(stage, options), close() }.
function loadStory() {
  loading ??= (async () => {
    const response = await fetch('/story/manifest.json')
    if (!response.ok) throw new Error('no story')
    const { script, style } = await response.json()
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: style }))
    await new Promise((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = script
      tag.onload = resolve
      tag.onerror = reject
      document.head.append(tag)
    })
    return window.purrfolioStory
  })()
  loading.catch(() => (loading = null))
  return loading
}

let opener = null
async function show(story, options) {
  opener = options.example ? sample : input
  storyOpen = true
  document.body.classList.add('in-story')
  $('landing').hidden = true
  stage.hidden = false
  // The browser's back button closes the story like Close does.
  history.pushState({ story: true }, '')
  story.open(stage, { ...options, onClose: () => history.back(), onChange: () => ((change = true), history.back()), onStore: openStore, sample: SAMPLE })
}
let change = false
addEventListener('popstate', () => {
  if (!storyOpen) return
  storyOpen = false
  store.close()
  window.purrfolioStory.close()
  stage.hidden = true
  $('landing').hidden = false
  document.body.classList.remove('in-story')
  if (change) {
    input.value = ''
    form.classList.remove('typed')
  }
  ;(change ? input : opener)?.focus({ preventScroll: true })
  change = false
})

// A page kept from before with a story in its history starts at the landing.
if (history.state?.story) history.replaceState(null, '')

// Whether pasted wallets are read right now: known before somebody types one in.
fetch('/api/web/status')
  .then((response) => response.json())
  .then(({ open }) => {
    if (open !== false) return
    input.disabled = true
    go.disabled = true
    say(REASONS.closed)
  })
  .catch(() => {})
