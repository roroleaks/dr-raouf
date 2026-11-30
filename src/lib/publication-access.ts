export const PUBLICATION_EDITOR_EMAIL = "raouf66@gmail.com";

export function isPublicationEditor(email: string | null | undefined): boolean {
  return email?.trim().toLowerCase() === PUBLICATION_EDITOR_EMAIL;
}