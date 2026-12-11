/** Formats a date-only ISO string, read as UTC so it is the same day in every time zone. */
export const formatAnnouncementDate = (date: string, language: string) =>
  new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(date));
