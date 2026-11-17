// Chapter 1 game lines v2, easier modern Korean (Argon, 01_시나리오/게임대사/1장_게임대사_v2.md, 2026-11-17;
// G4 "제자 쪽" → "선생 쪽": the original says only that it came from 오경수's circle).
// No narration: the 3D view shows the scene, only spoken lines (and 윤서하's last thought, with no
// name plate) reach the dialogue box. The game starts this at s1_1 only after the player sits on
// the cushion (src/game/chapter/ch1.ts). `# act:...` tags drive the game (see that file); they
// never show as a line. A tag on a line of its own belongs to the next line of text. The game
// holds the story at inspect_letter (until the inspection is confirmed) and at enable_exit (until
// the gate is used), so the acts after those run only then.
VAR asked_why = false

=== s1_1 ===
식기 전에 마시게. 아침 일찍 관아에 가기 전에 먼 길 오게 해서 미안하네. # speaker:정언각 # act:pour
-> s1_2

=== s1_2 ===
지난봄에 옛 문서를 맞춰 볼 때 말이네. 날짜 지워진 진술서 세 장을 자네가 앞뒤 내용만으로 바로잡았지. # speaker:정언각 # act:look:jeong
두 진술서의 '어제'가 서로 다른 날이라는 걸 찾아냈지. 글자만 보지 않고 행간의 시간을 읽는 눈이었어. # speaker:정언각
-> s1_3

=== s1_3 ===
어제 홍문관의 젊은 관리가 친구를 걱정해서 위로 올린 종이네. # speaker:정언각 # act:look:letter
-> s1_4

=== s1_4 ===
과천의 오경수 선생 쪽에서 나온 글이라 하네. 이게 위로 올라가면, 쓴 사람도 말린 사람도 같이 끌려가네. # speaker:정언각
일이 커지기 전에 두 가지만 알아봐 주게. 이 글을 누가 지었는가. 그리고 지금까지 몇 사람이 보았는가. # speaker:정언각
-> s1_5

=== s1_5 ===
* [영감, 왜 정식으로 넘기지 않고 저를 따로 부르셨습니까?]
    ~ asked_why = true
    정식으로 넘기면 이 종이는 바로 역모 문서가 되네. 사실을 확인할 틈도 없이 모두 끌려가게 되지. # speaker:정언각
    내 사람을 보내면 내 뜻대로 처리했다 할 걸세. 어느 편에도 서지 않은 자네가 알아봐야 공정하네. # speaker:정언각
* [묻지 않는다]
    정식으로 넘기면 이 종이는 바로 역모 문서가 되네. 사실을 확인할 틈도 없이 모두 끌려가게 되지. # speaker:정언각
    내 사람을 보내면 내 뜻대로 처리했다 할 걸세. 어느 편에도 서지 않은 자네가 알아봐야 공정하네. # speaker:정언각
    자네는 묻지 않는군. 그래서 자네를 불렀네. # speaker:정언각
- -> s1_6

=== s1_6 ===
원본은 내가 맡아 두겠네. 당사자들이 보면 서로 말을 맞출 테니 여기서 보고 필요한 것만 적어 가게. # speaker:정언각
알겠습니다. 언제까지 말씀드리면 되겠습니까? # speaker:윤서하
모레 한강을 건널 집안일이 있네. 그 전에 알려 주게. # speaker:정언각
-> s1_7

=== s1_7 ===
관아에 갈 시간이 얼마 남지 않았네. 원본을 잘 살펴보고 필요한 내용을 적어 가게. # speaker:정언각
# act:inspect_letter
# act:return_letter
다 적었는가. 그럼 모레 보세. # speaker:정언각
-> s1_8

=== s1_8 ===
조정의 높은 분이 다른 누구도 아닌 내 눈을 믿고 맡겼다. 사실만 정확히 밝히면 된다.
# act:enable_exit
# act:chapter_end
-> END
