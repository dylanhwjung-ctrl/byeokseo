# 덮어쓰기 (overrides)

이 폴더의 `<knot>.ink`(예: `s4_9.ink`)는 같은 이름의 장면 knot을 손으로 쓴 것이다. 파일이 있으면 변환기(`npm run convert`)는 그 장면을 생성하지 않고 이 파일을 `main.ink`에 INCLUDE한다.
조작 화면이 필요한 장면(`tools/convert/overrides.ts`의 OVERRIDE_SCENES)은 반드시 여기에 파일이 있어야 하며, 지금은 대부분 안내 한 줄과 다음 장면 이동만 있는 자리표시다(실제 구현은 계획 2).
knot 이름은 `src/story/knotName.ts` 규칙(`4-2+` → `s4_2p`)을 따르고, 장면 끝에서는 다음 장면 knot으로 직접 이동해야 한다.
