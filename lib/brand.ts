/**
 * The platform's name, in one place. «چراغ» (lamp) is the same everyday word in
 * Dari and Pashto. Change it here to rename the whole app.
 */
export const BRAND = {
  name: "چراغ",
  latin: "Cheragh",
  tagline: "معلم هوشمند برای همه شاگردان افغانستان",
} as const;

export const pageTitle = (page: string) => `${page} | ${BRAND.name}`;
