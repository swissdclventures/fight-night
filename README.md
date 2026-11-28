# Fight Night

A three-minute boss fight for Decentraland. Ride to a firelit lot after dark, step into the circle and knock out **THE LANDLORD** while the crowd watches.

Made for **Game Over 2026: The Final Boss Fight**.

Play it in Decentraland at `fightnight.dcl.eth`: <https://decentraland.org/jump/?realm=fightnight.dcl.eth>. Desktop and mobile.

## How to play

1. A short night drive plays when you arrive. **SKIP** (`E` on desktop) ends it.
2. Press **FIGHT** (click or `E`). If someone is already fighting, you join the queue and watch.
3. **Block** his punches. Every block opens a short counter window: hit him then, or when he drops his hands.
4. **Knock him down twice, then finish him** before the three-minute clock runs out.

Punching at the wrong time gets you hit back and drains your stamina, so mashing loses. Watch him, wait for the opening, strike.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | `W` `A` `S` `D` | Joystick |
| Punch (jab and cross in turn) | `F` or left click | **PUNCH** |
| Left / right hook | `1` for left, `2` for right | **L HOOK** / **R HOOK** |
| Block (any attack drops it for the strike) | hold `Shift` | hold **BLOCK** |
| Dodge (works while blocking) | tap `A` or `D` | **DODGE** |
| Uppercut | `Space` | **HEAVY** |
| Kick | `E` | **KICK** |
| On a downed Landlord: ground kicks after the first knockdown, the finisher after the second | `E` | **KICK** / **FINISH** |
| Break away and look around | hold `S` briefly | pull the joystick back or tap **BREAK AWAY** |
| Drink a beer or an energy drink in reach | tap `Ctrl` | **DRINK BEER** / **DRINK ENERGY** |
| Leave the fight | `4` | **LEAVE FIGHT** |

**Combos.** Alternate punches and hooks (punch, hook, punch or hook, punch, hook) for COMBO ×2 and ×3. Each follow-up must land quickly.

**Hits.** Every hit reads **GLANCING**, **CLEAN HIT** or **COUNTER HIT**. A counter always lands clean.

## The Landlord

He has a health bar per round, and it never refills.

- **Round one.** Jab, cross, guard, a taunt, a jab, and then his hands drop. That is your opening. The pattern is shown as a hint at the start of each round.
- **Angry.** After the first knockdown he hits harder and adds a big swing that cannot be blocked. Dodge it or step back and he is wide open.
- **Last stand.** If you miss the finisher after the second knockdown he swings wild until one of you is on the floor.
- Hold your guard too long and he uppercuts through it. Let go of block, dodge, or step back when you see it coming.

A loss ends with one tip, chosen from how you were beaten.

## Ringside

- A **beer** restores health and an **energy drink** refills stamina. They land on the floor when you are low, a few times per bout.
- One visitor fights at a time. The others wait in the queue and watch. If others are waiting, the fighter goes to the back of the line after the bout; if nobody is, they can fight again at once. When your turn comes, step into the circle within ten seconds.
- **Watching.** Spectators see the whole fight: every punch, block, dodge, hit and knockdown, with ringside calls under the scoreboard. Desktop watchers keep a free camera; touch watchers get a side view of the circle.
- **The crowd.** While you watch, cheer the fight on with **CHEER**, **BOO**, **APPLAUD** and **CELEBRATE** (keys `1` to `4`, or the on-screen buttons). When two visitors react together the whole crowd joins in.
- The sound menu turns the crowd and the music on or off and replays the intro.

## Leaderboard

Open **Leaderboard** in the lobby to see each wallet’s attempts through its first win. Every started bout counts, including walkaways. The board ranks fewest attempts first, with the earlier win breaking a tie. Signed-in wallets only; guests are not recorded.

## Run locally

```sh
npm ci
npm start
```

The scene runs in Decentraland Explorer. `npm run check` runs the input guards, the type check and the rule tests. `npm run build` produces the production bundle. Deploy it to a Decentraland World you own with the Creator Hub.

## Credits

- Design, code, models and animation: SWISSVERSE.
- The Landlord, the crowd and the bare fists and feet derive from the Decentraland [avatar-assets](https://github.com/decentraland/avatar-assets) (Apache 2.0). See `models/boss/ATTRIBUTION.txt` and `models/scrap/bare-foot/ATTRIBUTION.txt`. The intro driver wears Decentraland base-avatar wearables.
- Fight and fall animations: [Quaternius](https://quaternius.com) Universal Animation Library and Mesh2Motion contributors, CC0 1.0, retargeted to the Decentraland avatar.
- The Landlord's impact and effort vocals use edits of [Hurt Sound Effects](https://opengameart.org/content/hurt-sound-effects) by EZduzziteh (CC0).
- The driver's dialogue, the music, the crowd and most sound effects were generated with ElevenLabs.
- The intro truck and its motor sound come from SWISSVERSE's WorldTrack, restyled.
- Typeface: Alegreya Italic by The Alegreya Project Authors, SIL Open Font License. See `fonts/OFL.txt`.

## License

MIT. See `LICENSE`. Third-party assets keep their own licences, listed above.
