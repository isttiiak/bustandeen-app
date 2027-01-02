# bustan-share

Draws a view of the app into a PNG and hands it to Android's share sheet, or saves it to the phone's pictures. Used through
`src/platform/shareImage.ts`, for the ayah cards.

- The picture goes into `cache/share/`, the only folder other apps can be given a file from (`BustanShareProvider`), and only the
  one file, only to the app the person picks. Pictures older than an hour are deleted when the next one is made.
- Saving uses the phone's media store, which needs no permission from Android 10. On older phones `canSave` is false.
- No iOS part yet.
