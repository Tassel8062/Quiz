# Quiz Showdown 🎤

A Buzz!-style quiz show for up to 8 players. The TV shows the game and everyone plays on their own phone. It all runs on your home network, so no internet or accounts are needed.

## What's in the box

| Folder / file | What it is |
|---|---|
| `app/` | The game server, TV screen, phone buzzer and question bank |
| `app/questions/` | 225 built-in questions across 9 categories (editable JSON) |
| `docker-compose.yml` | Runs the game on your QNAP |
| `shield-app/` | Source for the Shield TV launcher app (GitHub Actions builds the APK) |

## 1. Run it on the QNAP (about 5 minutes)

1. Copy this whole `quiz-showdown` folder to the NAS at `/share/Docker_Config/quiz-showdown` (File Station or `scp`).
2. Check `PUBLIC_URL` in `docker-compose.yml` matches your NAS's IP (set to `http://192.168.1.22:8899`).
3. Give the container (UID 1000 / group mediam) write access, so it can save your own questions:
   ```sh
   chgrp -R mediam /share/Docker_Config/quiz-showdown
   chmod -R 775 /share/Docker_Config/quiz-showdown
   ```
4. SSH into the NAS and run:
   ```sh
   cd /share/Docker_Config/quiz-showdown
   docker compose up -d
   docker logs quiz-showdown
   ```
   The log prints the join address. (Or in **Container Station → Applications → Create**, paste in the contents of `docker-compose.yml`.)
5. Test it on your laptop by opening `http://<NAS-IP>:8899/tv`.

> Port **8899** is used because QNAP's own admin page sits on 8080. To change it, edit `PORT` and `PUBLIC_URL` together.

## 2. Put it on the Shield

`shield-app/` is a tiny Android TV app that opens the game full screen with its own icon on the home screen. It isn't a browser. It goes straight to the game at `192.168.1.22:8899`. If it can't connect, it shows a retry screen and opens the game by itself once the container is back. To point it somewhere else, press **Back** on the remote and choose **Change server address**.

**Build the APK for free with GitHub (no Android Studio needed):**
1. Open this repo's **Actions** tab. The "Build Shield APK" job runs by itself whenever `shield-app/` changes (or press **Run workflow**) and takes about 3 minutes.
2. Open the finished run and download the **QuizShowdownTV** artifact. It's a zip containing `QuizShowdownTV.apk`.

**Install it on the Shield:**
- Easiest: install **Send Files to TV** on the Shield and your phone (or use **Downloader**), send the APK across and open it. Allow "install unknown apps" when asked.
- Or with ADB: `adb connect <shield-ip>` then `adb install QuizShowdownTV.apk`.

**On the remote:** **OK** starts the game (or "Play again"), and **Back** opens a menu with Reload, Change server and Exit.

## 3. Playing

- Everyone scans the QR code on the TV, picks a name and a colour, and joins.
- The **first person to join is the host**. Their phone can choose the questions per round (3/5/8/10) and the categories, then press **Start the show!**
- If a phone goes to sleep, just reopen the page and it rejoins automatically with your score kept.

### The rounds
1. **Point Builder**: everyone answers, and a right answer scores 500.
2. **Fastest Finger**: the faster you answer correctly, the more you score (up to 1,000).
3. **Buzz In**: hit the big red buzzer first. Right is +750; wrong is −250 and you're locked out.
4. **Pass the Bomb**: answer right to pass the bomb on. Holding it when it explodes costs 500.
5. **The Final Countdown**: right is +1,000; wrong or no answer is −500.

## Updating to a new version

On the NAS, run:
```sh
sh /share/Docker_Config/quiz-showdown/update.sh
```
This downloads the latest version from this repo, keeps your own questions and your compose file, and restarts the container. (The first time, copy `update.sh` into the folder yourself.) A new Shield app is only needed when `shield-app/` changes. GitHub builds it in the **Actions** tab.

## Buzzer sounds 🔔

When joining, each player picks a face, a colour and a wacky buzzer sound (clown honk, duck, boing, air horn, slide whistle, bike bell, laser, cow, sleigh bells, raspberry, cuckoo or doot doot). The TV plays your sound when you buzz in or lock in an answer, and you can change it from the lobby.

## Question banks 🎄

Manage questions at **`http://192.168.1.22:8899/admin`**, where you can:
- **Upload a file** (CSV or JSON) with a preview before anything is saved. Choose whether to add to or replace a category.
- **Make questions with AI:** type a subject, copy the ready-made prompt into ChatGPT, Claude or Gemini, and paste the answer back in.
- **Add one question** by hand, delete single questions or whole categories, and **export** everything as CSV.

Uploaded questions are saved on the NAS in `app/data/custom-questions.json` and appear as categories the host can pick.

### The standard format: CSV (recommended)

Works with Excel, Google Sheets, Numbers or any AI chatbot. [Template](app/public/question-template.csv)

```csv
question,correct,wrong1,wrong2,wrong3,category
Who always falls asleep after dinner?,Grandad,Dad,The dog,Aunty Sue,Family
"In 'Home Alone', where are the family flying to?",Paris,London,Rome,New York,Christmas Films
```
- The first row must be the headings. Column order doesn't matter.
- `category` is optional. Rows without one use the category you choose on upload, or the file name.
- Put text containing commas in "double quotes". Semicolon- and tab-separated files work too.

### JSON alternative

```json
{ "category": "Family",
  "questions": [
    { "question": "Who burnt the turkey?", "correct": "Dad", "wrong": ["Mum", "Nan", "The dog"] }
  ] }
```

**Rules:** exactly 3 wrong answers per question, all 4 answers different, questions up to 220 characters and answers up to 80. The game shuffles the answer order each time, and duplicate questions are skipped.

**Permanent built-in banks:** `.csv` or `.json` files dropped in `app/questions/` load when the container starts.

## Troubleshooting
- **Phones can't connect:** check `PUBLIC_URL` has the NAS's real IP and the phones are on the home Wi-Fi rather than mobile data or a guest network.
- **No sound on the TV:** press OK once on the lobby screen.
- **Start a fresh game mid-way:** the host's phone has "Host: end game" at the bottom.
