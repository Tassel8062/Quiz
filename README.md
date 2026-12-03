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

`shield-app/` is a tiny Android TV app that opens the game full screen with its own icon on the home screen. It isn't a browser. The first time it starts, it searches your network for the game, so you just press **Connect**.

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

## Add your own questions 🎄

Go to **`http://<NAS-IP>:8899/admin`** on any phone or laptop to add family in-jokes ("Who burnt the turkey in 2019?"). They're saved on the NAS in `app/data/custom-questions.json`, appear straight away as a **Family** category, and survive restarts.

To add lots at once, drop a JSON file into `app/questions/` in this format, then run `docker restart quiz-showdown`:
```json
{ "category": "Our Family", "questions": [
  { "q": "Who always falls asleep after dinner?", "options": ["Grandad", "Dad", "The dog", "Aunty Sue"], "answer": 0 }
]}
```
`answer` is the position of the right option, starting at 0. The game shuffles the order on screen anyway.

## Troubleshooting
- **Phones can't connect:** check `PUBLIC_URL` has the NAS's real IP and the phones are on the home Wi-Fi rather than mobile data or a guest network.
- **No sound on the TV:** press OK once on the lobby screen.
- **Start a fresh game mid-way:** the host's phone has "Host: end game" at the bottom.
