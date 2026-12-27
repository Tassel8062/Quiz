# Quiz Showdown 🎤
A Buzz!-style quiz show for up to 8 players. The TV shows the game and everyone plays on their own phone. It all runs on your home network, so no internet or accounts are needed.

## What's in the box

| Folder / file | What it is |
|---|---|
| `app/` | The game server, TV screen, phone buzzer and question bank |
| `app/questions/` | Over 1,000 built-in questions across 11 categories (editable JSON) |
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

**Install or update it on the Shield (easiest):** open the **Downloader** app on the Shield and enter
`https://github.com/Tassel8062/Quiz/releases/latest/download/QuizShowdownTV.apk`.
That link always points to the newest build. GitHub rebuilds it automatically whenever `shield-app/` changes. Press **Back** in the app to see which version you have.

**On the remote:** **OK** starts the game (or "Play again"), and **Back** opens a menu with Reload, Change server and Exit.

## 3. Playing

- Everyone scans the QR code on the TV, picks a name and a colour, and joins.
- The **first person to join is the host**. Their phone can choose the questions per round (3/5/8/10) and the categories, then press **Start the show!**
- If a phone goes to sleep, just reopen the page and it rejoins automatically with your score kept.

### The rounds
The game has 6 rounds: Point Builder, Fastest Finger, Buzz In, two Pass the Bomb rounds back to back, then The Final Countdown.

- **Point Builder**: everyone answers, and a right answer scores 500.
- **Fastest Finger**: the faster you answer correctly, the more you score (up to 1,000).
- **Buzz In**: hit the big red buzzer first. Right is +750; wrong is −250 and you're locked out.
- **Pass the Bomb** (twice in a row): answer right, then pick who gets the bomb next. Holding it when it explodes costs 500. There are 2 bombs per round with 4 or more players, otherwise 1.
- **The Final Countdown**: like Buzz!, everyone's points become the height of their podium (the bottom players are lifted to at least 40% of the leader's height). During each question every podium sinks until you answer. The first right answer gets a boost, a wrong answer drops you further, and if your podium hits the floor you're out. Last one standing wins the game.

Every question has one comedy answer in place of a wrong one. Pick it and the TV will let everyone know.

## Derby Day 🏇 (horse racing)
A second game in the same app. In the lobby, the host picks **Derby Day** on their phone (or press ◀ ▶ on the remote).

- **Before you start:** the host chooses the buy-in (£5/£10/£20), the number of races and the stake everyone bets each race (50p/£1/£2), then collects the buy-in from everyone.
- **Each race:** six horses, rated 1–5 stars (more stars means more likely to win). Everyone picks a horse on their phone (same stake for all), or sits it out.
- **Pool betting (the Tote):** all the bets go into one pot, and the people who backed the winner share it in proportion to their stakes. The TV shows live odds as bets come in. If nobody backed the winner, **the pot rolls over** to the next race. On the last race a pot nobody won goes to the best-placed horse that had money on it, and any rollover left when a game ends early is shared out equally. In a dead heat, the pot is split between the two horses.
- **The host never wins or loses money:** what's paid in always equals what's paid out, to the penny.
- **Settle up:** at the end the TV and the host's phone show exactly how much to send each person. Late joiners are bought in from the next race.
- **Safety net:** the money is saved after every race in `data/racing-ledger.json`. If the NAS restarts mid-game, the lobby shows where the money stood.

**Back button:** on the Shield remote, Back during any game shows "End the game?", and on the final screen it offers "Back to the main menu" (◀ ▶ to choose, OK to confirm). In Derby Day it goes straight to the settle-up, and any bets on a race that's running are handed back.

Private betting like this at home among family and friends is fine under the Gambling Act, as long as nobody takes a cut.

## Eyes Down Bingo 🎱
The third game. Pick it in the lobby on the host's phone (or ◀ ▶ on the remote).

- **A bingo night** is as many games as you like. The host sets the card price (Free, 10p, 20p, 50p or £1) and the calling speed.
- **Before each game** everyone picks 1–3 cards on their phone and presses ready. The card money is the pot: **20% line, 30% two lines, 50% full house**.
- The TV draws the balls, **calls them out loud** (with the Shield app 1.6 or later), lights up the 1–90 board and shows who's close. Your phone shows the current number at the top and your cards below.
- **You tap off the numbers yourself.** Prizes: one line, two lines, full house. Claim wrongly and you're benched for 10 seconds; two people at once share the prize.
- **The tally** of cards, spent, won and prizes runs all night. **End the night** (host's phone, or Back on the remote) shows the settle-up: who pays and who gets paid. Every penny of the pot is paid out; a game ended early gives unwon prize money back to the card buyers.

## Chippy Link 🍟 (slots)

A group pull, played in turns. The reels are on the TV and each phone is the SPIN button.

- **Money:** everyone sends the host the buy-in (£5, £10 or £20), and it all goes into one pot. Each spin is worth 10p, 20p or 50p, so with £10 at 20p everyone gets 50 spins.
- **Turns:** you get 1, 3 or 5 spins, then it moves on to the next person. If you don't press SPIN within 15 seconds, it spins for you.
- **Wins:** paid out of the pot and kept by whoever won them. Nothing is shared except what's left at the end. Wins pay "all ways" left to right, and 🔥 is wild.
- **Hold & Spin:** each empty spot spins like its own little reel. Land 6 or more golden scallops 🥔 to trigger it. The scallops lock in place and you get 3 respins, which go back to 3 every time a new scallop lands. Fill all 15 spots for the GRAND. Scallops can carry cash or a MINI, MINOR or MAJOR jackpot.
- **Music:** easy-listening lounge music for normal spins, upbeat bonus music for Hold & Spin that builds as the board fills, and suspense music for the last respin, when you're close to the Grand, or when the last reel is teasing a trigger.
- **Jackpots grow with the pot:** Mini 4%, Minor 10%, Major 25% and Grand 50% of everyone's buy-ins (with a minimum so they're never tiny), capped at what's left. Someone can clean the chippy out in one go, and that's part of the game.
- **End:** the game ends when everyone's spins are used up or the pot runs dry ("the chippy's been cleaned out"). Anything left in the pot is shared equally, then the TV shows who to pay.

## Blackpool Blackjack 🃏

Casino-style blackjack against a computer dealer, with **the host as the bank**.

- **Money:** everyone buys chips from the host (£5, £10 or £20). At the end the host pays each player back **whatever chips they've got left**, so the bank keeps the difference (or covers it after a lucky night). The settle-up shows exactly who gets what and how the bank did.
- **Play:** bet with chips on your phone (or sit a hand out), then everyone plays their hand at the same time: **Hit, Stand, Double, Split**. The cards are dealt on the TV and the dealer talks you through it.
- **Rules:** 6-deck shoe, dealer stands on all 17s, blackjack pays 3 to 2, double on any two cards, one split (split aces get one card each), the dealer peeks for blackjack. 10, 15 or 25 hands; the game ends early if everyone's skint.
- It counts towards tonight's money, and the remote's Back button pauses it like every other game.

## Pausing, and tonight's money (the pit)

- **Pause:** press **Back** on the remote during any game and pick **Pause** (or the host taps *Pause* on their phone). Everything freezes: countdowns, the race, bingo calls, slot spins, blackjack and the sound. Press **OK** (or *Carry on* on the host's phone) to pick up exactly where you left off; **Back** while paused lets you end the game instead.
- **The pit (how a game night works):** at the start of the night everyone puts money in once, **£10, £15 or £20**, by tapping it on their phone on the main menu (and sending it to the host). Players can top up later; the host can correct anyone's amount with −£5/+£5.
  - Every money game (Derby Day, Bingo, Chippy Link, Blackjack) then plays **from each player's pit balance**: a game's buy-in is taken from your balance (or whatever you've got left, if less) and whatever you finish with goes straight back. Nobody pays anything between games.
  - The TV's main menu and everyone's phone show each balance all night.
  - **End of the night:** the host taps *End the night & pay out*. The TV shows the pay-out table (put in, gets, up/down, and the bank's blackjack result), and the host pays everyone their *Gets*. Then *Paid up: start a new night* clears it all.
  - Derby Day, Bingo and Chippy Link are player-to-player, so the pit always balances; the only difference is the bank's (the host's) blackjack result.
- **Without a pit**, the games work as before (each with its own buy-in) and the main menu just shows a running total of everyone's ups and downs.
- It's all saved on the NAS (`data/night-money.json`), so a restart doesn't lose the night.

## Sound on the TV
The TV plays the main sound; phones only play small effects for your own taps. If the TV is silent, press **OK** once on the remote (a yellow "Sound is off" sign shows until you do). To check what the TV's sound is doing, open `http://192.168.1.22:8899/api/diag` on your phone.

## Updating to a new version

**Private repo?** Create a GitHub *fine-grained* access token with read-only **Contents** access to just this repo. Save it on the NAS in `/share/Docker_Config/quiz-showdown/.github-token` and `update.sh` will use it. Each update also saves the latest Shield app to `http://192.168.1.22:8899/shield.apk`, so the Shield's Downloader app can install from your NAS instead of GitHub.

On the NAS, run:
```sh
sh /share/Docker_Config/quiz-showdown/update.sh
```
This downloads the latest version from this repo, keeps your own questions and your compose file, and restarts the container. (The first time, copy `update.sh` into the folder yourself.) A new Shield app is only needed when `shield-app/` changes. GitHub builds it in the **Actions** tab.

## Buzzer sounds 🔔

Sound effects are real CC0 recordings (credits in `app/public/sfx/CREDITS.txt`), plus a few synthesised wacky ones.

When joining, each player picks a face, a colour and a wacky buzzer sound (boing, shop bell, gong, ding dong, party popper, cannon, clown honk, air horn, duck, cow, slide whistle or raspberry). The TV plays your sound when you buzz in or lock in an answer, and you can change it from the lobby.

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
- `joke` is optional: a comedy wrong answer for that question (it replaces one of the wrong answers on screen). Without one, the game picks a general joke.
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
