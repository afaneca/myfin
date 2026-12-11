# Announcements ("What's new")

Announcements tell users about new features. They are listed under the megaphone button in the top
bar, and the ones a user has not seen yet open in a dialog after login.

## Add an announcement

1. Add an entry to `src/features/announcements/announcements.ts`:
   - `id`: the highest existing id plus one. It sets the order and what counts as unseen, so never
     reuse or change the id of a published announcement.
   - `key`: name of its texts in the translation files.
   - `date` (`YYYY-MM-DD`) and `version`: shown to the user.
   - `tag`: `new`, `improved` or `experimental`.
   - `route` (optional): in-app route for the action button, e.g. `/profile`.
   - `image` (optional): see below.
2. Add `announcements.<key>.title`, `announcements.<key>.body` and, when there is a `route`,
   `announcements.<key>.cta` to the `translation.json` of every locale in `public/locales`.
3. Optionally, add one screenshot of the app in English to `public/announcements/` and set
   `image` to its path, e.g. `/announcements/year-planner.webp`. The same image is used in every
   language. It is shown at 2:1 and cropped from the top left corner, so export it at 1120x560. Use
   made-up data, never a real account.

## How unseen announcements work

- The API stores `last_seen_announcement_id` per user. Announcements with a higher id are unseen.
- It is empty for new users. The app then sets it to the latest id without showing anything, so they
  only get announcements added later.
- Users who already existed when the feature was released started at 0, so they get every
  announcement the next time they log in.
- Closing the dialog, or opening the list in the top bar, marks everything as seen.
- `show_announcements_on_login` controls whether the dialog opens after login. Users change it in
  the dialog or in their profile. The badge in the top bar shows up either way.
