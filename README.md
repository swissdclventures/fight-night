# Fight Night

A three-minute boss fight for Decentraland. Ride through the night to a pit on a floating island, step into the circle and knock out **THE LANDLORD** while the crowd watches.

Made for **Game Over 2026: The Final Boss Fight**.

Play it in Decentraland at `fightnight.dcl.eth`: <https://decentraland.org/jump/?realm=fightnight.dcl.eth>. Desktop and mobile.

## How to play

1. A short night drive plays when you arrive. **SKIP** (`E` on desktop) ends it.
2. Press **FIGHT** (click or `E`). If someone is already fighting, you join the queue and watch.
3. **Block** his punches, the big swing too. Every block opens a short counter window: hit him then, or when he drops his hands.
4. **Pick the strike for the distance**: heavy up close, punch in the middle, kick from further out.
5. **Knock him down twice, then finish him** before the three-minute clock runs out.
6. **Come back.** Every win raises him one level, up to level 10.
7. **Win and drive off.** The crowd celebrates, you and your friend run for the lift and the truck takes off into the night. **FIGHT LEVEL 2** (`E`) takes you straight back to the circle for the next level.

Punching at the wrong time gets you hit back and drains your stamina, so mashing loses. Watch him, wait for the opening, strike.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | `W` `A` `S` `D` | Joystick |
| Punch (jab and cross in turn) | `F` or left click | **PUNCH** |
| Block (any attack drops it for the strike) | hold `Shift` | hold **BLOCK** |
| Uppercut: half again as strong as a punch, shortest reach, so step in | `Space` | **HEAVY** |
| Kick: a third stronger than a punch, longest reach, needs a step of room | `E` | **KICK** |
| On a downed Landlord: ground kicks after the first knockdown, the finisher after the second | `E` | **KICK** / **FINISH** |
| Look around (block or punch to face him again) | `3`, or walk well away from him | tap **LOOK AROUND** |
| Eat a burger or drink an energy drink in reach | tap `Ctrl` | tap **EAT BURGER** / **DRINK ENERGY** |
| Leave the fight | `4` | **LEAVE FIGHT** |


**Hits.** Every hit reads **GLANCING**, **CLEAN HIT** or **COUNTER HIT**. A counter always lands clean. He takes a jab, a cross, a kick and a big counter in four different ways.

**Reach.** Three chips show which of punch, heavy and kick reach him, and tell you to step in or step back.

## The Landlord

He has a health bar per round, and it never refills.

He has ten levels. The first ones go easy while you learn. Each win moves you up one: he is faster, hits harder, has more health and gets up sooner. A loss keeps your level. At level 10 you stay there and chase a faster time.

- **Round one.** Jab, cross, guard, a taunt, a jab, and then his hands drop. That is your opening.
- **Angry.** After the first knockdown he hits harder and adds a big swing, called on screen. Hold block and it only grazes you, or step back out of reach; either way he is wide open after it.
- **Last stand.** If you miss the finisher after the second knockdown he swings wild until one of you is on the floor.
- Hold your guard too long and he uppercuts through it. Let go of block or step back when you see it coming.

A loss ends with one tip, chosen from how you were beaten. Walking off the island during a fight is a loss too. When the clock runs out the fight is lost.

## Ringside

- A **burger** restores health and an **energy drink** refills stamina. They land on the floor when you are low, a few times per bout.
- One visitor fights at a time. The others wait in the queue and watch, and the circle stays closed to them until the fight ends. If others are waiting, the fighter goes to the back of the line after the bout; if nobody is, they can fight again at once. When your turn comes, step into the circle within ten seconds.
- **Watching.** Spectators see the whole fight: every punch, block, hit and knockdown, with ringside calls under the scoreboard. Desktop watchers keep a free camera; touch watchers get a side view of the circle.
- **The crowd.** While you watch, cheer the fight on with **CHEER**, **BOO**, **APPLAUD** and **CELEBRATE** (keys `1` to `4`, or the on-screen buttons). Each reaction shows above the one who made it. When two visitors react together the whole crowd joins in.
- The sound menu turns the crowd, the music and the sound effects on or off and replays the intro.

## Leaderboard

Open **Leaderboard** in the lobby. It lists everyone who has beaten him, ranked by the highest level beaten, then by the fastest win at that level. Signed-in wallets keep their level between visits and go on the board; guests climb the levels for the visit but are not recorded.

## Run locally

```sh
npm ci
npm start
```

The scene runs in Decentraland Explorer. `npm run check` runs the input guards, the type check and the rule tests. `npm run build` produces the production bundle. Deploy it to a Decentraland World you own with the Creator Hub.

## Credits

- Design, code, models and animation: SWISSVERSE.
- The Landlord, the crowd and the bare fists and feet derive from the Decentraland [avatar-assets](https://github.com/decentraland/avatar-assets) (Apache 2.0). See `models/boss/ATTRIBUTION.txt` and `models/scrap/bare-foot/ATTRIBUTION.txt`. The intro driver wears Decentraland base-avatar wearables.
- Fight, fall and run animations: [Quaternius](https://quaternius.com) Universal Animation Library and Mesh2Motion contributors, CC0 1.0, retargeted to the Decentraland avatar.
- The Landlord's impact and effort vocals use edits of [Hurt Sound Effects](https://opengameart.org/content/hurt-sound-effects) by EZduzziteh (CC0).
- The driver's dialogue, the music, the crowd and most sound effects were generated with ElevenLabs. The night cricket, the island thud, the chest beats and the howls are synthesized.
- The drive-away song, *Locked In*, was made by SWISSVERSE with Suno.
- The intro truck and its motor sound come from SWISSVERSE's WorldTrack, restyled.
- Typeface: Anton by The Anton Project Authors, SIL Open Font License. See `fonts/OFL-anton.txt`.

## License

MIT. See `LICENSE`. Third-party assets keep their own licences, listed above.
