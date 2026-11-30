# Document-analysis games and followable history: research report

I used published developer interviews, postmortems, reviews and Korean press and film-institute interviews. I did not play any of these games. Where I draw a conclusion beyond the sources, I mark it as my inference.

## 1. Document-as-puzzle mechanics

The games differ most in how they validate answers. That choice decides whether document analysis feels like reasoning or like guessing.

| Game | What the player compares | How answers are validated |
|---|---|---|
| Papers, Please | Documents against each other and against a growing rulebook | Immediate, rule-based, with penalties |
| Return of the Obra Dinn | Clues across scenes (see below) against a crew roster | Batched in sets of three |
| Her Story | Spoken words across clips | None; the player decides when they're satisfied |
| Heaven's Vault | Glyph parts, word forms and context | Never confirmed; the story reacts to your guess |
| Chants of Sennaar | Glyphs against illustrated notebook slots | Whole notebook page confirms at once |
| Hypnospace Outlaw | Pages against the current law list | Flagging a violation adds the target to a tracker |
| Type Help | Files and names, to guess unlisted filenames | Progress is a new file opening |
| Lorelei and the Laser Eyes | Notes, books and posters against locks and ciphers | The lock opens; puzzle values are scrambled per playthrough |
| Pentiment | Testimony, setting and typography | No right answer; consequences follow |

### Papers, Please: rules against documents
- **What you compare.** One review lists the checks: valid passport, picture matching face, correct issuing city, legitimate seal. "Clocking discrepancies is the game."
- **The rulebook grows.** Additional papers are added over time and must be cross-referenced for inconsistencies. Time pressure is what causes mistakes. Day 1's rulebook has one rule, citizens only. By day 3 foreigners need an entry ticket (https://gamingintraining.wordpress.com/2014/12/22/what-we-can-learn-from-papers-please). Daily bulletins update the rules, for example entry tickets on Day 3 and identity supplements on Day 13 (https://gamestudies.org/1701/articles/morrissette).
- **Validation.** The rule is stable and checkable, so the feedback is a citation. You get a few free citations before pay is docked. Inspection mode lets you pin down a mismatch, then interrogate before you escalate (https://allgameguides.com/games/papers-please/guides/tips).
- **Why it's reasoning.** The rule set is the hypothesis and each document is a test of it. The difficulty comes from rule volume and speed, not from hidden information.

### Return of the Obra Dinn: deduction without brute force
- **The design problem.** Lucas Pope wanted immediate feedback but worried it could be cheated. His devlog: "If I tell them their guess was correct right away, it's trivial for them to just try all the combinations... The game now tells you when any set of 3 fates are correct." He adds that cheating one fate is easy, but cheating three takes enough work that you'd be better off solving it properly. (https://dukope.com/devlogs/obra-dinn/tig-30)
- **Fates as sentences.** He standardised fates as subject-verb-object (SVO) sentences, which makes matching easier and helps localization (same devlog).
- **Known weakness.** An unverified fate you've entered is known to be wrong once a batch verifies, so players can cycle through alternatives.
- **Clue design.** Pope focused on specific fates and identities, with the larger mystery mostly irrelevant to the player's task.

### Her Story: search as inquiry
- **How it works.** The player has a police database of clips, searchable by transcript word. Only five clips return per query, and the game compares this to Battleship.
- **Chronological ordering.** Because results are shown in chronological order, the game can't hide a clip. You could find the deepest secret on your first search, but in practice the story paces itself like a thriller.
- **No validation.** Barlow says "It isn't about uncovering contradictions". Zarf's design essay calls the genre "a searching game" where "all the figuring-it-out happens in your head" (https://blog.zarfhome.com/2025/02/type-help).
- **Tuning.** Barlow ran statistics to find over-used or under-used words and clips that were too easy or hard to find.

### Heaven's Vault: translation by hypothesis
- **The mechanic.** The inscription is broken down by word, with several candidate English words offered for each. Once you lock in a meaning, it's substituted into other inscriptions. You can swap it later, and the game keeps a timeline.
- **Deliberately unconfirmed.** Ingold: "If we'd confirmed the player's translations, then players would have brute-forced them, and never looked at the construction of each word."
- **Compounding errors.** You can build assumptions on prior wrong assumptions, "ruining an entire branch" without knowing.
- **Rule-based language.** Ancient is "completely logical and built up from simple principles," with poetic details such as God as "Person of knowledge". Words are made of "atoms", and the dictionary is about 3,000 words.
- **Narrative feedback.** The story adapts to your choices, even wrong ones. (https://techraptor.net/gaming/interview/sam-speaks-to-inkle-about-heavens-vault-and-sorcery-that-went-into-it)

### Chants of Sennaar: confirm a whole page, not a word
- **Notebook validation.** If all glyphs on a double page are correct, all are validated. This validation was inspired by Obra Dinn.
- **Redundancy rule.** Every word must be seen at least twice in two different situations. Players are told to "jot down a few hypotheses and keep exploring."
- **Context traps.** "jar" vs "container", "follow" vs "catch". Bilingual signs let you compare word order, negation and plurals.

### Hypnospace Outlaw: laws against pages
- **Laws against pages.** Players start with three laws and scour citizen pages for violations. A magnifying glass flags a violation, and the violator is added to the Scumbag Tracker.
- **Deeper cases.** You read pages for an oblique reference, plug the lead into a tag search, and follow the rabbit hole. The email title is searched to find instances of the virus.
- **Weakness.** Open-ended browsing makes clues easy to misread, and the hint system is vague.

### Type Help: filenames as answers
- Zarf: most files are unlisted and you must figure out the filenames. "You're not typing answers into the box; you're typing filenames. Progress is a new file, not confirmation of your previous deduction." It chains "who, what, where" puzzles, so "Type Help is a puzzle game, centrally, whereas Her Story is a searching game."
- Reverse-engineering the file naming system is the first hurdle, and solving the puzzle in real life is the same as solving it in the game.

### Lorelei and the Laser Eyes: self-contained documents
- **Closed information.** Notes, books and posters are saved in memory and contain everything you need, including documents on Roman numerals, Greek letters and astrology. You never need to Google.
- **Clue placement.** Simon Flesser: bigger puzzles have their cipher distributed through the game, while the puzzles leading to that cipher keep their clues close.
- **Scrambled puzzles.** Simogo says puzzles have random elements, scrambled per playthrough, so even a player using a guide must understand the idea.
- **Categories.** Puzzles fall into categories (movie posters near locked doors, safes with nearby documents), which tells you where not to look.

### Pentiment: documents as characters
- **Typography carries information.** A scribe who makes many errors could be an impostor. A character's font changes as Andreas learns about them. Baron Lorenz shifts to Andreas's own script once Andreas realises he's well read. Sawyer says players picked it up without being told.
- **Investigation structure.** Time advances as you act, so there are more leads than time, and skills like Latin reveal some details. No right answer: the game moves forward whoever you convict.

### Takeaways (my synthesis)
1. **Make the unknown a pattern, not a fact.** Rules, grammar or filename conventions can be inferred from scattered evidence.
2. **Validate on a bundle.** Obra Dinn uses sets of three and Chants uses notebook pages. Heaven's Vault removes validation and Her Story never had it. This is the main lever against brute force.
3. **Keep the evidence in the world.** Lorelei and Chants guarantee every clue exists in-game. Chants adds redundancy, so a wrong first guess can be corrected later.
4. **Let wrong answers have consequences.** Heaven's Vault bends the story and Pentiment has no correct accusation, so the player treats the document as testimony rather than an answer key.

## 2. Making obscure history followable

### Pentiment
- **Learn through the protagonist.** Andreas is a "glamorous outsider".
- **Underlined glossary.** Terms like "Martin Luther" are highlighted so you can pause to learn more. The glossary works mid-dialogue and shows a character's face. The cost is that zooming out and back in repeatedly disrupts pacing.
- **Context through daily life.** Sawyer: "I didn't want to put a history lesson in front of you." Food and place settings show status. "You can actually know very little about Martin Luther or the Reformation."
- **Fiction inside real history.** He borrowed from Eco's fictional abbey so the history shapes the story without binding it. The abbey is "on life support" from the start, so the print-vs-manuscript tension is easy to grasp.
- **Education value.** The German bpb review notes that a quiet start, task list, map and glossaries help with the distant setting.

### The Face Reader (관상, 2013)
- **Documentary-style frame.** It opens with the old Han Myung-hoe recounting events, per a Korean History Research Society review. (http://www.koreanhistory.org/archive/view/3088)
- **A commoner as entry point.** The writers place the impetus in non-traditional characters. Director Han Jae-rim told Cine21 that he found the face reader's presence in the vortex of history created suspense and fun for a story whose outcome was already known (https://cine21.com/news/view?mag_id=72347).
- **Comic first half, then a sharp turn.** The film moves from broad comedy to serious melodrama. One reviewer notes that many individuals and political goals are introduced so you aren't overwhelmed by faces and names.
- **A single villain face.** A reviewer describes the tone shift: in the middle of what looked like a lavish historical reconstruction, Lee Jung-jae's entrance gives the film a dark, gothic direction. On the surface, "motives are clear" and no love-story subplot complicates the plot. Face-reading also makes the film's central device, reading a person from the face, a metaphor for reading clues.
- **Assumed knowledge, with a cost.** Critic Djuna notes that many viewers didn't know Suyang was Sejo, and the film assumes minimal knowledge the way Titanic assumes the ship will sink (https://www.entermedia.co.kr/news/articleView.html?idxno=2802). Even so, it reached about 9.13 million admissions.

### Kingdom (킹덤)
- **Cold open on a rumour and a body.** Episode 1 begins with a servant attacked in the king's chamber, then notices announcing the king's death posted nationwide. The Haewon Cho clan arrests the scholars. Only afterwards does the succession problem become legible.
- **One-sentence politics.** The premise is a crisis of succession: a zombie king propped on the throne by Lord Cho Hak-ju until his daughter gives birth to a legitimate heir. The Korea.net primer lists the underlying forces as royal vs ministerial power, in-law families (oecheok) and factional strife (dangjaeng) (https://www.korea.net/K-InfoHub/SubMainDetail/view?articleId=4039&headwordCd=58&headwordGroupCd=24&pageIndex=1).
- **Fictional composite.** Writer Kim Eun-hee started from the Annals of King Sunjo and the great famines. She wrote on the whiteboard "What is called politics?", contrasting an irresponsible elite in Dongnae with a dutiful one in Sangju.
- **Visual glossary.** Hats signal class and role; the crown prince wears a gat even while fighting zombies. Social status is readable without exposition, and non-Korean fans noticed.

### The Fortress (남한산성, 2017)
- **Build around the debate.** Hwang Dong-hyuk found Kim Hoon's novel was out of chronological order against the Annals. He rebuilt the story around the Choi Myung-gil and Kim Sang-heon debates and slotted historical events between them (https://www.koreafilm.or.kr/museum/theater/module/TI_00000036).
- **Chapter titles for newcomers.** In the Cine21 interview he says test viewers said younger audiences might struggle with archaic, philosophical dialogue, so he added chapter titles in editing. The international version omits them to avoid complicated subtitles. (https://cine21.com/news/view?mag_id=88417)
- **Two sides, balanced.** He said he balanced the two so each could feel stronger, and he was "rationally on Choi Myung-gil's side, emotionally hoping Kim Sang-heon was right" (https://biz.heraldcorp.com/article/1475786).
- **Minimal prior knowledge assumed.** Before reading the novel he knew only the pro-peace and anti-Qing factions and the Samjeondo humiliation, so he wrote for a viewer at that level.
- **Strong cold open.** One review notes that Choi Myung-gil walks into Qing lines under arrows while Kim Sang-heon cuts down a boatman, and then the film proceeds in chapters (http://www.cultura.co.kr/news/articleView.html?idxno=2112).

### Techniques across the three works (my synthesis)
- **Open on a concrete event or face, not a dynasty chart.**
- **Compress the politics to a one-line conflict.** Examples are a child heir against an ambitious uncle, a regent clan against a prince, and two ministers arguing over bowing.
- **Give the audience an entry character.** Andreas, the face reader and the zombie-fleeing prince all start outside the power structure.
- **Use visual shorthand.** Hats, fonts and the villain's entrance carry meaning.
- **Fictionalise to free the story.** Pentiment uses a fictional abbey, Kingdom a composite king, and The Face Reader invented its protagonist inside a known coup.
- **Add optional layers.** Glossaries, chapter cards and annals-based extras stay out of the way unless wanted.

## 3. Period-dialogue modernization

### Korean sageuk
- **Speech is a convention, not a record.** Screenwriter Park Sang-yeon (Deep-Rooted Tree, Queen Seondeok): current sageuk Korean is, "in the extreme", a "fantasy" language invented by writers. He traces the standard hao-style speech to Shin Bong-seung's Joseon Wangjo 500 Nyeon series and notes that viewers have an agreement with the genre built over about 40 years. (https://www.gqkorea.co.kr/2014/10/02/)
- **Tricks he used.**
  - He kept the formal register but rebuilt the written style of Deep-Rooted Tree around conjunctions such as 하여, 다만, 또한.
  - For Queen Seondeok he drew on European chivalric records for the hwarang greeting.
  - He gave an outsider character (Bidam) everyday speech because he grew up outside the palace.
- **Banned words.** Anachronistic words are filtered: "양반" can't be used as a casual address, and "시간" is a later word.
- **Instantly legible formula.** Professor Han Seong-u observes that "통촉 - 성은 - 황공무지" is now unused and few know the meaning, but even children understand the scene (https://www.khan.co.kr/article/202405082121005).
- **Real court language did exist.** An SBS explainer says court language (궁중 언어) had an ultra-honorific hao-so-seo style, while ordinary speech was more relaxed (https://news.sbs.co.kr/news/endPage.do?news_id=N1003209603).
- **Fusion sageuk.** Modern speech is a hallmark of fusion sageuk. "Husband for 100 Days" used slang, abbreviations and catchphrases. The fusion style emerged in the 2000s and puts emotion and relationships at the centre.
- **Dialects as flavour.** The film Hwangsanbeol gave each of the three kingdoms a regional dialect.

### The Fortress: literary dialogue kept, hard words trimmed
- Hwang Dong-hyuk: "Even though it's literary language, I wanted to preserve the dialogue... I kept Kim Hoon's words as much as possible but revised overly academic words so the audience could follow."
- Lee Byung-hun (Choi Myung-gil): words that sound foreign on the page convey meaning surprisingly well when spoken (https://www.khan.co.kr/article/201710081343001). He also noted that Choi's lines are indirect, so "What is a king?" was the one line allowed to be blunt, and it took the director a month to approve (https://www.edaily.co.kr/news/read?mediaCodeNo=258&newsId=01249686616089312).
- My reading: archaic diction is anchored by clear rhetoric, with one plain line at the dramatic peak.

### Kingdom: translation as the modernizing layer
- Netflix says Kingdom's subtitles reflected the nuances of Joseon's hierarchical speech, and that dubbing used accents to signal each character's class and role. This is Netflix's account of its own work, and I did not verify it independently.

### Pentiment's typographic version
- Writing style stands in for speech register. "Individuals speak how they write": educated characters share Andreas's Gothic, the printmaker uses black blocks, and kids use chicken scratch. Obsidian made six fonts, aiming for authenticity, not total accuracy.
- **Accessibility.** The ornate fonts are optional: an Easy-read font option disables some fonts and effects. The fonts only offer redundant information. The font information is a bonus rather than a requirement.
- **Compromises.** Sawyer admits some choices are not strictly accurate: a German printer would more likely use Fraktur, but a more legible Jensen-style type was chosen.

### Techniques list
1. **Keep a recognisable formal register, then trim the hardest vocabulary.** Examples are the Fortress edits and hao-style speech with banned anachronisms.
2. **Use an outsider's plain speech as contrast.** Bidam is the example.
3. **Move period flavour into non-verbal channels.** Fonts, hats and subtitle class registers all do this.
4. **Reserve plain language for emotional peaks.** The Fortress "What is a king?" line is the example.
5. **Give viewers a short formulaic ritual they already understand.** The 통촉 - 성은 - 황공무지 exchange is the example.
6. **Make accuracy optional and layered.** Pentiment's easy-read fonts and glossary are the example.

## Sources
- Papers, Please: https://www.theregister.com/2019/09/27/lucas_pope_return_of_the_obra_dinn_papers_please, https://gamestudies.org/1701/articles/morrissette, https://gamingintraining.wordpress.com/2014/12/22/what-we-can-learn-from-papers-please, https://allgameguides.com/games/papers-please/guides/tips
- Obra Dinn: https://dukope.com/devlogs/obra-dinn/tig-30, https://filmstories.co.uk/features/exploring-return-of-the-obra-dinns-rule-of-three
- Her Story: https://www.rockpapershotgun.com/text-lies-and-videotape-her-story-interview, https://www.eurogamer.net/her-story-review, https://www.pentadact.com/2015-06-27-what-works-and-why-nonlinear-storytelling-in-her-story
- Heaven's Vault: https://www.gamedeveloper.com/business/road-to-the-igf-inkle-s-i-heaven-s-vault-i-, https://www.pcworld.com/article/406127/inkles-space-archaeologist-adventure-wont-tell-you-if-your-lost-language-translations-are-wrong.html
- Chants of Sennaar: https://www.gamedeveloper.com/design/immersing-players-in-the-culture-of-a-people-with-language-puzzler-chants-of-sennaar, https://www.lingoblog.dk/en/conlangs-computer-games-part-2-the-reconstruction-of-babel
- Hypnospace Outlaw: https://www.siliconera.com/hypnospace-outlaws-developer-talks-policing-internet-one-gif-time, https://www.theverge.com/2019/12/17/20993857/hypnospace-outlaw-game-tendershoot-alternate-reality-internet-simulator-y2k-90s-game-of-the-year
- Type Help: https://blog.zarfhome.com/2025/02/type-help, https://thinkygames.com/features/text-based-mansion-mystery-type-help-is-worth-playing-before-its-2026-roottree-remaster
- Lorelei: https://aftermath.site/lorelei-laser-eyes-puzzles-logic, https://simogo.com/work/loreleiandthelasereyes, https://screenrant.com/lorelei-laser-eyes-interview-challenge-puzzle-simon-flesser
- Pentiment: https://www.rockpapershotgun.com/how-obsidian-entertainment-resurrected-dead-fonts-for-pentiment, https://www.pcgamer.com/how-pentiments-hand-crafted-fonts-give-pen-and-ink-a-voice, https://techraptor.net/gaming/features/exploring-protestant-reformation-history-in-pentiment, https://www.theverge.com/23460260/pentiment-xbox-pc-obsidian-interview, https://sharpweb.org/sharpnews/2022/12/07/pentiment-an-interview-with-josh-sawyer/, https://www.slantmagazine.com/games/pentiment-review, https://pentiment.obsidian.net/
- The Face Reader: http://www.koreanhistory.org/archive/view/3088, https://www.entermedia.co.kr/news/articleView.html?idxno=2802, https://www.asianmovieweb.com/en/reviews/the_face_reader.htm, https://screenanarchy.com/2013/09/review-the-face-reader-is-a-terrific-period-yarn.html, https://cine21.com/news/view?mag_id=72347
- Kingdom: http://www.koreanfilm.or.kr/eng/news/interview.jsp?blbdComCd=601019&mode=INTERVIEW_VIEW&seq=368, https://ijoc.org/index.php/ijoc/article/download/20729/4401, https://www.comingsoon.net/tv/features/1031641-kingdom-season-1-episode-1-recap, https://www.koreaherald.com/article/1911205, https://www.koreajoongangdaily.com/korea/breaking-down-the-hats-and-hairstyles-of-kingdom-the-hit-netflix-series-has-viewers-curious-about-joseonera-accessories/11475945
- The Fortress: https://www.koreafilm.or.kr/museum/theater/module/TI_00000036, https://cine21.com/news/view?mag_id=88417, https://biz.heraldcorp.com/article/1475786, https://www.khan.co.kr/article/201710081343001
- Period dialogue: https://www.gqkorea.co.kr/2014/10/02/, https://www.khan.co.kr/article/202405082121005, https://news.sbs.co.kr/news/endPage.do?news_id=N1003209603, https://journal.kci.go.kr/djnar/archive/articlePdf?artiId=ART002441404, https://k-crush.com/sageuk-korean-historical-dramas-explained/

## Gaps
- I did not find an English-language primary source for The Fortress' opening beyond one Korean review.
- I did not find direct developer commentary on how Hypnospace Outlaw validates deductions beyond the flagging and tracker mechanics.
- Several claims, notably the Netflix subtitle and dubbing details, come from company statements reported by the press and not from independent checks.