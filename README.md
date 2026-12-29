# Quiz Showdown 🎤
A family game night for up to 8 players: Quiz Showdown (Buzz!-style), Derby Day, Eyes Down Bingo, Blackpool Blackjack and Higher or Lower, with night points across them all. The TV shows the game and everyone plays on their own phone. It all runs on your home network, so no internet or accounts are needed.

## What's in the box

| Folder / file | What it is |
|---|---|
| `app/` | The game server, TV screen, phone buzzer and question bank |
| `app/questions/` | Over 1,400 built-in questions across 12 categories, all checked for correct answers (editable JSON) |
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

- **Pretend money:** everyone gets £1 a race of pretend money (£6 for 6 races), so nobody's ever skint. The host picks the number of races.
- **Each race:** six horses, rated 1–5 stars (more stars means more likely to win). Everyone picks a horse on their phone, or sits it out.
- **Pool betting (the Tote):** all the bets go into one pot, and the people who backed the winner share it. The TV shows live odds as bets come in. If nobody backed the winner, **the pot rolls over** to the next race. On the last race a pot nobody won goes to the best-placed horse that had money on it, and any rollover left when a game ends early is shared out equally. In a dead heat, the pot is split between the two horses.
- **Night points** go by who finishes with the most pretend money.

**Back button:** on the Shield remote, Back during any game shows the pause/end menu, and on the final screen it offers "Back to the main menu" (◀ ▶ to choose, OK to confirm). Ending Derby Day early hands back any bets on a race that's running and goes to the final results.

## Eyes Down Bingo 🎱
The third game. Pick it in the lobby on the host's phone (or ◀ ▶ on the remote).

- **A bingo session** is as many games as you like. The cards are free and everyone gets the same number (the host picks 1, 2 or 3, default 2) and the calling speed.
- The TV draws the balls, **calls them out loud** (with the Shield app 1.6 or later) using the classic calls ("Two fat ladies, 88", "Gandhi's breakfast, 80"), with a cheeky grown-up call thrown in now and then for about two-thirds of the numbers, lights up the 1–90 board and shows who's close. Your phone shows the current number at the top and your cards below.
- **You tap off the numbers yourself.** Prizes: one line, two lines, full house. Claim wrongly and you're benched for 10 seconds; two people at once share the prize.
- **Finish bingo & score it** (host's phone, or Back on the remote) ends the session. The whole session counts as **one game** for night points, ranked by wins: a full house is worth 3, two lines 2, a line 1 (a shared prize is split). A session nobody won anything in gives no points.

## Blackpool Blackjack 🃏

Casino-style blackjack against a computer dealer.

- **Pretend chips:** everyone gets £10 of chips, bets from 50p. **Night points** go by who finishes with the most chips.
- **The rollover 🎰:** the dealer never keeps a penny. Whatever the dealer wins on a hand goes into the rollover, and the next player to win a hand scoops the lot (several winners on the same hand share it). It's shown on the TV table and the phones, the dealer announces it, and it carries over to the next game of blackjack that night.
- **Play:** bet with chips on your phone (or sit a hand out), then everyone plays their hand at the same time: **Hit, Stand, Double, Split**. The cards are dealt on the TV and the dealer talks you through it.
- **Rules:** 6-deck shoe, dealer stands on all 17s, blackjack pays 3 to 2, double on any two cards, one split (split aces get one card each), the dealer peeks for blackjack. 10, 12, 15 or 20 hands; the game ends early if everyone's skint.

## Higher or Lower 🔼

The card game from the telly. Pick it on the host's phone (or ◀ ▶ on the remote).

- **A row of six cards** goes across the TV; the first is face up. For each of the next five, everyone calls **Higher** or **Lower** on their phone (12 seconds), or **Sticks**.
- **Right:** your row points go up by 1, 2, 3, 4, then 5 as you go along the row. **Wrong:** you lose this row's points and you're out until the next row. **Stick** banks what you've got and takes you out of the row. **A pair is safe:** nobody gains, nobody loses. No call in time counts as sticking.
- **Clear the whole row** and you bank it all plus a **+5 bonus** (up to 20 a row).
- Aces are high, a fresh deck every row, and the host picks 3, 5 or 8 rows. The TV asks each card out loud and calls the turn. Most points at the end wins the night points.

## Game night points 🏆 (and the pot)

No game has stakes. Every game you play to the end gives **night points for where you finish**:

| Place | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
|---|---|---|---|---|---|---|---|---|
| Points | 10 | 7 | 5 | 4 | 3 | 2 | 1 | 1 |

- **Who finishes where:** the quiz by its final ranking (the final countdown decides the top), Derby Day by pretend winnings, Blackjack by chips, a bingo session by wins, Higher or Lower by score. Players level share the points of the places they cover (two people level for 2nd get 6 each).
- **Everyone scores every game,** so nobody's out of it. A quiz ended early gives no points; Derby Day, Blackjack and Higher or Lower ended early score what was played.
- **Why these numbers:** picked by simulating thousands of 2 to 3 hour nights of 4 and 6 players. Every game counts the same. With 4 players over 8 games, the best quizzer wins the night about 46% of the time but the weakest still wins about 1 in 9; the leader with a quarter of the night to go gets caught about 27% of the time; a tie for first is rare (about 3%). Giving each bingo game its own points made bingo a third of the night, so a bingo session counts as one game. Counting the quiz as 1½ games pushed the weakest player's chances down to 1 in 20, so it counts once.
- **How are we playing tonight?** The first thing the host's phone asks on the main menu (nothing can start until it's answered). All three keep tonight's points table.
  - **🏆 Game night with a pot:** a set programme of nine games with their settings fixed: Quiz, Bingo, Higher or Lower, Quiz, Bingo, Blackjack, Quiz, Bingo, then **Derby Day as the Grand Finale, worth double points**. The programme picks each game in turn (shown along the top of the TV and on the phones); the host just presses Start, and after each game OK moves on to the next one. Each bingo step is one game of bingo (2 free cards each). Blackjack is 10 hands, Higher or Lower 5 rows, Derby Day 6 races; the quiz uses the host's quiz settings (questions per round, categories). A quiz ended early gives no points and stays as the current game; the host can **Skip this game** from their phone. After the finale the TV says it's the end of the game night and the host ends the night to pay out.
  - **Why a double-points finale, and why Derby Day:** simulating thousands of these nights for 7 players, without it the winner was already decided before the last game in about 1 night in 5; with any game doubled as the finale that drops to 3%, and it stays just as fair (everyone wins 12-17% of nights). Derby Day was picked because nobody's knocked out, everyone watches the same race card, it's mostly luck so the back of the table still has hope, and the leader going in still holds on just over half the time.
  - **💷 Free play with a pot:** pick any games, as many as you like; same pot and points.
  - **Money:** everyone gives the host their money at the start (**£10, £15 or £20**) and the **host enters it on their phone** on the main menu (each player has a row with £10/£15/£20 plus −£1/+£1 for top-ups and odd amounts). At the end of the night **the top three on points share the pot**: **50/30/20** (the default), **60/30/10**, **70/20/10** or **winner takes all**, picked on the host's phone. Level players share their places' cut. The pay-out always adds up to exactly what went in.
  - **Just for fun:** the same points table, no pot.
- **Seeing the table:** the main menu (TV and phones) shows everyone's points with 🥇🥈🥉, and on a money night the phones show *If we stopped now: …* with what the top three would get. At the end of every game, the TV shows the points each player just earned along the bottom, and each phone shows yours (*You came 2nd: +7 pts*). The **🏆 button** in the corner of every phone opens the full table at any time.
- **End of the night:** the host taps *End the night* on the main menu. The TV shows the final table (games, wins, points and, on a money night, what everyone gets). Then *start a new night* clears it all and asks money-or-fun again.
- **Duplicate players:** if someone rejoins with the same name as someone on tonight's table who isn't in the game (after an update restart, or a phone that lost its sign-in), they carry on as them. Any older leftover shows on the host's phone as *not here* with **Merge into…** or **Remove** (if it has no points).
- **Pause:** press **Back** on the remote during any game and pick **Pause** (or the host taps *Pause* on their phone). Everything freezes: countdowns, the race, bingo calls, blackjack and the sound. Press **OK** (or *Carry on* on the host's phone) to pick up where you left off; **Back** while paused lets you end the game instead.
- It's all saved on the NAS (`data/night-points.json`), straight away when the server stops, so an update mid-night loses nothing.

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

## New general knowledge 🧠

The General Knowledge category has a spread of old and new for all ages: from the Coronation, Blue Peter and pre-decimal money, through Fawlty Towers, Live Aid, Only Fools and the Spice Girls era, to Wordle, Squid Game, Euro 2024 and The Traitors. Every question has its own joke answer.

## Home turf 🏠

The banter all the way through (the TV host's lines, the bingo caller, the Derby Day race cards and horses, the blackjack dealer) has digs at **Preston, Blackpool, Leicester and Manchester**, shared out evenly. There's also a **Home Turf** quiz category with questions about all four places.

## Question banks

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
