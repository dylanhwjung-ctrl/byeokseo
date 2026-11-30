# How deduction games make deducing an active verb

Almost every game here separates gathering information from testing a conclusion. Each one gives you a verb for the testing step, and each guards it against guessing. I haven't played these myself. Everything below comes from developer writing and reviews, and I mark where a source is a review or wiki rather than the developer.

## Per-game findings

### Return of the Obra Dinn
- **Verb:** You step into a frozen death scene and fill in a generic book entry for each of 60 people: who they are and how they died. You do this from your own notes. The game builds no clue-linking UI, and a leading question or a four-option list would give the answer away. ([GMTK](https://gmtk.substack.com/p/what-makes-a-great-detective-game))
- **Check:** The game confirms nothing until any 3 of the 60 fates are correct. Then a short fanfare plays and those pages lock. Pope originally wanted instant feedback, as in *Papers, Please*, but it was "too tempting to cheat, even for honest players." ([Pope devlog](https://dukope.com/devlogs/obra-dinn/tig-30), [EGM](https://egmnow.com/the-rise-of-the-information-game))
- **Anti-guessing:** You pick from all 60 crew, so there is no short menu to cycle through. Pope's own words: "Cheating one fate is easy but cheating three fates requires just enough work, intent, or both that you'd be better off solving it the right way." He also lets one death have several correct phrasings, so a sound deduction isn't rejected. A commenter on the devlog noted the trick still leaks, since a player sure of two fates can brute-force the third.
- **Progress signal:** Book pages fill in as you visit flashbacks, and the three-fate fanfare confirms you're on track. GMTK also says the book flags when you have enough information for a fate; I couldn't confirm that from a developer source. A Chinese analysis (gcores) argues the 3-fate chime exists because you can never be sure you've seen every detail in a scene.
- **Pixel-hunting fix:** In the alpha, the manifest was "the only collectable on the entire ship… easy to miss. Classic game design BS." Pope removed item pickups and the interactive lanterns. He also added a "corpse hunt" mode that outlines every corpse still to be found, so progress no longer depends on spotting something small.
- **Why it satisfies:** Every confirmed batch comes from your own reasoning, and there are usually several valid routes to an identity.

### The Case of the Golden Idol and Rise of the Golden Idol
- **Verb:** You click scenes to collect words (names, nouns, verbs), then drag them into the blanks of a fill-in-the-blank scroll. Each case adds side panels, such as naming the people in the scene and a custom puzzle. ([Game Developer interview](https://www.gamedeveloper.com/design/case-of-the-golden-idol))
- **Check:** Each panel confirms separately. An early build checked the whole scroll at once, and players got frustrated because they couldn't tell which deductions were right. The team added the side puzzles, which "greatly improved the satisfaction". They also added an indicator for "two or fewer slots are incorrect."
- **Anti-guessing:** The designers quote "players will optimize the fun out of a game" and describe the problem directly: "with a limited input system, an option to brute force solutions appears." They kept the word bank limited per scenario but the combinations large. They also gave up validating each slot, because that would let you solve slot by slot. The "two or fewer" hint softens the all-or-nothing check, though they admit it "reduced the difficulty and length."
- **Progress signal:** Panels tick off one at a time, and you get information from side puzzles that feeds the main one.
- **Design decisions worth noting:**
  - Early prototypes tried building full sentences, which was overwhelming. "Here are phrases, where do they fit?" worked better.
  - Their first instinct was Obra Dinn-style lived-in clutter. Testing showed it overloaded players, so they now include only content that is needed for the solution or that makes an interesting misdirection.
  - When testers bypassed several steps with one clue, they removed that clue.
  - *Rise* adds a word bank auto-sorted into names, nouns and verbs, and mysteries that span chapters. ([Thinky Games](https://thinkygames.com/features/how-the-case-of-the-golden-idol-developers-made-one-of-the-decades-best-detective-games-twice/))
- **Why it satisfies:** It feels like solving a puzzle, but the clues are real in-world facts. Panel-by-panel confirmation gives steady small wins.

### Her Story
- **Verb:** You type words into a police database that returns video clips.
- **Check:** There is no pass/fail check. The "answer" is whatever the search turns up.
- **Anti-guessing:** A search returns only the first five clips, in chronological order, so a generic word can't dredge up the revealing late clips. Tom Francis argues both restrictions are needed. Without the cap, a search becomes a playlist. Without the ordering, you could keep trying generic words until something good came up by luck. ([Francis](https://www.pentadact.com/2015-06-27-what-works-and-why-nonlinear-storytelling-in-her-story), [RPS interview](https://www.rockpapershotgun.com/text-lies-and-videotape-her-story-interview))
- **Progress signal:** The share of clips watched works as a rough progress bar. You can also tag clips. ([gcores](https://www.gcores.com/articles/108794), GMTK)
- **Design note:** Barlow ran a word-frequency analysis to find clips that were too easy or too hard to find, then rewrote the script to balance them. He also layered the story so that any discovery order works. ([Game Developer Q&A](https://www.gamedeveloper.com/audio/road-to-the-igf-sam-barlow-s-i-her-story-i-), [PocketGamer.biz](https://www.pocketgamer.biz/making-of-her-story/))
- **Why it satisfies:** Typing a word you thought of yourself and getting five new clips feels like a breakthrough.

### Ace Attorney (cross-examination and present evidence)
- **Verb:** You press a statement for more detail, or present a piece of evidence that contradicts it. Both are chosen from a limited evidence list.
- **Check:** The game accepts only the right evidence on the right statement.
- **Anti-guessing:** A wrong present costs a penalty, and five penalties end the trial. ([Script Routine](https://scriptroutine.com/2017/05/01/take-that-cross-phoenix-wrights-exciting-judicial-arts)) Critics note that the possibility space is small. Film Stories calls three strikes "a crutch used in games with very small possibility spaces." GMTK says you can often try every piece of evidence on every statement.
- **Progress signal:** Takumi's design cycle is "small mystery → solved → new development." He divided cross-examinations into themes so clearing a section moves you on. ([Gyakuten Saiban Library](https://gyakutensaibanlibrary.blogspot.com/2018/04/takumi-shu-explains-how-scenarios-and.html), [Iwata Asks](https://www.nintendo.com/en-gb/Iwata-Asks/Iwata-Asks-Professor-Layton-vs-Phoenix-Wright-Ace-Attorney/Professor-Layton-vs-Phoenix-Wright-Ace-Attorney/2-Ace-Attorney-Born-from-a-Backlash/2-Ace-Attorney-Born-from-a-Backlash-850346.html))
- **Prototype history:** The first prototype made you find one contradiction across a whole trial, which was "super difficult." The fixes were a set interrogation time with a prompt, evidence capped at five items, and on-screen commands. ([Nintendo Everything](http://nintendoeverything.com/ace-attorney-creator-on-initial-prototype-and-nearly-suspending-development-maya-and-mias-origins-more))
- **Why it satisfies:** Takumi wanted the player to say "Aha!" at the same moment as the hero.

### Danganronpa class trials
- **Verb:** In Nonstop Debate you aim a crosshair and fire a "Truth Bullet" (a piece of evidence) at a highlighted weak point. Other mini-games cover the remaining trial beats. ([wiki](https://danganronpa.fandom.com/wiki/Class_Trials))
- **Check:** The correct bullet must hit the correct weak point.
- **Anti-guessing:** Only orange statements are valid targets, and a given round offers a small subset of bullets (2-4 statements and 1-3 bullets, per one critic). Debates run in real time with a timer. Misusing the silencer (the shot that clears the white-noise text) costs time. Some bullets must first be absorbed from another character's statement, and a missed one must be re-scanned. ([wiki](https://danganronpa.fandom.com/wiki/Class_Trials))
- **Progress signal:** The debate ends when you land the right shot, then the next mini-game begins. I found no developer source on progress cues.
- **Critic's view:** The critique ([Game Developer](https://www.gamedeveloper.com/design/playing-detective-or-how-i-would-fix-danganronpa-trigger-happy-havoc)) says the narrowed options leave little real deduction. The more agentic moments are the direct-question multiple choices, which are infrequent.
- **Why it satisfies:** It's an action fantasy of destroying a lie, driven more by presentation than by deduction.

### Sherlock Holmes: Crimes and Punishments
- **Verb:** You link clues in a neuron-style "deduction space." Each link forms a conclusion node, and you choose between interpretations, usually two.
- **Check:** Pressing a key tells you if your final conclusion is correct. It is optional, and you can move on without knowing. ([Tech-Gaming](https://www.tech-gaming.com/sherlock-holmes-crimes-punishments-review))
- **Anti-guessing:** Weak by design. The reviewer notes the board allows multiple accepted-but-wrong conclusions, so you can reach a legitimate wrong answer. ([Gamecritics](https://gamecritics.com/jay-pullman/sherlock-holmes-crimes-punishments-review)) Binary nodes are easy to guess, which is my inference rather than something a source says.
- **Progress signal:** Linking clues makes the neuron network grow and reconfigure.
- **Pixel-hunting fix:** The reviewer says the game replaces pixel-hunting with a Batman-style "detective vision" that highlights clues in gold.
- **Why it satisfies:** The reviewer praises the fantasy of "navigating the deduction space of Sherlock's mind." I found no developer talk on the board.

### Lacuna
- **Verb:** You fill a cloze-style "Case Sheet" with answers, e.g. "The shot was fired from ____."
- **Check:** You get one submission, available any time. There is no immediate right/wrong notice and no game over. A wrong answer sends you down the right path anyway, with cascading consequences later, such as lost evidence and worse endings. ([Lacuna devlog](https://www.gamedeveloper.com/design/detective-game-design-puzzles-vs-story-lacuna-devlog-))
- **Anti-guessing:** The designers say the answer space must be large, with a cloze text of several plausible options per gap. Their later cases allow 256 or more combinations, and the sheet doesn't ask for your reasoning. The early cases accept 4 options (25% guess chance) because you only get one shot.
- **Progress signal:** An optional Highlight Mode outlines evidence and people holding new information. When nothing is highlighted, you know you can stop searching. Important information is also repeated in more than one place.
- **Pixel-hunting stance:** They say "we don't consider searching things a particularly interesting type of challenge," and use an auto-highlighting Investigation Mode.
- **Why it satisfies:** Mysteries come out of the story, and failing changes the story rather than blocking it.

### Shadows of Doubt
- **Verb:** You Inspect objects, pin them to a corkboard, and connect them with string. You scan fingerprints, check CCTV and break in to gather leads. You close a case by filling in a Case Resolution Form with answers such as who did it, where they live and what weapon was used. ([Eurogamer](https://www.eurogamer.net/shadows-of-doubt-review-an-unmatched-detective-similation-when-it-works))
- **Check:** You don't have to answer every question, but "the more you can answer, the richer the reward" (Eurogamer). I found no developer source on exactly how answers are scored.
- **Anti-guessing:** The city has hundreds of simulated citizens, so guessing is impractical. The developer built many routes to the answer, and the killer always leaves fingerprints. If you take too long, the killer strikes again and leaves fresh clues. A newspaper lists everything found at the scene, as a safety net against missed clues. ([GamesIndustry.biz](https://www.gamesindustry.biz/making-a-true-detective-game-in-shadows-of-doubt))
- **Progress signal:** The case board fills up. An early devlog describes "incrimination" flowing along the strings from key evidence. ([ColePowered DevBlog 4](https://colepowered.com/shadows-of-doubt-devblog-4-case-folders-cork-boards))
- **Why it satisfies:** The deduction is about how to search, not just what to conclude. GMTK calls this an "investigation-style" game.

### The Roottrees are Dead
- **Verb:** You research with a 1998-style search engine, library and archives, highlight text into a notebook, and then slot a name, photo and occupation into each family-tree entry.
- **Check:** Entries lock only when three are correct at once. Later, more correct guesses are needed to lock entries. ([Thinky Games](https://thinkygames.com/reviews/the-roottrees-are-dead-review), [Hard Drive](https://hard-drive.net/game-night-unravel-decades-of-family-drama-in-the-roottrees-are-dead))
- **Anti-guessing:** The batch-lock is explicitly the anti-brute-force device. One reviewer notes the second campaign changes the UI to restrict guessing by elimination. ([Laura Michet](https://blog.lauramichet.com/really-enjoyed-the-roottrees-are-dead/))
- **Progress signal:** The tree fills in. Locked entries drop out of the pool of names and photos, which shrinks it. Reviewers also mention starred easy entries to start with and a count of vital clues left in a piece of evidence.
- **Why it satisfies:** Game Informer says it "never feels like I'm blindly guessing" because you've gathered enough to back a leap.

### Duck Detective (Secret Salami and Ghost of Glamping)
- **Verb:** You inspect with a magnifying glass to collect keywords, then complete fill-in-the-blank "deducktions" from drop-downs. ([Thinky Games](https://thinkygames.com/features/duck-detective-the-secret-salami-is-a-short-fill-in-the-blank-mystery-that-combines-the-best-of-frog-detective-and-return-of-the-obra-dinn))
- **Check:** The game tells you if three or more slots are wrong, or two or fewer, without saying which. Easy mode highlights right and wrong words. One of the developers says this was done to make brute-forcing harder. ([Annika Maar podcast](https://zencastr.com/z/Ea3Set5foTddQwPeItj3g))
- **Anti-guessing:** It's a weak guard. Destructoid says "there's no penalty to start slotting in the wrong words." The designers acknowledge hint design is hard because some players refuse any labelled hint. They redesigned the hint system for the sequel. ([Febucci interview](https://blog.febucci.com/2026/11/behind-the-scenes-chat-happy-broccoli-games-about-duck-detective))
- **Progress signal:** A stamp on success, plus a count of clues gathered per subject.
- **Reviewer concern:** Some reviewers found collecting keywords mechanical, and some leaps unclear when the sentences didn't state the question well.

### Paradise Killer
- **Verb:** You collect evidence and testimony across an open island, then choose whom to accuse in a trial you can trigger at any time.
- **Check:** There is none. The game doesn't tell you if you were right. ([PC Gamer](https://www.pcgamer.com/how-a-new-indie-studio-created-one-of-the-best-detective-games-ever))
- **Anti-guessing:** There's no right-answer check to exploit. The designers ensure there are always multiple valid suspects for each crime, and everything is grounded in "consistency and truth." They say traditional detective games are "a series of narrative logic hoops," and that they "don't actually let you be a detective." ([Game Developer interview](https://www.gamedeveloper.com/design/inside-the-fantastic-murder-mystery-design-of-i-paradise-killer-i-))
- **Progress signal:** Evidence is organised in casefiles, and you choose which evidence to raise with each person.
- **Why it satisfies:** The ending is yours, and the creator says the truth only has to be "meaningful to them." Film Stories treats this as a deliberate exception to the validate-deductions rule.

### Heaven's Vault
- **Verb:** You pick a meaning for each glyph word in an inscription, from a few options. Meanings carry across inscriptions.
- **Check:** The game does not confirm translations. It reacts in the story and in Aliya's remarks. Ingold says "If we'd confirmed the player's translations, then players would have brute-forced them, and never looked at the construction of each word." A wrong meaning is removed later, after it has had a chance to cause a failed deduction. ([Road to the IGF](https://www.gamedeveloper.com/business/road-to-the-igf-inkle-s-i-heaven-s-vault-i-), [EGM](https://egmnow.com/the-rise-of-the-information-game))
- **Anti-guessing:** Because there is no confirmation, brute force gets you nothing to exploit. Ingold names the tradeoff: with no validation players feel swamped, and with too much they brute-force.
- **Progress signal:** Words you've learned are shown translated in new inscriptions, and the game offers contextual suggestions. Later inscriptions can contradict an early guess. ([Cambridge study](https://www.cambridge.org/core/journals/advances-in-archaeological-practice/article/readers-of-the-lost-artifacts/847BC3EFEF0C05C1E3D28A658D320B77))
- **Why it satisfies:** Inkle says players typically end with about a third of the language they're confident about, plus guesses.

### Chants of Sennaar
- **Verb:** You write guessed meanings onto glyphs in a journal, then slot glyphs next to drawings on notebook pages. ([Game Developer interview](https://www.gamedeveloper.com/design/immersing-players-in-the-culture-of-a-people-with-language-puzzler-chants-of-sennaar))
- **Check:** When every glyph on a double page is right, the game confirms them and shows the official translation. The developers describe this as an Obra Dinn-inspired validation system. Your own guesses are annotated in the world as you go, so you can test them against dialogue. ([Oulu thesis](https://oulurepo.oulu.fi/server/api/core/bitstreams/a0f5f8ea-88fa-452a-bf42-df56cd64d7e8/content), [Lingoblog](https://www.lingoblog.dk/en/conlangs-computer-games-part-2-the-reconstruction-of-babel))
- **Anti-guessing:** Page-level batch validation. Every word also appears at least twice in different situations, so guesses can be checked against more context.
- **Progress signal:** Glyphs in the Tome turn white as they're confirmed, and the translations appear in the game world.
- **Why it satisfies:** The developers say you should jot down hypotheses and return, rather than force a translation on first sight.

### Strange Horticulture
- **Verb:** You pick the plant from your shelf that matches a customer's request, using encyclopaedia entries, sketches, a closer-inspection tool for smell and feel, and clues.
- **Check:** The game says right or wrong immediately.
- **Anti-guessing:** A mistake raises a "Rising Dread" meter, and when it fills you must complete a jigsaw puzzle. ([RPS](https://www.rockpapershotgun.com/strange-horticulture-review)) The developers vary which feature identifies each plant (sketch, description, smell) so there's always some detail that separates it. Their method was trial and tweaking until it worked. ([Game Developer interview](https://www.gamedeveloper.com/design/finding-right-plant-job-strange-horticulture))
- **Progress signal:** A new encyclopedia entry unlocks and you label the plant.
- **Why it satisfies:** Reviewers say you "begin to feel like an expert."

## Design writing on pixel hunting and "clue luck"

I found no source that uses the exact phrase "clue luck." These sources cover the same idea:

- **Ron Gilbert, "Why Adventure Games Suck":** "If the solution can only be reached by trial and error or plain luck, it's a bad puzzle." ([Grumpy Gamer](https://grumpygamer.com/why_adventure_games_suck/))
- **Bill of Adventure Gamers' Rights:** The right to freedom from pixel hunting. Players resort to a walkthrough "or by sheer dumb luck," and the fix is to indicate hotspots. ([AGS wiki](https://www.adventuregamestudio.co.uk/wiki/Bill_of_Adventure_Gamers'_Rights))
- **Graphic adventure goofs:** Pixel hunts turned "point and click" into "hunt and peck." Fixes include bigger hit areas, and Telltale's multi-finger gesture that lights up all hotspots. ([Game Developer](https://www.gamedeveloper.com/design/5-graphic-adventure-game-goofs-and-how-to-fix-them-))
- **Inkblood developer:** "A single point of failure" turned a clever deduction into "desperate pixel hunting." They made several clues point to the same answer. ([80.lv](https://80.lv/articles/redefining-detective-games-inkblood-moody-deduction-led-occult-puzzle))
- **Tom Francis ("information games"):** You are not "making a guess about what the designer was thinking." ([EGM summary](https://egmnow.com/the-rise-of-the-information-game), [talk](https://www.youtube.com/watch?v=LFMEmS4PN00); I read only the summary, not the video.)

## General design principles

1. **Make the answer a specific input, not a list of plausible options.** Obra Dinn uses 60 names, and Lacuna uses combinatorial cloze text with a small number of channels back to the game. Mark Brown calls this the "tester." Sources: [GMTK](https://gmtk.substack.com/p/what-makes-a-great-detective-game), [Lacuna](https://www.gamedeveloper.com/design/detective-game-design-puzzles-vs-story-lacuna-devlog-).
2. **Delay and batch confirmation.** Obra Dinn and Roottrees require three correct, and Chants of Sennaar confirms a page. Pope's [devlog](https://dukope.com/devlogs/obra-dinn/tig-30) explains why. The residual risk is leakage, as the player who is sure of two fates shows.
3. **Give partial feedback, not per-slot feedback.** Golden Idol reports "two or fewer wrong," and Duck Detective reports a count of wrong slots. Both trade difficulty for avoiding frustration. Sources: [Game Developer](https://www.gamedeveloper.com/design/case-of-the-golden-idol), [podcast](https://zencastr.com/z/Ea3Set5foTddQwPeItj3g).
4. **Choose the validation level deliberately.** Ingold: no validation swamps players, and too much invites brute force. Heaven's Vault removes no-longer-supported guesses later. Paradise Killer and Lacuna give consequences instead of a pass/fail. Sources: [EGM](https://egmnow.com/the-rise-of-the-information-game), [Film Stories](https://filmstories.co.uk/features/the-three-pillars-of-investigative-gameplay).
5. **Keep the possibility space wide, and penalties mild.** Film Stories' pillars say validate deductions, make the player own them, and treat investigation as research. It says harsh penalties are "a crutch" for tiny answer spaces. Ace Attorney's strike system is the example.
6. **Use cheap consequences when guessing is possible.** Strange Horticulture's Dread meter and Duck Detective's lack of penalty show the two ends. Ace Attorney's game over is the harshest end. Lacuna's cascading effects are another option. These are my reading across sources.
7. **Remove clue luck at the gathering stage.** Several clues should point to one answer. Highlight or auto-detect what's interactive (Lacuna, Sherlock's detective vision), and provide a mode to find outstanding items (Pope's corpse hunt). Provide redundant context (Chants of Sennaar). Cut clues that make steps redundant, and include only content that serves the solution or misdirection (Golden Idol).
8. **Leave the question open or generic, but stated clearly.** Golden Idol's testers found that very direct questions felt like hints, while overwhelming sentence-building didn't work either. GMTK says questions should be "extremely straightforward and specific" but not leading.
9. **Signal progress without validating individual deductions.** Examples: locked pages and a fanfare (Obra Dinn), glyphs turning white (Chants), a filling tree (Roottrees), a "nothing highlighted" state (Lacuna), panel confirmations (Golden Idol).
10. **Give the player a place to think.** A notebook or case board is an aid that doesn't solve for you. Obra Dinn relies on your own notes. Shadows of Doubt's corkboard, Roottrees' highlight-to-note feature and Her Story's tagging are tools. Source: [GMTK](https://gmtk.substack.com/p/what-makes-a-great-detective-game).
11. **Offer several routes to the same conclusion.** This lets players solve it their own way and keeps one missed clue from blocking them. Sources: GMTK, [GamesIndustry.biz on Shadows of Doubt](https://www.gamesindustry.biz/making-a-true-detective-game-in-shadows-of-doubt).
12. **Don't pre-validate.** The game must not tell the player the answer before they enter it. Don't direct them from clue A and B to the answer C. Source: [Film Stories](https://filmstories.co.uk/features/the-three-pillars-of-investigative-gameplay).

## Gaps and caveats

- I found no developer talk or postmortem for Danganronpa trials, Sherlock's deduction board, or Shadows of Doubt's resolution scoring. Those entries rest on wikis and reviews.
- I couldn't retrieve a specific Obra Dinn GDC talk. The Pope devlog and the EGM interview quotes stood in.
- I read the GMTK 2023 piece as the Substack transcript, not the video.
- Two sources have dates beyond today's (the Duck Detective interview and the Inkblood article). I used them as published.