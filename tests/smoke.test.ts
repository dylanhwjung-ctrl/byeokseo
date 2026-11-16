import { describe, it, expect } from 'vitest';
import { Story } from 'inkjs';
import * as THREE from 'three';

describe('smoke: core dependencies resolve', () => {
  it('inkjs exports Story', () => {
    expect(Story).toBeDefined();
  });
  it('three exports Scene and PerspectiveCamera', () => {
    expect(THREE.Scene).toBeDefined();
    expect(THREE.PerspectiveCamera).toBeDefined();
  });
});
