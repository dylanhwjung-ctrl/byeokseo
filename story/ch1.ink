// Chapter 1 placeholder ([임시] lines). The game starts this at s1_1 only after the player sits
// on the cushion (src/game/chapter/ch1.ts). `# act:...` tags drive the game (see that file); they
// never show as a line. A tag on a line of its own belongs to the next line of text. The game
// holds the story at inspect_letter (until the inspection is confirmed) and at enable_exit (until
// the gate is used), so the acts after those run only then.
VAR asked_why = false

=== s1_1 ===
[임시] 양재역 앞. 새벽안개가 낀다. # system
[임시] 자리에 앉자 다탁 너머에서 정언각이 고개를 든다.
[임시] 정언각이 차를 따른다. # speaker:정언각 # act:pour
[임시] 정언각이 잔을 내밀며 이쪽을 본다. # act:look:jeong
-> s1_2

=== s1_2 ===
[임시] 방 안에 들어선다.
-> s1_3

=== s1_3 ===
[임시] 서안 위에 문서가 놓여 있다. # act:look:letter
[임시] 정언각이 문서를 가리킨다. # speaker:정언각
-> s1_4

=== s1_4 ===
[임시] 질문과 기한이 전해진다. # speaker:정언각
-> s1_5

=== s1_5 ===
[임시] 묻고 싶은 것이 있다. # system
* [어찌 저를 부르셨습니까?]
    ~ asked_why = true
    [임시] 정언각이 답한다. # speaker:정언각
* [묻지 않는다]
    [임시] 말없이 고개를 숙인다.
- -> s1_6

=== s1_6 ===
[임시] 방을 나선다.
-> s1_7

=== s1_7 ===
[임시] 안개 낀 마당에 선다.
[임시] 원본을 살펴보시게. # speaker:정언각
# act:inspect_letter
# act:return_letter
[임시] 정언각이 원본을 접어 문갑에 넣는다.
-> s1_8

=== s1_8 ===
[임시] 하루가 저문다. # system
[임시] 가 보시게. # speaker:정언각
# act:enable_exit
# act:chapter_end
-> END
