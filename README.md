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
- The TV draws the balls, **calls them out loud** (with the Shield app 1.6 or later) using the classic calls ("Two fat ladies, 88", "Gandhi's breakfast, 80"), with a cheeky grown-up call thrown in now and then for about two-thirds of the numbers, lights up the 1–90 board and shows who's close. Your phone shows the current number at the top and your cards below.
- **You tap off the numbers yourself.** Prizes: one line, two lines, full house. Claim wrongly and you're benched for 10 seconds; two people at once share the prize.
- **The tally** of cards, spent, won and prizes runs all night. **End the night** (host's phone, or Back on the remote) shows the settle-up: who pays and who gets paid. Every penny of the pot is paid out; a game ended early gives unwon prize money back to the card buyers.

## Blackpool Blackjack 🃏

Casino-style blackjack against a computer dealer, with **the host as the bank**.

- **Money:** everyone buys chips from the host (£5, £10 or £20). At the end the host pays each player back **whatever chips they've got left**, The settle-up shows exactly who gets what.
- **The rollover 🎰:** the dealer never keeps a penny. Whatever the dealer wins on a hand goes into the rollover, and the next player to win a hand scoops the lot (several winners on the same hand share it). It's shown on the TV table and the phones, the dealer announces it, and it carries over to the next game of blackjack that night.
- **Play:** bet with chips on your phone (or sit a hand out), then everyone plays their hand at the same time: **Hit, Stand, Double, Split**. The cards are dealt on the TV and the dealer talks you through it.
- **Rules:** 6-deck shoe, dealer stands on all 17s, blackjack pays 3 to 2, double on any two cards, one split (split aces get one card each), the dealer peeks for blackjack. 10, 15 or 25 hands; the game ends early if everyone's skint.
- It counts towards tonight's money, and the remote's Back button pauses it like every other game.

## Stakes: making the pot last the night

The defaults are set for a **2 to 3 hour game night with £10 each in the pot** (about three rounds of all four games), worked out by simulating thousands of nights:

| Game | Default stake | Most one game can take |
|---|---|---|
| Quiz Showdown | 50p each, top three share the pot 60/30/10 | 50p |
| Derby Day | 50p a race, 6 races | £2 (betting money each) |
| Eyes Down Bingo | 10p a card (1 to 3 cards) | about 30p a game |
| Blackpool Blackjack | 20p smallest bet, 10 hands | £2 (chips each) |

Over a 2 to 3 hour night that means only about 1 player in 20 runs out, most people finish between about −£7 and +£6, and the night's big winner is typically £6 or £7 up. Going up to £1 races and 50p blackjack bets with £10 each in the pot would leave nearly half the table skint by the end.

If everyone puts in £20, you can roughly double the stakes and caps. The "most anyone can lose" settings (Derby Day's betting money, Blackjack's chips) matter most: they stop one bad game from wiping out someone's night.

## Pausing, and tonight's money (the pot)

- **Pause:** press **Back** on the remote during any game and pick **Pause** (or the host taps *Pause* on their phone). Everything freezes: countdowns, the race, bingo calls, slot spins, blackjack and the sound. Press **OK** (or *Carry on* on the host's phone) to pick up exactly where you left off; **Back** while paused lets you end the game instead.
- **Money or just for fun?** The first thing the host's phone asks on the main menu. Nothing can start until it's answered.
  - **Just for fun:** every game uses pretend money (quiz stakes and bingo cards are free) and nothing is counted.
  - **Money:** the pot night below. The host can switch either way from the main menu between games.
- **The pot (how a money night works):** everyone gives the host their money at the start of the night (**£10, £15 or £20**) and the **host enters it on their phone** on the main menu. Each player has a row with £10/£15/£20 plus −£1/+£1 for top-ups and odd amounts. Players can be entered before they've joined.
  - Every money game (Quiz stakes, Derby Day, Bingo, Blackjack) then plays **from each player's balance in the pot**: a game's buy-in is taken from your balance (or whatever you've got left, if less) and whatever you finish with goes straight back. Nobody pays anything between games.
  - **Totals:** the main menu (TV and phones) shows everyone's balance. At the end of every game, a strip along the bottom of the TV shows tonight's totals and your phone shows your balance. The **💷 button** in the corner of every phone opens everyone's totals at any time, mid-game included, with what each game has won or lost them.
  - **The top three share the pot:** at the end of the night the whole pot is shared by who's furthest up on the night (up/down, so it's fair if people put in different amounts). The host picks the split on their phone: **50/30/20** (the default), **60/30/10** or **70/20/10**. Everyone else gets nothing; players level on up/down share their places' cut. With only two players the split is scaled to the top two. Or pick **Keep balances** to have everyone simply take home what they finished on.
  - **Derby Day on a pot night:** everyone gets enough of their pot money to bet on every race (races × stake, e.g. 6 × 50p = £3), so nobody's skint mid-game while they've still got money in the pot.
  - **Duplicate players:** if someone rejoins with the same name as an entry in tonight's pot that isn't in the game (after an update restart, or a phone that lost its sign-in), they carry on as that entry. Any older leftover shows on the host's phone as *not here* with **Merge into…** (combines its games' money with the player who's here) or **Remove** (if it never played a game). The pot is also saved the moment the server is stopped, so updating mid-night loses nothing.
  - All night, the main menu shows 🥇🥈🥉 next to the current top three, and the phones show *If we stopped now: …* with what each would get.
  - **End of the night:** the host taps *End the night & pay out*. The TV shows the pay-out table (place, put in, finished on, up/down, gets), and the host pays everyone their *Gets*. The *Gets* always add up to exactly what went in the pot, so the host is never out of pocket. Then *Paid up: start a new night* clears it all (rollover included) and asks money-or-fun again.
- **Money night with no pot entered:** the games work as before (each with its own buy-in) and the main menu shows a running total of everyone's ups and downs.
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
