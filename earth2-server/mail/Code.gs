// Sends Earth 2's codes and keys from your own Gmail. Paste this into a project at script.google.com.
// Put a long random text between the quotes, and give the same text to Cloudflare as MAIL_SECRET.
const SECRET = ''

function doPost(e) {
  const answer = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
  try {
    const m = JSON.parse(e.postData.contents)
    if (SECRET.length < 20) return answer({ ok: false, error: 'Fill in SECRET first' })
    if (m.secret !== SECRET) return answer({ ok: false, error: 'Wrong secret' })
    if (!/^[a-z0-9.]+@gmail\.com$/.test(m.to)) return answer({ ok: false, error: 'Not a Gmail address' })
    MailApp.sendEmail({ to: m.to, subject: String(m.subject).slice(0, 150), body: String(m.text).slice(0, 3000), name: 'Earth 2' })
    return answer({ ok: true })
  } catch (err) {
    return answer({ ok: false, error: String(err) })
  }
}

// Run this once in the editor. Google asks for permission, then you get a test email.
function test() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Earth 2 can send email', 'It works.')
}
