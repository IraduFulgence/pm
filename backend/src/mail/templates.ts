import type { Email } from './mail.service.js';

/** Every email: one simple layout that reads well in any mail app, plus a plain-text version. */

const esc = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

const ACCENT = '#4f46e5';
const MUTED = '#6b7280';

type To = { email: string; name: string };

function layout(content: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">
<tr><td style="padding:24px 28px 8px"><span style="display:inline-block;background:${ACCENT};color:#fff;font-weight:700;font-size:12px;border-radius:6px;padding:6px 7px">PM</span> <strong style="font-size:15px;vertical-align:middle">PMK</strong></td></tr>
<tr><td style="padding:8px 28px 24px;font-size:15px;line-height:1.55">${content}</td></tr>
</table>
<p style="max-width:560px;font-size:12px;color:${MUTED};line-height:1.5;margin:16px auto 0">${footer}</p>
</td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:${ACCENT};color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:8px;display:inline-block">${esc(label)}</a></p>`;

const p = (html: string) => `<p style="margin:0 0 14px">${html}</p>`;

export type CredentialsReason = 'new' | 'reset' | 'set';

export function credentialsEmail(o: {
  to: To;
  password: string;
  reason: CredentialsReason;
  organization: string | null;
  by: string;
  appUrl: string;
}): Email {
  const login = `${o.appUrl}/login`;
  const where = o.organization ?? 'the PMK platform';
  const intro = {
    new: `${o.by} created an account for you at ${where}.`,
    reset: `${o.by} sent you new login details for ${where}. Your old password no longer works.`,
    set: `${o.by} changed your password for ${where}. Your old password no longer works.`,
  }[o.reason];
  const advice =
    o.reason === 'set'
      ? 'You can change it in Settings after signing in.'
      : 'This is a temporary password: change it in Settings after you sign in.';
  const subject =
    o.reason === 'new'
      ? `Your account at ${where}`
      : `Your new password for ${where}`;
  const html = layout(
    p(`Hi ${esc(o.to.name)},`) +
      p(esc(intro)) +
      `<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin:4px 0 8px"><tr><td style="padding:14px 16px;font-size:14px">
<div style="color:${MUTED};font-size:12px">Email</div><div style="font-weight:600;margin-bottom:10px">${esc(o.to.email)}</div>
<div style="color:${MUTED};font-size:12px">Password</div><div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:16px;font-weight:600;letter-spacing:.5px">${esc(o.password)}</div>
</td></tr></table>` +
      button(login, 'Sign in') +
      p(`<span style="color:${MUTED};font-size:13px">${esc(advice)}</span>`),
    `You got this email because ${esc(o.by)} manages your account at ${esc(where)}. If you didn't expect it, tell them.`,
  );
  const text = `Hi ${o.to.name},

${intro}

Email: ${o.to.email}
Password: ${o.password}

Sign in: ${login}

${advice}`;
  return { to: o.to, subject, html, text };
}

export function passwordResetEmail(o: {
  to: To;
  link: string;
  minutes: number;
}): Email {
  const html = layout(
    p(`Hi ${esc(o.to.name)},`) +
      p(
        'Someone asked to reset the password of your PMK account. Choose a new one here:',
      ) +
      button(o.link, 'Choose a new password') +
      p(
        `<span style="color:${MUTED};font-size:13px">The link works once, for ${o.minutes} minutes. Or copy it into your browser: ${esc(o.link)}</span>`,
      ),
    "If you didn't ask for this, ignore this email: your password stays the same.",
  );
  const text = `Hi ${o.to.name},

Someone asked to reset the password of your PMK account. Choose a new one here (the link works once, for ${o.minutes} minutes):

${o.link}

If you didn't ask for this, ignore this email: your password stays the same.`;
  return { to: o.to, subject: 'Reset your PMK password', html, text };
}

export interface ReminderTask {
  key: string;
  title: string;
  project: string;
  dueDate: string | null;
  assignee?: string;
}

export interface ReminderSection {
  title: string;
  /** Red heading */
  urgent?: boolean;
  /** Tasks others did, waiting for this person's review */
  review?: boolean;
  tasks: ReminderTask[];
  /** How many there are when `tasks` is shortened */
  total: number;
}

const fmtDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export function reminderEmail(o: {
  to: To;
  organization: string;
  today: string;
  sections: ReminderSection[];
  appUrl: string;
}): Email {
  const mine = o.sections.filter((s) => !s.tasks[0]?.assignee);
  const count = (list: ReminderSection[], urgent: boolean) =>
    list.filter((s) => !!s.urgent === urgent).reduce((n, s) => n + s.total, 0);
  const overdue = count(mine, true);
  const open = count(mine, false) + overdue;
  const reviews = o.sections.find((s) => s.review)?.total ?? 0;
  const waiting = reviews
    ? ` ${reviews} task${reviews === 1 ? ' is' : 's are'} waiting for your review.`
    : '';
  const summary =
    (overdue
      ? `You have ${overdue} overdue task${overdue === 1 ? '' : 's'}${open > overdue ? ` and ${open - overdue} more open` : ''}.`
      : open
        ? `You have ${open} open task${open === 1 ? '' : 's'}.`
        : reviews
          ? ''
          : 'Some tasks in your projects are overdue.') + waiting;
  const subject = overdue
    ? `${overdue} overdue task${overdue === 1 ? '' : 's'}, ${fmtDay(o.today)}`
    : !open && reviews
      ? `${reviews} task${reviews === 1 ? '' : 's'} to review, ${fmtDay(o.today)}`
      : `Your tasks for ${fmtDay(o.today)}`;

  const row = (t: ReminderTask) =>
    `<tr><td style="padding:9px 0;border-top:1px solid #f0f1f3;font-size:14px">
<div><span style="color:${MUTED};font-size:12px">${esc(t.key)}</span> ${esc(t.title)}</div>
<div style="color:${MUTED};font-size:12px">${esc(t.project)}${t.assignee ? ` · ${esc(t.assignee)}` : ''}</div></td>
<td align="right" style="padding:9px 0 9px 12px;border-top:1px solid #f0f1f3;font-size:12px;white-space:nowrap;color:${MUTED}">${t.dueDate ? `Due ${fmtDay(t.dueDate)}` : ''}</td></tr>`;
  const sections = o.sections
    .map(
      (s) =>
        `<h3 style="margin:22px 0 4px;font-size:14px;color:${s.urgent ? '#dc2626' : '#111827'}">${esc(s.title)} (${s.total})</h3>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${s.tasks.map(row).join('')}</table>` +
        (s.total > s.tasks.length
          ? `<p style="margin:6px 0 0;font-size:12px;color:${MUTED}">And ${s.total - s.tasks.length} more.</p>`
          : ''),
    )
    .join('');
  const html = layout(
    p(`Hi ${esc(o.to.name)},`) +
      p(esc(summary.trim())) +
      sections +
      button(`${o.appUrl}/tasks`, 'Open my tasks'),
    `Your daily reminder from ${esc(o.organization)}. To stop it, turn off “Daily task email” in Settings.`,
  );
  const text = `Hi ${o.to.name},

${summary.trim()}
${o.sections
  .map(
    (s) =>
      `\n${s.title} (${s.total})\n` +
      s.tasks
        .map(
          (t) =>
            `- ${t.key} ${t.title} (${t.project}${t.assignee ? `, ${t.assignee}` : ''})${t.dueDate ? `, due ${fmtDay(t.dueDate)}` : ''}`,
        )
        .join('\n') +
      (s.total > s.tasks.length
        ? `\n  and ${s.total - s.tasks.length} more`
        : ''),
  )
  .join('\n')}

Open your tasks: ${o.appUrl}/tasks

To stop this email, turn off “Daily task email” in Settings.`;
  return { to: o.to, subject, html, text };
}

export function testEmail(o: {
  to: To;
  provider: string;
  appUrl: string;
}): Email {
  const text = `Email from PMK works. It was sent with ${o.provider}, and links point to ${o.appUrl}.`;
  return {
    to: o.to,
    subject: 'PMK test email',
    html: layout(
      p(`Hi ${esc(o.to.name)},`) + p(esc(text)),
      'Sent from Settings.',
    ),
    text: `Hi ${o.to.name},\n\n${text}`,
  };
}

export function reviewRequestEmail(o: {
  to: To;
  by: string;
  task: string;
  title: string;
  project: string;
  note: string;
  link: string;
}): Email {
  const intro = `${o.by} asked you to review ${o.task} “${o.title}” in ${o.project}.`;
  const html = layout(
    p(`Hi ${esc(o.to.name)},`) +
      p(esc(intro)) +
      (o.note ? quote(o.note) : '') +
      button(o.link, 'Review the task') +
      p(
        `<span style="color:${MUTED};font-size:13px">Approve it to mark it done, or ask for changes to send it back.</span>`,
      ),
    'You got this email because you were chosen as the reviewer.',
  );
  const text = `Hi ${o.to.name},

${intro}
${o.note ? `\n“${o.note}”\n` : ''}
Review it: ${o.link}

Approve it to mark it done, or ask for changes to send it back.`;
  return {
    to: o.to,
    subject: `Review requested: ${o.task} ${o.title}`,
    html,
    text,
  };
}

export function reviewResultEmail(o: {
  to: To;
  by: string;
  approved: boolean;
  task: string;
  title: string;
  note: string;
  link: string;
}): Email {
  const intro = o.approved
    ? `${o.by} approved ${o.task} “${o.title}”. It is done.`
    : `${o.by} asked for changes to ${o.task} “${o.title}”. It is back in progress.`;
  const html = layout(
    p(`Hi ${esc(o.to.name)},`) +
      p(esc(intro)) +
      (o.note ? quote(o.note) : '') +
      button(o.link, 'Open the task'),
    'You got this email because the task is assigned to you.',
  );
  const text = `Hi ${o.to.name},

${intro}
${o.note ? `\n“${o.note}”\n` : ''}
Open it: ${o.link}`;
  return {
    to: o.to,
    subject: `${o.approved ? 'Approved' : 'Changes requested'}: ${o.task} ${o.title}`,
    html,
    text,
  };
}

const quote = (text: string) =>
  `<p style="margin:0 0 14px;padding:10px 14px;border-left:3px solid #e5e7eb;color:#374151;white-space:pre-wrap">${esc(text)}</p>`;
