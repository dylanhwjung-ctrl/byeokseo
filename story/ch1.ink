// Chapter 1 game lines (Argon, 01_시나리오/게임대사/1장_게임대사.md, user-approved 2026-11-17).
// No narration: the 3D view shows the scene, only spoken lines (and 윤서하's last thought, with no
// name plate) reach the dialogue box. The game starts this at s1_1 only after the player sits on
// the cushion (src/game/chapter/ch1.ts). `# act:...` tags drive the game (see that file); they
// never show as a line. A tag on a line of its own belongs to the next line of text. The game
// holds the story at inspect_letter (until the inspection is confirmed) and at enable_exit (until
// the gate is used), so the acts after those run only then.
VAR asked_why = false

=== s1_1 ===
식기 전에 들게. 아침 일찍 관아에 나가기 전에 먼 걸음을 하게 해서 미안하네. # speaker:정언각 # act:pour
-> s1_2

=== s1_2 ===
지난봄 묵은 문서를 대조할 때, 날짜가 지워진 진술서 세 장을 자네가 앞뒤 문맥만으로 바로잡았지. # speaker:정언각 # act:look:jeong
두 진술서의 '어제'가 다른 날임을 짚어내더군. 글자 모양만 쫓지 않고 행간의 시간을 읽는 눈이었어. # speaker:정언각
-> s1_3

=== s1_3 ===
어제 옥당의 젊은 관원이 벗을 걱정해 위로 올린 종이네. # speaker:정언각 # act:look:letter
-> s1_4

=== s1_4 ===
과천의 오경수 문하에서 나온 글이라 하네. 이대로 승정원에 들어가면 쓴 사람이든 말린 사람이든 다 엮이네. # speaker:정언각
일이 커지기 전에 두 가지만 가려 주게. 이 글을 누가 지었는가, 그리고 지금까지 몇 사람이 보았는가. # speaker:정언각
-> s1_5

=== s1_5 ===
* [영감, 의금부에 정식으로 넘기지 않으시고 어찌 저를 따로 부르셨습니까?]
    ~ asked_why = true
    정식으로 넘기는 순간 이 종이는 그 자리에서 역모 문서가 되어, 사실을 가릴 틈도 없이 옥사부터 열리네. # speaker:정언각
    내 사람을 보내면 내 뜻대로 가렸다 할 것이니, 어느 편에도 서지 않은 자네가 가려야 공정하네. # speaker:정언각
* [묻지 않는다]
    정식으로 넘기는 순간 이 종이는 그 자리에서 역모 문서가 되어, 사실을 가릴 틈도 없이 옥사부터 열리네. # speaker:정언각
    내 사람을 보내면 내 뜻대로 가렸다 할 것이니, 어느 편에도 서지 않은 자네가 가려야 공정하네. # speaker:정언각
    자네는 묻지 않는군. 그래서 자네를 불렀네. # speaker:정언각
- -> s1_6

=== s1_6 ===
원본은 내 문갑에 두겠네. 당사자들 앞에 내밀면 말을 맞출 테니, 여기서 보고 필요한 대목만 적어 가게. # speaker:정언각
알겠습니다. 언제까지 아뢰면 되겠습니까? # speaker:윤서하
모레 한강을 건널 집안일이 있으니, 그 전에 들려주게. # speaker:정언각
-> s1_7

=== s1_7 ===
관아에 나갈 시각이 머지않았으니, 원본을 살펴보고 필요한 대목만 골라 적게. # speaker:정언각
# act:inspect_letter
# act:return_letter
다 적었는가. 그럼 모레 보세. # speaker:정언각
-> s1_8

=== s1_8 ===
조정의 중신이 다른 누구도 아닌 내 눈을 믿고 찾았다. 사실만 정확히 가리면 된다.
# act:enable_exit
# act:chapter_end
-> END
