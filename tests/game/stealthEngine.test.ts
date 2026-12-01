import { describe, expect, it } from 'vitest';
import {
  ARCHIVE_DOCS,
  computePebbleTrajectory,
  EXIT_DOOR_POS,
  hasLineOfSight,
  HIDE_CHESTS,
  isNearShadowCover,
  StealthEngine,
  STEALTH_OBSTACLES,
} from '../../src/game/v2/stealthEngine';

describe('StealthEngine v3 (3중 동선 · 다이이제틱 스텔스 · 5대 상호작용 · 6종 문서)', () => {
  it('blocks player movement against walls, furniture, and closed sliding doors', () => {
    const eng = new StealthEngine();
    // 남쪽 입구(0, 7.35)에서 북쪽으로 직진하면 중앙 기둥(pillar_c: z 5.0..5.8)에 가로막힌다
    for (let i = 0; i < 60; i++) {
      eng.step(0.05, { moveX: 0, moveZ: -1, crouch: false });
    }
    expect(eng.getSnapshot().playerZ).toBeGreaterThanOrEqual(5.8);

    // 닫힌 서쪽 미닫이문(door_west_south: x -8.2..-6.2, z 1.08..1.38) 앞에서도 통과 불가
    eng.setPlayerPosition(-7.2, 2.2, true);
    for (let i = 0; i < 40; i++) {
      eng.step(0.05, { moveX: 0, moveZ: -1, crouch: true });
    }
    expect(eng.getSnapshot().playerZ).toBeGreaterThanOrEqual(1.38);
  });

  it('blocks guard line-of-sight across walls, bookshelves, and closed changhoji doors', () => {
    const eng = new StealthEngine();
    const closedDoors = eng.getSnapshot().doors;
    // 중앙 분할벽(wall_mid_c1: z 1.0..1.45) 차단
    expect(hasLineOfSight(-3.0, 2.8, -3.0, -0.5, STEALTH_OBSTACLES, closedDoors)).toBe(false);
    // 중앙 대문(x -1.2..1.2)은 열려 있음
    expect(hasLineOfSight(0, 2.8, 0, -0.5, STEALTH_OBSTACLES, closedDoors)).toBe(true);
    // 닫힌 서쪽 미닫이문(x -7.2, z 1.23)은 시야 차단, 열면 시야 개방!
    expect(hasLineOfSight(-7.2, 2.5, -7.2, -0.2, STEALTH_OBSTACLES, closedDoors)).toBe(false);
    eng.setPlayerPosition(-7.2, 2.1, true);
    const openEvs = eng.interact();
    expect(openEvs.some((e) => e.type === 'doorToggle' && e.id === 'door_west_south' && e.open)).toBe(true);
    expect(hasLineOfSight(-7.2, 2.5, -7.2, -0.2, STEALTH_OBSTACLES, eng.getSnapshot().doors)).toBe(true);
  });

  it('activates shadow stealth when crouching next to cover or inside extinguished lantern dark zone', () => {
    const eng = new StealthEngine();
    eng.setPlayerPosition(-3.4, 6.25, true);
    expect(isNearShadowCover(-3.4, 6.25, STEALTH_OBSTACLES)).toBe(true);
    eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true });
    expect(eng.getSnapshot().inShadow).toBe(true);
    eng.step(0.05, { moveX: 0, moveZ: 0, crouch: false });
    expect(eng.getSnapshot().inShadow).toBe(false);
  });

  it('extinguishes wall horongbul to create a dark zone and prompts patrolling guard to relight it', () => {
    const eng = new StealthEngine();
    // 서쪽 회랑 호롱불(lantern_hall_w: -5.5, 1.78) 끄기
    eng.setPlayerPosition(-5.5, 2.2, true);
    const snuffEvs = eng.interact();
    expect(snuffEvs.some((e) => e.type === 'lanternSnuff' && e.id === 'lantern_hall_w')).toBe(true);
    expect(eng.getSnapshot().inDarkZone).toBe(true);
    expect(eng.getSnapshot().inShadow).toBe(true);

    // 플레이어가 안전한 곳으로 물러난 뒤 나졸이 꺼진 호롱불을 발견해 다시 점화!
    eng.setPlayerPosition(0, 7.6, true);
    let sawRelightState = false;
    let relitEvent = false;
    for (let i = 0; i < 240; i++) {
      const evs = eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true });
      if (eng.getSnapshot().guards.some((g) => g.state === 'relight')) {
        sawRelightState = true;
      }
      if (evs.some((e) => e.type === 'lanternRelit' && e.id === 'lantern_hall_w')) {
        relitEvent = true;
        break;
      }
    }
    expect(sawRelightState).toBe(true);
    expect(relitEvent).toBe(true);
    expect(eng.getSnapshot().lanterns.find((l) => l.id === 'lantern_hall_w')!.lit).toBe(true);

    // 호롱불 2개 이상 끄면 경계 태세 격상
    eng.setPlayerPosition(1.45, 2.3, true);
    const snuff2 = eng.interact();
    expect(snuff2.some((e) => e.type === 'lanternSnuff' && e.id === 'lantern_center')).toBe(true);
    expect(snuff2.some((e) => e.type === 'cautionEscalated')).toBe(true);
    expect(eng.getSnapshot().cautionMode).toBe(true);
  });

  it('hides player safely inside empty wooden chest, but catches player if seen entering', () => {
    const chest = HIDE_CHESTS[0]!; // hide_sw: entry (-8.55, 2.7)
    // 1) 나졸 시야 밖에서 숨으면 나졸이 지나가도 발각되지 않음
    const engSafe = new StealthEngine();
    engSafe.setPlayerPosition(chest.entryX, chest.entryZ, true);
    // guard_hall은 (-5.4, 3.1)에서 동쪽(+pi/2)을 바라보므로 서쪽(-8.55)의 플레이어를 못 봄
    const enterEvs = engSafe.interact();
    expect(enterEvs.some((e) => e.type === 'hideEnter' && e.chestId === chest.id)).toBe(true);
    expect(engSafe.getSnapshot().hiddenInChestId).toBe(chest.id);
    for (let i = 0; i < 80; i++) {
      engSafe.step(0.05, { moveX: 0, moveZ: 0, crouch: true });
    }
    expect(engSafe.getSnapshot().phase).toBe('playing');
    expect(engSafe.interact().some((e) => e.type === 'hideExit' && e.chestId === chest.id)).toBe(true);
    expect(engSafe.getSnapshot().hiddenInChestId).toBeNull();

    // 2) 나졸이 정면에서 보고 있을 때 들어가면 뚜껑을 열어 붙잡힘!
    const engSeen = new StealthEngine();
    const g = engSeen.getSnapshot().guards[0]!;
    g.x = -6.5;
    g.z = 2.7;
    g.yaw = -Math.PI / 2; // 서쪽 목궤 정면 주시
    engSeen.setPlayerPosition(chest.entryX, chest.entryZ, true);
    expect(engSeen.interact().some((e) => e.type === 'hideEnter')).toBe(true);
    let caught = false;
    for (let i = 0; i < 80; i++) {
      const evs = engSeen.step(0.05, { moveX: 0, moveZ: 0, crouch: true });
      if (evs.some((e) => e.type === 'guardCaught')) {
        caught = true;
        break;
      }
    }
    expect(caught).toBe(true);
    expect(engSeen.getSnapshot().phase).toBe('caught');
  });

  it('triggers creaking floorboard only when walking upright, and stays silent when crouching', () => {
    const eng = new StealthEngine();
    eng.setPlayerPosition(0, 1.22, true);
    expect(eng.step(0.05, { moveX: 0, moveZ: -1, crouch: true }).some((e) => e.type === 'creakBoard')).toBe(false);

    eng.setPlayerPosition(0, 1.22, false);
    expect(eng.step(0.05, { moveX: 0, moveZ: -1, crouch: false }).some((e) => e.type === 'creakBoard')).toBe(true);
  });

  it('aims pebble toward target, ricochets off pillars and closed doors, and coordinates guards on landing', () => {
    const eng0 = new StealthEngine();
    // 1) 중앙 기둥(pillar_c: x -0.45..0.45, z 5.0..5.8)을 향해 던지면 남쪽으로 반사!
    const bouncePillar = computePebbleTrajectory(0, 6.8, 0, 2.5, STEALTH_OBSTACLES, 0, eng0.getSnapshot().doors);
    expect(bouncePillar.bounced).toBe(true);
    expect(bouncePillar.bouncePoint).not.toBeNull();
    expect(bouncePillar.landing.z).toBeGreaterThan(5.8);

    // 2) 닫힌 창호지 문(door_west_south: z 1.08..1.38)을 향해 던져도 튕겨 나옴!
    const bounceDoor = computePebbleTrajectory(-7.2, 2.6, -7.2, -0.5, STEALTH_OBSTACLES, 0, eng0.getSnapshot().doors);
    expect(bounceDoor.bounced).toBe(true);
    expect(bounceDoor.landing.z).toBeGreaterThan(1.38);

    // 3) 열린 방향(-1.6, 3.0)으로 조준 투척 시 비행 후 착지 → 나졸 조사 + 동료 호출!
    const eng = new StealthEngine();
    eng.setPlayerPosition(-1.2, 5.4, true);
    const throwEvs = eng.tossPebble({ x: -1.6, z: 3.0 }, 0);
    expect(throwEvs.some((e) => e.type === 'pebbleThrow' && !e.bounced)).toBe(true);

    let landed = false;
    let shouted = false;
    for (let i = 0; i < 12; i++) {
      const evs = eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true });
      if (evs.some((e) => e.type === 'pebble')) landed = true;
      if (evs.some((e) => e.type === 'guardShout')) shouted = true;
    }
    expect(landed).toBe(true);
    expect(shouted).toBe(true);
    expect(eng.getSnapshot().guards[0]!.state).toBe('investigate');
    expect(eng.getSnapshot().cautionMode).toBe(false);

    // 두 번째 소란(삐걱 마루) 시 경계 격상!
    eng.setPlayerPosition(0, 1.22, false);
    const evs2 = eng.step(0.05, { moveX: 0, moveZ: -1, crouch: false });
    expect(evs2.some((e) => e.type === 'cautionEscalated')).toBe(true);
    expect(eng.getSnapshot().cautionMode).toBe(true);
  });

  it('runs Joseon 3-dialogue confrontation (기지 works before caution; 권위 escalates; 도주 starts 10s chase)', () => {
    // guard_hall starts at (-5.4, 3.1) facing east (+pi/2)
    const triggerConfront = (eng: StealthEngine) => {
      eng.setPlayerPosition(-2.6, 3.1, false);
      for (let i = 0; i < 60 && eng.getSnapshot().phase !== 'confront'; i++) {
        eng.step(0.05, { moveX: 0, moveZ: 0, crouch: false });
      }
    };

    const engClean = new StealthEngine();
    triggerConfront(engClean);
    expect(engClean.getSnapshot().phase).toBe('confront');
    expect(engClean.resolveConfront('distract').some((e) => e.type === 'bluffSuccess')).toBe(true);
    expect(engClean.getSnapshot().phase).toBe('playing');
    expect(engClean.getSnapshot().cautionMode).toBe(false);

    const engAuth = new StealthEngine();
    triggerConfront(engAuth);
    expect(engAuth.resolveConfront('authority').some((e) => e.type === 'bluffSuccess')).toBe(true);
    expect(engAuth.getSnapshot().cautionMode).toBe(true);

    const engFlee = new StealthEngine();
    triggerConfront(engFlee);
    expect(engFlee.resolveConfront('flee').some((e) => e.type === 'evasionStart')).toBe(true);
    expect(engFlee.getSnapshot().phase).toBe('evasion');

    engFlee.setPlayerPosition(-2.0, 6.4, false);
    for (let i = 0; i < 30; i++) {
      engFlee.step(0.05, { moveX: 0, moveZ: 0, crouch: false });
    }
    expect(engFlee.getSnapshot().phase).toBe('evasion');
  });

  it('distinguishes 4 decoy documents (including funny clerk memo) from real clues and completes on exit', () => {
    expect(ARCHIVE_DOCS.length).toBe(6);
    const eng = new StealthEngine();

    // 1) 꽝 문서 (퇴근하고 싶은 아전의 쪽지) 열람 → isDecoy: true, 탈출 잠금 유지
    eng.setPlayerPosition(-9.0, -6.7, true);
    const quitEvs = eng.interact();
    expect(
      quitEvs.some((e) => e.type === 'documentFound' && e.id === 'decoy_quit' && e.isDecoy === true),
    ).toBe(true);
    eng.closeReading();
    expect(eng.getSnapshot().gotEulsaRecord).toBe(false);

    // 2) 선택 목표: 서쪽 곁방 홍문관 장부 → isDecoy: false, gotOptionalLedger: true
    eng.setPlayerPosition(-8.7, -0.55, true);
    const ledgerEvs = eng.interact();
    expect(
      ledgerEvs.some((e) => e.type === 'documentFound' && e.id === 'side_ledger' && e.isDecoy === false),
    ).toBe(true);
    eng.closeReading();
    expect(eng.getSnapshot().gotOptionalLedger).toBe(true);

    // 3) 을사년 문서함(0, -7.0) 앞에서 E 길게 누름 — 핀 1개 보존 확인
    eng.setPlayerPosition(0.0, -7.0, true);
    let ticked = false;
    for (let i = 0; i < 18; i++) {
      const evs = eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true, holdInteract: true });
      if (evs.some((e) => e.type === 'lockTick')) ticked = true;
    }
    expect(ticked).toBe(true);
    expect(eng.getSnapshot().chestLockProgress).toBeGreaterThanOrEqual(1 / 3);

    // 잠시 피신해도 1/3 핀 아래로 내려가지 않음
    eng.setPlayerPosition(-3.2, -5.0, true);
    for (let i = 0; i < 10; i++) {
      eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true, holdInteract: false });
    }
    expect(eng.getSnapshot().chestLockProgress).toBeGreaterThanOrEqual(1 / 3 - 0.001);

    // 돌아와서 마저 열어 을사년 기록 확보
    eng.setPlayerPosition(0.0, -7.0, true);
    let opened = false;
    for (let i = 0; i < 40; i++) {
      const evs = eng.step(0.05, { moveX: 0, moveZ: 0, crouch: true, holdInteract: true });
      if (evs.some((e) => e.type === 'lockOpen')) {
        opened = true;
        break;
      }
    }
    expect(opened).toBe(true);
    expect(eng.getSnapshot().phase).toBe('reading');
    expect(eng.getSnapshot().gotEulsaRecord).toBe(true);
    eng.closeReading();

    // 4) 남쪽 출입문(EXIT_DOOR_POS)으로 탈출 완료!
    eng.setPlayerPosition(EXIT_DOOR_POS.x, EXIT_DOOR_POS.z - 0.5, true);
    expect(eng.interact()).toEqual([{ type: 'missionComplete', gotOptionalLedger: true }]);
    expect(eng.getSnapshot().phase).toBe('complete');
  });
});
