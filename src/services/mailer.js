const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

function isConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function getOutboxDir() {
  return process.env.CLUBDERQUI_OUTBOX_DIR || path.join(__dirname, '..', '..', 'data', 'outbox');
}

// Sin SMTP configurado, el email no se pierde: queda guardado en data/outbox
// como si se hubiera mandado, para que la demo funcione de punta a punta
// igual (y para poder revisar el contenido) hasta que el club dé de alta
// una cuenta de correo real para esto.
async function sendMail({ to, subject, html, attachments }) {
  if (isConfigured()) {
    await getTransport().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to, subject, html, attachments,
    });
    return { sent: true, mode: 'smtp' };
  }
  const outboxDir = getOutboxDir();
  if (!fs.existsSync(outboxDir)) fs.mkdirSync(outboxDir, { recursive: true });
  const safeTo = to.replace(/[^a-z0-9@._-]/gi, '_');
  const stamp = Date.now();
  const filePath = path.join(outboxDir, `${stamp}-${safeTo}.html`);
  const attachmentPaths = (attachments || []).map((att, i) => {
    const attPath = path.join(outboxDir, `${stamp}-${safeTo}-${i}-${att.filename}`);
    fs.writeFileSync(attPath, att.content);
    return attPath;
  });
  const attachmentsNote = attachmentPaths.length
    ? `<!-- Adjuntos guardados en: ${attachmentPaths.join(', ')} -->\n` : '';
  fs.writeFileSync(filePath, `<!-- Para: ${to} | Asunto: ${subject} -->\n${attachmentsNote}${html}`);
  return { sent: false, mode: 'outbox', filePath, attachmentPaths };
}

module.exports = { isConfigured, sendMail };
