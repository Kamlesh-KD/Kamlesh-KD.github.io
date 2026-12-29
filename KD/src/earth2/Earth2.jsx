import { useEffect, useRef, useState } from 'react'
import { SERVER } from './config'

const SKINS = [['#f3d3b8', 'Light'], ['#d9a47c', 'Tan'], ['#a86f47', 'Brown'], ['#6b4226', 'Dark brown']]
const SHIRTS = [['#5329c5', 'Purple'], ['#e4572e', 'Red'], ['#17805f', 'Green'], ['#f2b134', 'Yellow'], ['#2f7fd1', 'Blue'], ['#d64a8a', 'Pink']]

async function call(path, body) {
  let r
  try {
    r = await fetch(SERVER + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new Error("Couldn't reach Earth 2. Check your connection and try again.")
  }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error ?? 'Something went wrong. Try again.')
  return data
}

// Trade the key for a one-time ticket, then go to the planet. The key itself never appears in an address.
async function enter(key) {
  const { ticket } = await call('/api/login', { key })
  location.assign(`${SERVER}/#t=${ticket}`)
}

// Remember a sign-up that is waiting for its code, so closing the page loses nothing.
const WAITING = 'earth2-waiting'
const waiting = {
  load() {
    try {
      const w = JSON.parse(localStorage.getItem(WAITING))
      return w?.id && w.until > Date.now() ? w : null
    } catch { return null }
  },
  save(w) { try { localStorage.setItem(WAITING, JSON.stringify(w)) } catch { /* private mode: the server still remembers */ } },
  clear() { try { localStorage.removeItem(WAITING) } catch { /* nothing was saved */ } },
}

export default function Earth2() {
  const [tab, setTab] = useState('new')
  const [made, setMade] = useState(null)
  const [status, setStatus] = useState(null)

  useEffect(() => {
    if (SERVER) call('/api/status').then(setStatus).catch(() => {})
  }, [])

  return (
    <main className="e2">
      <a className="e2-back" href="../">Kamlesh Ranabhat</a>
      <img className="e2-planet" src="../earth2.jpg" alt="Earth 2 seen from space, with Africa, Europe and the Atlantic" />
      <section className="e2-side">
        <h1>Earth 2</h1>
        <p className="e2-intro">
          The real Earth at 1:100, with its own physics. Register as a human, then walk it, drive it, build on it and talk with whoever else is there.
          {status?.online > 0 && ` ${status.online} ${status.online === 1 ? 'person is' : 'people are'} there now.`}
        </p>
        <div className="e2-card">
          {!SERVER ? (
            <p>The planet isn’t open yet. Come back soon.</p>
          ) : made ? (
            <Key made={made} />
          ) : (
            <>
              <div className="e2-tabs" role="group" aria-label="How do you want to enter?">
                <button type="button" aria-pressed={tab === 'new'} onClick={() => setTab('new')}>I’m new here</button>
                <button type="button" aria-pressed={tab === 'key'} onClick={() => setTab('key')}>I have a key</button>
              </div>
              {tab === 'new' ? <Register onMade={setMade} /> : <Login />}
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function useSubmit(action) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try { await action() } catch (err) { setError(err.message); setBusy(false) }
  }
  return { error, busy, submit, done: () => setBusy(false) }
}

function Swatches({ label, name, colors, value, onChange }) {
  return (
    <fieldset className="e2-swatches">
      <legend>{label}</legend>
      {colors.map(([color, title], i) => (
        <label key={color} style={{ '--c': color }} title={title}>
          <input type="radio" name={name} checked={value === i} onChange={() => onChange(i)} aria-label={title} />
          <span />
        </label>
      ))}
    </fieldset>
  )
}

function Register({ onMade }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(() => waiting.load())
  const [name, setName] = useState('')
  const [skin, setSkin] = useState(1)
  const [shirt, setShirt] = useState(0)
  const [sex, setSex] = useState(0)
  const { error, busy, submit, done } = useSubmit(async () => {
    const r = await call('/api/register', { name, email, skin, shirt, sex })
    const w = { id: r.id, until: r.until, name, email, skin, shirt, sex, note: r.note }
    waiting.save(w)
    setSent(w)
  })
  if (sent) {
    const back = () => {
      waiting.clear()
      setName(sent.name); setEmail(sent.email); setSkin(sent.skin); setShirt(sent.shirt); setSex(sent.sex ?? 0)
      setSent(null)
      done()
    }
    return <Code sent={sent} onSent={(w) => { waiting.save(w); setSent(w) }} onMade={(m) => { waiting.clear(); onMade(m) }} onBack={back} />
  }
  return (
    <form onSubmit={submit}>
      <div className="e2-look">
        <svg viewBox="0 0 60 92" aria-hidden="true">
          <rect x="17" y="60" width="11" height="28" rx="3" fill="#2c2440" /><rect x="32" y="60" width="11" height="28" rx="3" fill="#2c2440" />
          <rect x="6" y="37" width="8" height="26" rx="4" fill={SKINS[skin][0]} /><rect x="46" y="37" width="8" height="26" rx="4" fill={SKINS[skin][0]} />
          <rect x="13" y="32" width="34" height="36" rx="14" fill={SHIRTS[shirt][0]} />
          {sex === 1 && <path d="M14 18a16 16 0 0 1 32 0v18q-4 5-8 1H22q-4 4-8-1z" fill="#2c2440" />}<circle cx="30" cy="18" r="14" fill={SKINS[skin][0]} /><path d="M15 17a15 15 0 0 1 30 0q-15-7-30 0z" fill="#2c2440" />
          <circle cx="25" cy="20" r="1.8" fill="#2c2440" /><circle cx="35" cy="20" r="1.8" fill="#2c2440" />
        </svg>
        <div>
          <fieldset className="e2-sex">
            <legend>I am a</legend>
            {['man', 'woman'].map((w, i) => (
              <label key={w}><input type="radio" name="sex" checked={sex === i} onChange={() => setSex(i)} />{w}</label>
            ))}
          </fieldset>
          <Swatches label="Skin" name="skin" colors={SKINS} value={skin} onChange={setSkin} />
          <Swatches label="Shirt" name="shirt" colors={SHIRTS} value={shirt} onChange={setShirt} />
        </div>
      </div>
      <label className="e2-field" htmlFor="e2-name">Your name on Earth 2</label>
      <input id="e2-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={18} required autoComplete="off" />
      <p className="e2-hint">Everyone there can see it. It doesn’t have to be your real name.</p>
      <Gmail id="e2-mail" value={email} onChange={setEmail} />
      <p className="e2-hint">We send a code here to check it’s yours. Nobody on Earth 2 sees it, and only a scrambled version is stored.</p>
      {error && <p className="e2-error" role="alert">{error}</p>}
      <button className="e2-go" disabled={busy}>{busy ? 'Sending the code' : 'Send me a code'}</button>
    </form>
  )
}

function Gmail({ id, value, onChange }) {
  return (
    <>
      <label className="e2-field e2-gap" htmlFor={id}>Your Gmail address</label>
      <input id={id} type="email" value={value} onChange={(e) => onChange(e.target.value)} placeholder="name@gmail.com" required autoComplete="email" />
    </>
  )
}

function Code({ sent, onSent, onMade, onBack }) {
  const [code, setCode] = useState('')
  const [again, setAgain] = useState('')
  const { error, busy, submit } = useSubmit(async () => { setAgain(''); onMade(await call('/api/verify', { id: sent.id, code })) })
  const fresh = useSubmit(async () => {
    setAgain('')
    const { name, email, skin, shirt, sex } = sent
    const r = await call('/api/register', { name, email, skin, shirt, sex, fresh: true })
    onSent({ ...sent, id: r.id, until: r.until, note: undefined })
    setCode('')
    setAgain(r.note ?? 'A new code is on its way. The old one no longer works.')
    fresh.done()
  })
  const until = new Date(sent.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return (
    <form onSubmit={submit}>
      <h2>Enter your code</h2>
      <p>{sent.note ? `${sent.note} ` : ''}Look for a 6-digit code in {sent.email}. It works until {until}. If you don’t see it, check Spam.</p>
      <label className="e2-field e2-gap" htmlFor="e2-code">Code</label>
      <input id="e2-code" className="e2-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
      {again && <p className="e2-hint" role="status">{again}</p>}
      {(error || fresh.error) && <p className="e2-error" role="alert">{error || fresh.error}</p>}
      <button className="e2-go" disabled={busy}>{busy ? 'Checking' : 'Register'}</button>
      <button type="button" className="e2-link" disabled={fresh.busy} onClick={fresh.submit}>{fresh.busy ? 'Sending' : 'Send a new code'}</button>
      <button type="button" className="e2-link" onClick={onBack}>Change my details</button>
    </form>
  )
}

function Key({ made }) {
  const [copied, setCopied] = useState(false)
  const box = useRef(null)
  const { error, busy, submit } = useSubmit(() => enter(made.key))
  const copy = async () => {
    try { await navigator.clipboard.writeText(made.key); setCopied(true) } catch { box.current.select() }
  }
  return (
    <form onSubmit={submit}>
      <h2>Welcome, {made.name}</h2>
      <label className="e2-field" htmlFor="e2-made">Your access key</label>
      <input id="e2-made" ref={box} className="e2-key" readOnly value={made.key} onFocus={(e) => e.target.select()} />
      <p className="e2-hint">Save it now, for example in your password manager. It is shown only this once. If you lose it, we can email you a new one.</p>
      {error && <p className="e2-error" role="alert">{error}</p>}
      <button type="button" className="e2-second" onClick={copy}>{copied ? 'Copied' : 'Copy key'}</button>
      <button className="e2-go" disabled={busy}>{busy ? 'Leaving for Earth 2' : 'I saved it, take me there'}</button>
    </form>
  )
}

function Login() {
  const [key, setKey] = useState('')
  const [lost, setLost] = useState(false)
  const { error, busy, submit } = useSubmit(() => enter(key))
  if (lost) return <Lost onBack={() => setLost(false)} />
  return (
    <form onSubmit={submit}>
      <label className="e2-field" htmlFor="e2-key">Your access key</label>
      <input id="e2-key" className="e2-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="current-password" spellCheck={false} />
      {error && <p className="e2-error" role="alert">{error}</p>}
      <button className="e2-go" disabled={busy}>{busy ? 'Opening the way' : 'Log in'}</button>
      <button type="button" className="e2-link" onClick={() => setLost(true)}>Lost access key</button>
    </form>
  )
}

function Lost({ onBack }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const { error, busy, submit } = useSubmit(async () => { await call('/api/recover', { email }); setSent(true) })
  if (sent) {
    return (
      <div>
        <h2>Check your Gmail</h2>
        <p>If {email} has a human on Earth 2, a new access key is on its way. Use it within 24 hours. Your old key stops working once you log in with the new one.</p>
        <button type="button" className="e2-go" onClick={onBack}>I have the new key</button>
      </div>
    )
  }
  return (
    <form onSubmit={submit}>
      <h2>Lost access key</h2>
      <Gmail id="e2-lost" value={email} onChange={setEmail} />
      <p className="e2-hint">Use the address you registered with. We’ll email you a new key.</p>
      {error && <p className="e2-error" role="alert">{error}</p>}
      <button className="e2-go" disabled={busy}>{busy ? 'Sending' : 'Email me a new key'}</button>
      <button type="button" className="e2-link" onClick={onBack}>Back to login</button>
    </form>
  )
}
