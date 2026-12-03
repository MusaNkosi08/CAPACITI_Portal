const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { badRequest } = require('../middleware/error');

const ROOT = path.join(__dirname, '..', 'uploads');
// "public" = images any signed-in user may load. "private" = CVs, served only
// through an access-checked route.
const DIRS = {
  img: path.join(ROOT, 'img'),
  cv: path.join(ROOT, 'private', 'cv'),
};
for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });

const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const PDF_TYPES = { 'application/pdf': 'pdf' };

function matchesImage(mime, buf) {
  const hex = buf.subarray(0, 12).toString('hex');
  switch (mime) {
    case 'image/png': return hex.startsWith('89504e470d0a1a0a');
    case 'image/jpeg': return hex.startsWith('ffd8ff');
    case 'image/gif': return hex.startsWith('474946383761') || hex.startsWith('474946383961');
    case 'image/webp': return hex.startsWith('52494646') && buf.subarray(8, 12).toString() === 'WEBP';
    default: return false;
  }
}

/**
 * Decode a data URL, check its type and size, write it to disk.
 * Returns the stored relative path, e.g. "img/ab12.png" or "private/cv/cd34.pdf".
 */
function saveDataUrl(dataUrl, kind) {
  if (typeof dataUrl !== 'string') throw badRequest('errors.fileMissing');
  const match = /^data:([\w/+.-]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) throw badRequest('errors.fileInvalid');
  const mime = match[1];
  const types = kind === 'cv' ? PDF_TYPES : IMAGE_TYPES;
  const ext = types[mime];
  if (!ext) throw badRequest(kind === 'cv' ? 'errors.cvMustBePdf' : 'errors.imageType');
  const buf = Buffer.from(match[2], 'base64');
  const max = kind === 'cv' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (buf.length > max) throw badRequest('errors.fileTooLargeMb', { mb: max / 1024 / 1024 });
  // Check the real file signature, not just the declared type.
  if (kind === 'cv' && buf.subarray(0, 5).toString() !== '%PDF-') throw badRequest('errors.cvMustBePdf');
  if (kind === 'img' && !matchesImage(mime, buf)) throw badRequest('errors.imageType');

  const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(DIRS[kind], name), buf);
  return kind === 'cv' ? `private/cv/${name}` : `img/${name}`;
}

function removeStored(relPath) {
  if (!relPath) return;
  const full = path.join(ROOT, relPath);
  if (full.startsWith(ROOT)) fs.rm(full, { force: true }, () => {});
}

function absolute(relPath) {
  const full = path.join(ROOT, relPath);
  if (!full.startsWith(ROOT)) throw badRequest('errors.fileInvalid');
  return full;
}

/** Public URL for an image path (served behind auth at /uploads/img). */
function imageUrl(relPath) {
  return relPath ? `/uploads/${relPath}` : null;
}

module.exports = { saveDataUrl, removeStored, absolute, imageUrl, ROOT, DIRS };
