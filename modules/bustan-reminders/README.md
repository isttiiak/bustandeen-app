# bustan-reminders

Android only. A new prayer reminder (`prayer:`) takes the older prayer reminders off the screen, and a new suhoor or iftar
reminder (`fasting:`) the older ones of those. No kind touches another; month reminders and anything else stay.

Android shows about 25 notifications of one app and then drops every new one without a word, so someone who never clears
the reminders would get none after five days (measured 2026-12-27). `expo-notifications` has no option for this. It lets an app
put its own `NotificationsService` in front of the library's through the intent filter's priority, and this module does that.
It adds no permission and has no JavaScript side.

Suhoor reminders carry their minutes in the name (`suhoor60`, `suhoor15`), so the later one takes the place of the earlier. A new
lead time needs its name in `KINDS`.

It also sets the waiting reminders again when the person allows exact alarms while the app is closed.

After an update of `expo-notifications`, check that `NotificationsService.getPresentationDelegate` is still open and that the
library's own receiver still has priority -1.
