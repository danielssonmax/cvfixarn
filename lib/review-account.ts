/**
 * The account Apple's App Review signs in with. Its inbox does not exist, so it
 * could never receive a login code or link. Typing this address in the login or
 * signup popup therefore opens the password login (PasswordStep in
 * components/app/email-code-step.tsx) instead of sending an email.
 *
 * The account and its password are made by scripts/create-review-account.cjs,
 * which reads the address from this file. The password is never in the repository.
 *
 * No imports and no 'use client': the popups and the script both read this file.
 */
export const REVIEW_ACCOUNT_EMAIL = "appreview@cvfixaren.se"

export function isReviewAccount(email: string | null | undefined): boolean {
  return typeof email === "string" && email.trim().toLowerCase() === REVIEW_ACCOUNT_EMAIL
}
