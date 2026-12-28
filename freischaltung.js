'use strict';

let memberApprovalRevision = 0;

function clearMemberApprovals() {
  memberApprovalRevision++;
  el('memberApprovalsRows').replaceChildren();
  el('memberApprovalsStatus').textContent = '';
}

function syncMemberApprovalAccess() {
  const allowed = hasShopResponsibilities();
  el('memberApprovalsLink').hidden = !allowed;
  if (!allowed && el('memberapprovals').classList.contains('active')) showPage('profile');
}

async function loadMemberApprovals(successMessage = '') {
  if (!hasShopResponsibilities() || !el('memberapprovals').classList.contains('active')) return;
  const revision = ++memberApprovalRevision;
  const actor = member.id;
  const root = el('memberApprovalsRows');
  const status = el('memberApprovalsStatus');
  root.replaceChildren();
  status.textContent = 'Offene Freischaltungen werden geladen …';
  const current = () => revision === memberApprovalRevision && member?.id === actor && hasShopResponsibilities();
  try {
    const rows = checked(await db.rpc('kug_pending_member_approvals')) || [];
    if (!current()) return;
    status.textContent = successMessage;
    if (!rows.length) {
      root.append(textNode('p', 'Keine offenen Freischaltungen.', 'form-note'));
      return;
    }

    for (const row of rows) {
      const entry = textNode('div', '', 'member-entry');
      const name = row.display_name || row.email || 'Mitglied';
      const approve = button('Freischalten', async () => {
        if (!current() || approve.disabled || !confirm('Mitglied „' + name + '“ freischalten?')) return;
        root.querySelectorAll('button').forEach(button => button.disabled = true);
        status.textContent = 'Freischaltung wird gespeichert …';
        try {
          checked(await db.rpc('admin_set_member', {p_user: row.member_id, p_approved: true}));
          if (current()) await loadMemberApprovals('Mitglied freigeschaltet.');
        } catch (error) {
          if (!current()) return;
          message('memberApprovalsStatus', error, 'Freischaltung fehlgeschlagen.');
          root.querySelectorAll('button').forEach(button => button.disabled = false);
        }
      });
      entry.append(textNode('strong', name));
      if (row.email && row.email !== name) entry.append(textNode('span', row.email, 'meta'));
      entry.append(approve);
      root.append(entry);
    }
  } catch (error) {
    if (current()) message('memberApprovalsStatus', error, 'Offene Freischaltungen konnten nicht geladen werden.');
  }
}
