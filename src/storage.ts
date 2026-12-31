// Some private browsers throw even on reading window.localStorage.
export function readSetting(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function saveSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

// Remember the panel a visitor chose across an OAuth redirect in this tab.
// This flag can only open a dialog. It never grants access or starts Checkout.
const membershipKey = 'pilar.openMembership'
export function requestMembership(open: boolean) {
  try {
    if (open) sessionStorage.setItem(membershipKey, String(Date.now() + 15 * 60 * 1000))
    else sessionStorage.removeItem(membershipKey)
  } catch {
    // When tab storage is blocked, Membership & billing is still in the profile.
  }
}

export function membershipRequested() {
  try {
    return Number(sessionStorage.getItem(membershipKey)) > Date.now()
  } catch {
    return false
  }
}
