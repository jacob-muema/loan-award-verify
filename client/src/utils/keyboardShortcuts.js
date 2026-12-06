export function isEditableTarget(target) {
  if (!target || typeof target.tagName !== 'string') {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tag = target.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function hasOpenModalDialog() {
  return Boolean(document.querySelector('dialog[open]'));
}
