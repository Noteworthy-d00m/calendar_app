# Day Score

A local calendar for training and not drinking, with a food log and tasks. It scores each day and shows what you missed first.

- **Run:** download `app/DayScore.exe`, put it in its own folder and open it. It uses Microsoft Edge (or Chrome) to draw its window.
- **Your data:** `data/dayscore.json`, next to the exe. A copy goes to `data/backups` before the first save of each day (last 60 kept).
- **Score:** points done divided by points planned. Small 1, Matters 3, Critical 5. A training session is 5, a dry day is 5. A day with a drink gets 0 of those 5. Healthy eating is 1 to 5 out of 5, set by you or worked out from foods marked good or not good. Unrated days are not scored.
- **Carry over:** one-off tasks you miss move to today with a late label. Repeating tasks just count as missed.
- **Every day list:** did it or didn't, 3 points each. Counts from the day a habit is added.
- **Sleep:** fell asleep, woke up and a 1 to 5 rating, saved on the day you woke up. Not scored.
- **Start date:** days before it are practice and are not scored. Logged drinks always stay in the drink history. Change it in Settings.
- **Evening reminder:** off until you turn it on in Settings. It adds a daily task to Windows Task Scheduler that only pops up if the day is not filled in.
- **Phone:** the same app runs from GitHub Pages (`ui/`) and can be installed from the browser. It works offline.
- **Sync:** optional, in Settings. Every entry is encrypted on the device (AES-256-GCM, key from your sync password with PBKDF2) before it goes to Supabase. A lost password can't be reset. Database script: `sync/supabase.sql`.
- **Every day stands alone:** ticking or adding something on a past day never changes another day.
- **Dry streak:** counts logged dry days since the last drink. Days you did not log are not counted as dry.
- **Keys:** arrows change day, `n` adds a task, `t` jumps to today.

## Build (Go 1.22 or newer)

    go build -trimpath -ldflags "-H windowsgui -s -w" -o app/DayScore.exe .

Run the tests with `node core.test.js`, `node merge.test.js` and `go test .` `icon.py` regenerates the icon.

`data/` is in `.gitignore`, so what you log is not uploaded with the code. Each device keeps its own full copy. The font is Instrument Sans (SIL Open Font License, see `FONT-LICENSE.txt`).
