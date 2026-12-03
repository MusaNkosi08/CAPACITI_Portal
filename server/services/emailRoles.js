/**
 * The role comes from the email address, never from the form.
 *
 *   name.surname@candidate.<CAPACITI_DOMAIN>  -> candidate
 *   name.surname@techteam.<CAPACITI_DOMAIN>   -> tech_team
 *   name.surname@tdc.<CAPACITI_DOMAIN>        -> tdc
 *   anyone@<company>.recruiter.<tld...>       -> recruiter (any company)
 *
 * This is only secure together with email verification: an address counts
 * once its owner has clicked the link sent to it.
 */
const { capacitiDomain } = require('./config');

const STAFF_SUBDOMAINS = { candidate: 'candidate', techteam: 'tech_team', tdc: 'tdc' };
const NAME_SURNAME = /^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*$/;
const LOCAL_PART = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Returns { role } or { error: i18nKey }. */
function roleFromEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1 || email.length > 254) return { error: 'validation.emailInvalid' };
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l)) || !LOCAL_PART.test(local) || local.includes('..')) {
    return { error: 'validation.emailInvalid' };
  }

  // CAPACITI addresses: the subdomain is the role.
  if (domain === capacitiDomain) return { error: 'validation.emailRoleMissing' };
  if (domain.endsWith(`.${capacitiDomain}`)) {
    const sub = domain.slice(0, -(capacitiDomain.length + 1));
    const role = STAFF_SUBDOMAINS[sub];
    if (!role) return { error: 'validation.emailRoleUnknown' };
    if (!NAME_SURNAME.test(local)) return { error: 'validation.emailNameSurname' };
    return { role, email };
  }

  // Recruiters: any company, but the domain must contain a "recruiter" label
  // with the company before it and a TLD after it (acme.recruiter.co.za).
  const idx = labels.indexOf('recruiter');
  if (idx >= 1 && idx < labels.length - 1) return { role: 'recruiter', email };

  return { error: 'validation.emailDomainNotAllowed' };
}

function examples() {
  return {
    candidate: `thandi.mokoena@candidate.${capacitiDomain}`,
    techteam: `ayanda.dube@techteam.${capacitiDomain}`,
    tdc: `lerato.nkosi@tdc.${capacitiDomain}`,
    recruiter: 'sam.naidoo@acme.recruiter.co.za',
  };
}

module.exports = { roleFromEmail, examples, STAFF_SUBDOMAINS };
