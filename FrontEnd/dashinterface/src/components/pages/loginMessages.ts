export const SIGN_IN_FAILED = "Sign-in didn't work. Try again."

/** What the sign-in screen says for an error code from the Microsoft callback. */
export function loginErrorMessage(code: string): string {
  switch (code) {
    case 'sso_cancelled': return 'Sign-in was cancelled.'
    case 'no_employee': return "Your Microsoft account isn't set up in FreightOS yet. Ask your administrator."
    case 'account_disabled': return 'Your FreightOS access is turned off. Ask your administrator.'
    default: return SIGN_IN_FAILED
  }
}
