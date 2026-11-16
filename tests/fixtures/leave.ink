// Fixture: a hidden system line after enable_exit (tests/game/ch1flow.test.ts, the leave pass-through).
=== s1_1 ===
첫 줄.
# act:inspect_letter
# act:return_letter
둘째 줄.
셋째 줄.
# act:enable_exit
대문 밖. # system
# act:chapter_end
-> END
