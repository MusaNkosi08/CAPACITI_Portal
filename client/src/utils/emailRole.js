// Mirrors server/services/emailRoles.js so the form can show the role as you
// type. The server is the authority; this is only for instant feedback.
const NAME_SURNAME = /^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*$/;
const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const STAFF = { candidate: 'candidate', techteam: 'tech_team', tdc: 'tdc' };

export function roleFromEmail(raw, capacitiDomain) {
  const email = String(raw || '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1) return { error: 'validation.emailInvalid' };
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l)) || !LOCAL_PART.test(local) || local.includes('..')) {
    return { error: 'validation.emailInvalid' };
  }
  if (domain === capacitiDomain) return { error: 'validation.emailRoleMissing' };
  if (domain.endsWith(`.${capacitiDomain}`)) {
    const role = STAFF[domain.slice(0, -(capacitiDomain.length + 1))];
    if (!role) return { error: 'validation.emailRoleUnknown' };
    if (!NAME_SURNAME.test(local)) return { error: 'validation.emailNameSurname' };
    return { role };
  }
  const idx = labels.indexOf('recruiter');
  if (idx >= 1 && idx < labels.length - 1) return { role: 'recruiter' };
  return { error: 'validation.emailDomainNotAllowed' };
}

export function emailExamples(capacitiDomain) {
  return {
    candidate: `thandi.mokoena@candidate.${capacitiDomain}`,
    techteam: `ayanda.dube@techteam.${capacitiDomain}`,
    tdc: `lerato.nkosi@tdc.${capacitiDomain}`,
    recruiter: 'sam.naidoo@acme.recruiter.co.za',
  };
}

/** "thandi.mokoena" -> "Thandi Mokoena" */
export function nameFromEmail(raw) {
  const local = String(raw || '').split('@')[0];
  if (!NAME_SURNAME.test(local.toLowerCase())) return '';
  return local
    .split('.')
    .map((p) => p.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('-'))
    .join(' ');
}
