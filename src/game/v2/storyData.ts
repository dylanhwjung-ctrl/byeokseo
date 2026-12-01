/**
 * 제0장 · 제1장 대본 · 컷신 큐 · 표정 큐 · BGM 큐 · 용어 풀이 툴팁 데이터
 *
 * 출처:
 *  - 01_시나리오/본문/희곡본/00장_희곡.md
 *  - 01_시나리오/본문/희곡본/01장_희곡.md
 *  - 02_게임설계/1장_추리설계_v1.md
 *  - 02_게임설계/0장_1장_컷신연출_v1.md
 *
 * 원칙:
 *  - 플레이어 화면에는 내부 설계 번호(2층-A, C1, K01 등)를 절대 노출하지 않는다.
 *  - 한 화면 대사는 1~2짧은 호흡(줄당 16~26자)으로 나누고 의도된 줄바꿈(\n)으로 가독성을 확보한다.
 */
import type { AmbienceMode, MusicTrack, V2SfxId } from './audioEngine';

export type SceneKind = 'ch0' | 'ch1' | 'memory';

export type ExpressionId =
  | 'default'
  | 'kang_scoff'
  | 'kang_grim'
  | 'jeong_serious'
  | 'jeong_keen';

export type Ch0ShotId =
  | '0-S1'
  | '0-S2'
  | '0-S3'
  | '0-S3-man'
  | '0-S4'
  | '0-S5'
  | '0-S5-spill'
  | '0-S6'
  | '0-S7';

export type Ch1ShotId =
  | '1-S1-pour'
  | '1-S1-talk'
  | '1-S2'
  | '1-S2-cup'
  | '1-S3-cabinet'
  | '1-S3-paper'
  | '1-S4'
  | '1-S5-retreat'
  | '1-O1'
  | '1-O2'
  | '1-O3'
  | '1-O4'
  | '1-S6'
  | '1-S7';

export type Ch2ShotId = '2-S1-desk' | '2-S1-close' | '2-S2-eaves';

export interface GlossaryEntry {
  readonly term: string;
  readonly aliases: readonly string[];
  readonly reading: string;
  readonly summary: string;
}

export const GLOSSARY: readonly GlossaryEntry[] = [
  {
    term: '을사년',
    aliases: ['을사년'],
    reading: '을사년(1545년)',
    summary: '명종이 즉위하고 문정왕후의 수렴청정이 시작된 해. 큰 옥사(을사사화)로 많은 관원이 쫓겨나거나 목숨을 잃었다.',
  },
  {
    term: '적소',
    aliases: ['적소'],
    reading: '적소(謫所)',
    summary: '죄를 받아 유배된 사람이 머무는 곳.',
  },
  {
    term: '금부 도사',
    aliases: ['금부 도사'],
    reading: '금부 도사(禁府 都事)',
    summary: '나라의 큰 죄인을 조사·압송·집행하는 의금부의 실무 관원.',
  },
  {
    term: '나장',
    aliases: ['나장'],
    reading: '나장(羅將)',
    summary: '의금부에서 죄인을 잡아들이고 형을 집행하는 하급 군졸.',
  },
  {
    term: '홍문관',
    aliases: ['홍문관', '옥당'],
    reading: '홍문관(弘文館) / 옥당(玉堂)',
    summary: '임금의 자문과 경연·문서를 맡아 보던 관청. 옥당은 홍문관의 별칭이다.',
  },
  {
    term: '부제학',
    aliases: ['부제학'],
    reading: '부제학(副提學)',
    summary: '홍문관의 실질적 수석 관원(정3품 당상관).',
  },
  {
    term: '승정원',
    aliases: ['승정원'],
    reading: '승정원(承政院)',
    summary: '임금의 명령을 출납하던 왕명 비서 기관.',
  },
  {
    term: '빈청',
    aliases: ['빈청'],
    reading: '빈청(賓廳)',
    summary: '삼정승과 고위 대신들이 모여 나라의 중대사를 의논하던 회의 자리.',
  },
  {
    term: '수렴청정',
    aliases: ['수렴청정'],
    reading: '수렴청정(垂簾聽政)',
    summary: '어린 임금을 대신해 대비가 발 뒤에서 정사를 돌보던 제도.',
  },
  {
    term: '문하',
    aliases: ['문하'],
    reading: '문하(門下)',
    summary: '스승의 가르침을 받는 제자들.',
  },
  {
    term: '초시',
    aliases: ['초시'],
    reading: '초시(初試)',
    summary: '과거 시험의 첫 관문.',
  },
];

export type StoryBeat =
  | {
      readonly id: string;
      readonly kind: 'title';
      readonly scene: 'ch0' | 'ch1';
      readonly shot: Ch0ShotId | Ch1ShotId | Ch2ShotId;
      readonly expression?: ExpressionId;
      readonly lines: readonly string[];
      readonly ambience?: AmbienceMode;
      readonly music?: MusicTrack;
      readonly tension?: number;
      readonly sfx?: V2SfxId;
      readonly next: string;
    }
  | {
      readonly id: string;
      readonly kind: 'line';
      readonly scene: 'ch0' | 'ch1';
      readonly shot: Ch0ShotId | Ch1ShotId | Ch2ShotId;
      readonly expression?: ExpressionId;
      readonly speaker?: string;
      readonly isThought?: boolean;
      readonly text: string;
      readonly ambience?: AmbienceMode;
      readonly music?: MusicTrack;
      readonly tension?: number;
      readonly sfx?: V2SfxId;
      readonly flashWhite?: boolean;
      /** Player-facing clue title quietly toasted when auto-recorded (NO internal IDs) */
      readonly recordClue?: string;
      readonly next: string;
    }
  | {
      readonly id: string;
      readonly kind: 'choice';
      readonly scene: 'ch0' | 'ch1';
      readonly shot: Ch0ShotId | Ch1ShotId | Ch2ShotId;
      readonly expression?: ExpressionId;
      readonly prompt: string;
      readonly options: readonly {
        readonly label: string;
        readonly next: string;
        readonly flag?: { readonly key: 'ch0Spilled' | 'askedWhy'; readonly value: boolean };
      }[];
    }
  | {
      readonly id: string;
      readonly kind: 'enterMemory';
      readonly nextAfterMemory: string;
    }
  | {
      readonly id: string;
      readonly kind: 'enterStealth';
      readonly nextAfterStealth: string;
    }
  | {
      readonly id: string;
      readonly kind: 'chapterEnd';
      readonly heading: string;
      readonly subtitle: string;
    };

export const STORY_BEATS: readonly StoryBeat[] = [
  // ================= 제0장. 식기 전에 마시게 =================
  {
    id: '0_title',
    kind: 'title',
    scene: 'ch0',
    shot: '0-S1',
    lines: ['1545년, 을사년 가을.'],
    ambience: 'ch0Night',
    music: 'ch0Night',
    tension: 0.1,
    sfx: 'dogBark',
    next: '0_pour',
  },
  {
    id: '0_pour',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S2',
    speaker: '강석원',
    text: '…금부 도사가 들이닥칠 시각에,\n손수 차를 따르러 여기까지 내려왔는가.',
    sfx: 'teaPour',
    tension: 0.15,
    next: '0_no_blood',
  },
  {
    id: '0_no_blood',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S3',
    expression: 'kang_scoff',
    speaker: '강석원',
    text: '하긴, 자네 손에 피 묻힐 일은 없지.\n늘 그랬으니까.',
    tension: 0.28,
    next: '0_ask_treason',
  },
  {
    id: '0_ask_treason',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S3',
    expression: 'default',
    speaker: '강석원',
    text: '묻고 싶은 게 하나 있소.\n내가 그날 사랑방에서 내뱉은 말이, 정말로 역모였소?',
    next: '0_man_reply1',
  },
  {
    id: '0_man_reply1',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S3-man',
    speaker: '사내',
    text: '자네가 입에 올린 말은\n조정에 올린 그대로일세.',
    next: '0_kang_rage',
  },
  {
    id: '0_kang_rage',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S3',
    expression: 'kang_scoff',
    speaker: '강석원',
    text: '한 글자도 보태지 않았다, 그 말인가!\n술자리 한탄 한마디를 받아 적어 올려놓고?',
    tension: 0.48,
    sfx: 'hooves',
    next: '0_guards_outside',
  },
  {
    id: '0_guards_outside',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S4',
    speaker: '강석원',
    text: '자네도, 문밖의 금부 나장들도 다 알고 있소.\n내가 역적을 꾀한 게 아니라는 걸, 모를 리 없지 않은가.',
    music: 'ch0Climax',
    tension: 0.65,
    next: '0_man_push_cup',
  },
  {
    id: '0_man_push_cup',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'default',
    speaker: '사내',
    text: '밤이 깊었네.\n금부 도사가 대문 밖에 도착한 모양이군.',
    sfx: 'cupSlide',
    next: '0_choice',
  },
  {
    id: '0_choice',
    kind: 'choice',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'default',
    prompt: '강석원의 마지막 반응',
    options: [
      {
        label: '“거짓말 한 마디 없이 사람을 죽이는 자는, 대체 누가 막는단 말이오.”',
        next: '0_branch_a_1',
        flag: { key: 'ch0Spilled', value: false },
      },
      {
        label: '(찻잔을 밀어내며) “붓끝 하나로 사람을 죽여 놓고, 차를 권하는가.”',
        next: '0_branch_b_1',
        flag: { key: 'ch0Spilled', value: true },
      },
    ],
  },
  {
    id: '0_branch_a_1',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'kang_scoff',
    speaker: '강석원',
    text: '거짓을 꾸며 낸 자라면\n훗날 드러날 때 무너질 구멍이라도 있겠지.',
    tension: 0.78,
    sfx: 'gateCreak',
    next: '0_branch_a_2',
  },
  {
    id: '0_branch_a_2',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'default',
    speaker: '강석원',
    text: '허나 거짓말 한 마디 없이 남의 말로 사람을 죽이는 자는,\n대체 누가 막는단 말이오.',
    next: '0_merge',
  },
  {
    id: '0_branch_b_1',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5-spill',
    expression: 'default',
    speaker: '강석원',
    text: '칼 한 번 안 휘두르고 붓끝 하나로 사람을 죽여 놓고,\n지금 내 앞에 앉아 차를 권하는가.',
    tension: 0.78,
    sfx: 'cupSpill',
    next: '0_branch_b_2',
  },
  {
    id: '0_branch_b_2',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'kang_scoff',
    speaker: '강석원',
    text: '손에 피 한 방울 안 묻히니\n밤에 잠이 잘 오더냐.',
    next: '0_merge',
  },
  {
    id: '0_merge',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S5',
    expression: 'kang_grim',
    speaker: '강석원',
    text: '…언젠가 자네도\n똑같은 상 앞에 앉게 될 것이오.',
    sfx: 'footsteps',
    tension: 0.9,
    next: '0_clink',
  },
  {
    id: '0_clink',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S6',
    speaker: '사내',
    text: '식기 전에 마시게.',
    sfx: 'teacupClink',
    tension: 0.35,
    next: '0_door_burst',
  },
  {
    id: '0_door_burst',
    kind: 'line',
    scene: 'ch0',
    shot: '0-S7',
    text: ' ',
    sfx: 'doorBang',
    flashWhite: true,
    next: '1_title',
  },

  // ================= 제1장. 부제학의 다탁 =================
  {
    id: '1_title',
    kind: 'title',
    scene: 'ch1',
    shot: '1-S1-pour',
    lines: ['그로부터 두 해 뒤.', '1547년(명종 2) 음력 9월 15일 아침.'],
    ambience: 'ch1Morning',
    music: 'ch1Morning',
    tension: 0.0,
    next: '1_1_pour',
  },
  {
    id: '1_1_pour',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S1-pour',
    speaker: '정언각',
    text: '식기 전에 마시게.',
    sfx: 'teaPour',
    next: '1_1_morning',
  },
  {
    id: '1_1_morning',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S1-talk',
    expression: 'default',
    speaker: '정언각',
    text: '관아에 나가기도 전에\n이른 아침부터 먼 걸음을 하게 해서 미안하네.',
    next: '1_1_seoha',
  },
  {
    id: '1_1_seoha',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S1-talk',
    expression: 'default',
    speaker: '윤서하',
    text: '아닙니다, 영감.\n부르시면 언제든 찾아뵙는 것이 도리이지요.',
    sfx: 'teacupClink',
    next: '1_2_praise1',
  },
  {
    id: '1_2_praise1',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'default',
    speaker: '정언각',
    text: '지난봄 일이 문득 생각나서 자네를 불렀네.\n승정원과 홍문관의 묵은 문서를 대조하던 때 말이네.',
    next: '1_2_praise2',
  },
  {
    id: '1_2_praise2',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '날짜가 지워진 진술서 세 장을,\n자네가 앞뒤 문맥만으로 제자리에 맞춰 넣지 않았는가.',
    next: '1_2_seoha1',
  },
  {
    id: '1_2_seoha1',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2-cup',
    speaker: '윤서하',
    text: '…그 일을 기억하고 계셨습니까.',
    next: '1_2_praise3_a',
  },
  {
    id: '1_2_praise3_a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: "기억하고말고.\n두 진술서의 '어제'가 서로 다른 날임을 자네만 짚어내더군.",
    next: '1_2_praise3_b',
  },
  {
    id: '1_2_praise3_b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'default',
    speaker: '정언각',
    text: '글자 모양이 아니라 행간의 시간을 읽는 눈이었어.\n그런 눈은 남이 가르쳐서 생기는 게 아니네.',
    next: '1_2_seoha2',
  },
  {
    id: '1_2_seoha2',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2-cup',
    speaker: '윤서하',
    text: '…날짜가 맞지 않아 사실대로 아뢰었을 뿐입니다.\n과분한 말씀이십니다.',
    next: '1_2_fact',
  },
  {
    id: '1_2_fact',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: "그 '사실대로'라는 것이\n원래 가장 어려운 법이네.",
    next: '1_3_cabinet',
  },
  {
    id: '1_3_cabinet',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S3-cabinet',
    speaker: '정언각',
    text: '어제 옥당의 젊은 관원이\n벗을 걱정해 위로 올린 종이네.',
    sfx: 'cabinetOpen',
    next: '1_3_paper1',
  },
  {
    id: '1_3_paper1',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S3-paper',
    speaker: '윤서하',
    text: '…대비전의 수렴청정을 입에 올린 글로 보입니다.',
    sfx: 'paperUnfold',
    tension: 0.16,
    next: '1_3_paper2',
  },
  {
    id: '1_3_paper2',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S3-paper',
    speaker: '윤서하',
    text: '본문 위로 먹줄이 여러 겹 그어져 있고,\n왼쪽 여백에도 따로 적어 넣은 글이 있군요.',
    next: '1_3_jeong_note',
  },
  {
    id: '1_3_jeong_note',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '잠깐 눈길을 준 것만으로\n단박에 알아보는구먼.',
    next: '1_4_oh',
  },
  {
    id: '1_4_oh',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '과천에 물러나 사는 오경수를 아는가.\n을사년 무렵 관직에서 물러난 사람이네.',
    next: '1_4_seoha',
  },
  {
    id: '1_4_seoha',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_serious',
    speaker: '윤서하',
    text: '예. 예전에 문서 실무를 도울 때\n몇 번 뵌 적이 있습니다.',
    next: '1_4_bincheong',
  },
  {
    id: '1_4_bincheong',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '이 종이가 그 사람의 문하에서 나온 글이라 하네.\n요즘 빈청의 공론이 어떤지는 자네도 잘 알 테지.',
    next: '1_4_risk_a',
  },
  {
    id: '1_4_risk_a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '을사년의 남은 뿌리를 더 캐내야 한다는 말이\n날마다 오가고 있어.',
    sfx: 'leavesRustle',
    tension: 0.25,
    next: '1_4_risk_b',
  },
  {
    id: '1_4_risk_b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '이 종이가 그대로 승정원에 들어가면,\n작성자든 만류한 사람이든 다 함께 죄에 얽히게 되네.',
    next: '1_4_questions_a',
  },
  {
    id: '1_4_questions_a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '그래서 일이 커지기 전에\n자네가 두 가지만 가려 주게.',
    recordClue: '정언각의 말',
    sfx: 'noteRecord',
    next: '1_4_questions_b',
  },
  {
    id: '1_4_questions_b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '첫째, 먹줄 아래 본문을 지은 사람이 누구인가.\n스승인 오경수인가, 그 문하의 젊은이인가.',
    next: '1_4_questions_c',
  },
  {
    id: '1_4_questions_c',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '둘째, 이 글을 지금까지 몇 사람이 보았는가.\n그 사실이 분명해야 무고한 이가 엮이는 일을 막을 수 있네.',
    next: '1_5_choice',
  },
  {
    id: '1_5_choice',
    kind: 'choice',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    prompt: '윤서하의 반응',
    options: [
      {
        label: '“어찌 저를 부르셨습니까?”',
        next: '1_5_ask_1',
        flag: { key: 'askedWhy', value: true },
      },
      {
        label: '(잠자코 고개를 숙인다)',
        next: '1_5_silent_1',
        flag: { key: 'askedWhy', value: false },
      },
    ],
  },
  {
    id: '1_5_ask_1',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '윤서하',
    text: '영감. 의금부에 정식으로 넘기지 않으시고,\n어찌 저를 따로 부르십니까?',
    next: '1_5_ask_2',
  },
  {
    id: '1_5_ask_2',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '좋은 질문이네.\n정식으로 넘기는 순간 이 종이는 곧바로 역모 문서가 되네.',
    next: '1_5_ask_2b',
  },
  {
    id: '1_5_ask_2b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '사실을 가릴 틈도 없이 옥사부터 열리고,\n한번 옥사가 열리면 누구도 멈추지 못하네.',
    next: '1_5_ask_3',
  },
  {
    id: '1_5_ask_3',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '가까운 사람을 보내면 내 뜻대로 가렸다 할 것이야.\n어느 편에도 서지 않은 자네가 가려야 공정하네.',
    next: '1_5_merge',
  },
  {
    id: '1_5_silent_1',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '의금부에 정식으로 넘기지 않고 자네를 부른 까닭이\n궁금할 텐데.',
    next: '1_5_silent_2',
  },
  {
    id: '1_5_silent_2',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_serious',
    speaker: '정언각',
    text: '정식으로 넘기는 순간 역모 문서가 되어 옥사가 열리네.\n어느 편에도 서지 않은 자네가 미리 가려야 공정하네.',
    next: '1_5_silent_3',
  },
  {
    id: '1_5_silent_3',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'jeong_keen',
    speaker: '정언각',
    text: '자네는 묻지 않는군.\n그래서 자네를 불렀네.',
    next: '1_5_merge',
  },
  {
    id: '1_5_merge',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S4',
    expression: 'default',
    speaker: '윤서하',
    text: '…말씀의 뜻을 알겠습니다.\n문서와 진술이 가리키는 사실만 정확히 가려 오겠습니다.',
    next: '1_6_keep_a',
  },
  {
    id: '1_6_keep_a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S3-paper',
    speaker: '정언각',
    text: '다만 이 원본은 내 문갑에 그대로 두겠네.\n당사자들 앞에 내밀면 겁을 먹고 말을 맞출 걸세.',
    next: '1_6_keep_b',
  },
  {
    id: '1_6_keep_b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S3-paper',
    speaker: '정언각',
    text: '자네는 여기서 눈으로 보고\n필요한 대목만 적어 가게.',
    next: '1_6_deadline',
  },
  {
    id: '1_6_deadline',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'default',
    speaker: '윤서하',
    text: '알겠습니다.\n결과는 언제까지 여쭈면 되겠습니까.',
    next: '1_6_jeong_deadline',
  },
  {
    id: '1_6_jeong_deadline',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S2',
    expression: 'default',
    speaker: '정언각',
    text: '모레 집안일 때문에 한강을 건너야 하네.\n그 전에 듣고 싶네.',
    next: '1_6_retreat',
  },
  {
    id: '1_6_retreat',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S5-retreat',
    speaker: '정언각',
    text: '책상 옆에 벼루와 붓이 있으니 편히 쓰게.\n나는 저편에서 책을 보고 있음세.',
    sfx: 'pageTurn',
    next: '1_obs_1a',
  },

  // ================= [1-7] 편지 관찰 4컷 반자동 3D 컷신 =================
  {
    id: '1_obs_1a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O1',
    speaker: '윤서하',
    isThought: true,
    text: "구월 십이일… 서명도, 봉투도 없군.\n상대를 '선생'이라 부르며 수렴청정과 권신들을 정면으로 비판했어.",
    music: 'ch1Investigate',
    sfx: 'paperRustle',
    recordClue: '편지 본문',
    tension: 0.14,
    next: '1_obs_1b',
  },
  {
    id: '1_obs_1b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O1',
    speaker: '윤서하',
    isThought: true,
    text: '먹 색이 짙고 획 끝이 날카로운 필체야.',
    next: '1_obs_2a',
  },
  {
    id: '1_obs_2a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O2',
    speaker: '윤서하',
    isThought: true,
    text: '위험한 구절 위로 먹줄이 여러 겹 그어져 있군.\n그런데 먹 색이 본문보다 옅고, 붓끝이 둥글어.',
    sfx: 'noteRecord',
    recordClue: '본문 위의 먹줄',
    tension: 0.28,
    next: '1_obs_2b',
  },
  {
    id: '1_obs_2b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O2',
    speaker: '윤서하',
    isThought: true,
    text: '본문을 쓴 붓과 다른 느낌인데…\n누가, 왜 지웠을까?',
    next: '1_obs_3a',
  },
  {
    id: '1_obs_3a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O3',
    speaker: '윤서하',
    isThought: true,
    text: "‘네가 을사년 가을 초시에서 떨어진 뒤로…’\n상대를 '너'라고 부르며 호되게 나무랐군.",
    sfx: 'paperRustle',
    recordClue: '왼쪽 여백의 꾸중',
    tension: 0.42,
    next: '1_obs_3b',
  },
  {
    id: '1_obs_3b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O3',
    speaker: '윤서하',
    isThought: true,
    text: '이 글씨도 먹 색이 옅고 획 끝이 둥글어.\n본문을 쓴 사람과 어떤 사이지?',
    next: '1_obs_4a',
  },
  {
    id: '1_obs_4a',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O4',
    speaker: '윤서하',
    isThought: true,
    text: '잠깐… 햇빛에 비춰 보니 접힌 자국이 두 가지군.\n가로로 길게 오래 닳은 자국, 그리고 네모나게 작게 갓 접은 자국.',
    sfx: 'paperUnfold',
    recordClue: '두 가지 접힌 자국',
    tension: 0.56,
    next: '1_obs_4b',
  },
  {
    id: '1_obs_4b',
    kind: 'line',
    scene: 'ch1',
    shot: '1-O4',
    speaker: '윤서하',
    isThought: true,
    text: '…왜 다른 모양으로 두 번이나 접혔을까?',
    next: '1_enter_memory',
  },
  {
    id: '1_enter_memory',
    kind: 'enterMemory',
    nextAfterMemory: '1_return',
  },

  // ================= [1-7] 후반 귀환 & [1-8] 나서며 =================
  {
    id: '1_return',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S6',
    expression: 'default',
    speaker: '정언각',
    text: '다 적었는가.\n그럼 모레 보세.',
    ambience: 'ch1Morning',
    music: 'ch1Morning',
    tension: 0.0,
    sfx: 'cabinetClose',
    next: '1_8_out',
  },
  {
    id: '1_8_out',
    kind: 'line',
    scene: 'ch1',
    shot: '1-S7',
    speaker: '윤서하',
    isThought: true,
    text: '조정의 중신이 다른 누구도 아닌 내 눈을 믿고 찾았다.\n…사실만 정확히 가리면 된다.',
    music: 'ch1Ending',
    sfx: 'gravelSteps',
    next: '1_end',
  },
  {
    id: '1_end',
    kind: 'chapterEnd',
    heading: '제1장 끝',
    subtitle: '내일 과천으로 내려가 오경수와 그 문하를 직접 확인해야 한다.\n출발 전, 의금부 문서방에서 을사년 기록부터 먼저 훑어보고 갈 생각이다.',
  },

  // ================= [2장 서막 브리지] 해질녘 문서방 앞 → 자정 잠입 결심 =================
  {
    id: '2_bridge_title',
    kind: 'title',
    scene: 'ch1',
    shot: '2-S1-desk',
    lines: ['제2장 서막', '9월 15일 해질녘 · 의금부 문서방'],
    ambience: 'ch1Morning',
    music: 'ch1Investigate',
    tension: 0.14,
    next: '2_b1_1',
  },
  {
    id: '2_b1_1',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '윤서하',
    text: '김 서리, 퇴근 준비 중이셨습니까?\n잠깐만 훑어볼 게 있어서 들렀습니다.',
    sfx: 'footstepWood',
    next: '2_b1_2',
  },
  {
    id: '2_b1_2',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '서리',
    text: '도사 나리셨군요. 마침 문 잠그려던 참이었습니다.\n무슨 문서 찾으십니까?',
    sfx: 'paperRustle',
    next: '2_b1_3',
  },
  {
    id: '2_b1_3',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '윤서하',
    text: '재작년 을사년에 관직을 내려놓은 분들 기록이랑,\n그해 가을 초시 방목 좀 잠깐 볼 수 있을까요.',
    next: '2_b1_4',
  },
  {
    id: '2_b1_4',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-close',
    speaker: '서리',
    text: '…잠깐만요. 을사년 기록 말씀이십니까?\n죄송하지만 그건 오늘부터 그냥 못 꺼내 드립니다.',
    sfx: 'cabinetClose',
    tension: 0.3,
    next: '2_b1_5',
  },
  {
    id: '2_b1_5',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-close',
    speaker: '윤서하',
    text: '아, 정식 사건은 아닙니다.\n예전 문건 대조할 게 있어서 금방 보고 돌려드릴 텐데…',
    next: '2_b1_6',
  },
  {
    id: '2_b1_6',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-close',
    speaker: '서리',
    text: '저라고 괜히 막겠습니까.\n어제부터 위쪽 공기가 영 살벌해서, 지시가 내려왔습니다.',
    next: '2_b1_7',
  },
  {
    id: '2_b1_7',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-close',
    speaker: '서리',
    text: '을사년 관련 기록을 보려면 열람 대장에 성함과 사유를 적고,\n당상 결재까지 받아 오셔야 합니다.',
    next: '2_b1_8',
  },
  {
    id: '2_b1_8',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '윤서하',
    isThought: true,
    text: '…대장에 내 이름과 을사년 낙향자를 적는 순간,\n내일 아침이면 윗선 귀에 바로 들어간다.',
    tension: 0.44,
    next: '2_b1_9',
  },
  {
    id: '2_b1_9',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '윤서하',
    isThought: true,
    text: '정 부제학 영감 말씀대로 정식 절차를 밟으면,\n사실을 가려 보기도 전에 옥사부터 열릴 거야.',
    next: '2_b1_10',
  },
  {
    id: '2_b1_10',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '윤서하',
    text: '…알겠습니다. 번거롭게 해 드렸네요.\n규정이 그렇다면 어쩔 수 없죠.',
    next: '2_b1_11',
  },
  {
    id: '2_b1_11',
    kind: 'line',
    scene: 'ch1',
    shot: '2-S1-desk',
    speaker: '서리',
    text: '별말씀을요. 요즘 야간 순찰 나졸들도 신경이 잔뜩 곤두서 있습니다.\n도사 나리도 얼른 들어가 쉬십시오.',
    sfx: 'lockClick',
    next: '2_b2_title',
  },
  {
    id: '2_b2_title',
    kind: 'title',
    scene: 'ch0',
    shot: '2-S2-eaves',
    lines: ['그날 밤 자정', '의금부 문서방 처마 밑'],
    ambience: 'ch0Night',
    music: 'stealth',
    tension: 0.34,
    sfx: 'gateCreak',
    next: '2_b2_1',
  },
  {
    id: '2_b2_1',
    kind: 'line',
    scene: 'ch0',
    shot: '2-S2-eaves',
    speaker: '윤서하',
    isThought: true,
    text: '내일 새벽 과천으로 내려가야 한다.\n오경수 선생의 제자가 누구인지도 모른 채 빈손으로 갈 수는 없어.',
    next: '2_b2_2',
  },
  {
    id: '2_b2_2',
    kind: 'line',
    scene: 'ch0',
    shot: '2-S2-eaves',
    speaker: '윤서하',
    isThought: true,
    text: '창호지 너머로 나졸들의 초롱불이 지나가고 있군.\n들키면 변명도 통하지 않는다.',
    sfx: 'footstepWood',
    next: '2_b2_3',
  },
  {
    id: '2_b2_3',
    kind: 'line',
    scene: 'ch0',
    shot: '2-S2-eaves',
    speaker: '윤서하',
    isThought: true,
    text: '을사년 기록만 조용히 확인하고,\n흔적 없이 빠져나온다.',
    tension: 0.48,
    next: '2_stealth_archive',
  },
  {
    id: '2_stealth_archive',
    kind: 'enterStealth',
    nextAfterStealth: '1_end',
  },
];

export const BEAT_MAP: ReadonlyMap<string, StoryBeat> = new Map(
  STORY_BEATS.map((b) => [b.id, b]),
);
