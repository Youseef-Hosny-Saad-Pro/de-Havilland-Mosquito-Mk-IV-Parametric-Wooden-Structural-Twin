import * as THREE from 'three';

function makeSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface WoodTextureSet {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createWoodGrainTextures(
  variant: 'birch_ply' | 'spruce' | 'balsa' | 'hardwood' | 'camo_skin' | 'ply_edge',
  maxAnisotropy = 4
): WoodTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rand = makeSeededRandom(
    variant === 'birch_ply'
      ? 101
      : variant === 'spruce'
      ? 202
      : variant === 'balsa'
      ? 303
      : variant === 'hardwood'
      ? 404
      : variant === 'camo_skin'
      ? 505
      : 606
  );

  if (variant === 'camo_skin') {
    // RAF Dark Green & Ocean Grey camouflage plywood pattern
    cCtx.fillStyle = '#536243'; // RAF Dark Green
    cCtx.fillRect(0, 0, size, size);

    cCtx.fillStyle = '#6c777c'; // Ocean Grey disruptive patches
    cCtx.beginPath();
    cCtx.moveTo(0, 40);
    cCtx.bezierCurveTo(70, 10, 120, 95, 195, 55);
    cCtx.bezierCurveTo(235, 35, 256, 75, 256, 130);
    cCtx.lineTo(256, 210);
    cCtx.bezierCurveTo(175, 240, 110, 160, 40, 195);
    cCtx.lineTo(0, 165);
    cCtx.closePath();
    cCtx.fill();

    // Subtle plywood panel seam lines
    cCtx.strokeStyle = 'rgba(25, 30, 22, 0.25)';
    cCtx.lineWidth = 1.5;
    for (let y = 0; y < size; y += 64) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
    }

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    bCtx.strokeStyle = '#555555';
    bCtx.lineWidth = 1.5;
    for (let y = 0; y < size; y += 64) {
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }
  } else if (variant === 'ply_edge') {
    // Multi-ply lamination stripes
    cCtx.fillStyle = '#dfc18e';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    const plyCount = 12;
    const plyH = size / plyCount;
    for (let i = 0; i < plyCount; i++) {
      cCtx.fillStyle = i % 2 === 0 ? '#e8cfa2' : '#c0935d';
      cCtx.fillRect(0, i * plyH, size, plyH);
      bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#6c6c6c';
      bCtx.fillRect(0, i * plyH, size, plyH);
    }
  } else {
    const palette =
      variant === 'birch_ply'
        ? { base: '#e5cb9d', grain: 'rgba(176, 133, 76, 0.26)', fine: 'rgba(135, 95, 50, 0.14)' }
        : variant === 'spruce'
        ? { base: '#d9b579', grain: 'rgba(155, 108, 52, 0.34)', fine: 'rgba(125, 82, 36, 0.18)' }
        : variant === 'balsa'
        ? { base: '#f2e6cc', grain: 'rgba(195, 175, 138, 0.22)', fine: 'rgba(165, 145, 110, 0.16)' }
        : { base: '#8c5a34', grain: 'rgba(58, 32, 14, 0.35)', fine: 'rgba(40, 20, 8, 0.22)' };

    cCtx.fillStyle = palette.base;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const fiberCount = variant === 'balsa' ? 90 : 65;
    for (let i = 0; i < fiberCount; i++) {
      const yBase = rand() * size;
      const amp = variant === 'spruce' ? 2.5 : variant === 'balsa' ? 1.5 : 5.5;
      const freq = 0.02 + rand() * 0.03;
      const phase = rand() * Math.PI * 2;
      const thick = 0.8 + rand() * (variant === 'spruce' ? 1.8 : 2.6);

      cCtx.strokeStyle = i % 3 === 0 ? palette.fine : palette.grain;
      cCtx.lineWidth = thick;
      cCtx.beginPath();

      bCtx.strokeStyle = i % 2 === 0 ? 'rgba(200,200,200,0.35)' : 'rgba(65,65,65,0.35)';
      bCtx.lineWidth = thick;
      bCtx.beginPath();

      for (let x = 0; x <= size; x += 8) {
        const y = yBase + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
          cCtx.moveTo(x, y);
          bCtx.moveTo(x, y);
        } else {
          cCtx.lineTo(x, y);
          bCtx.lineTo(x, y);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
    }

    // Add subtle balsa open-pore flecks or birch medullary rays
    const fleckCount = variant === 'balsa' ? 180 : 75;
    for (let i = 0; i < fleckCount; i++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const fw = 2 + rand() * 6;
      cCtx.fillStyle = palette.fine;
      cCtx.fillRect(fx, fy, fw, 1);
      bCtx.fillStyle = 'rgba(55,55,55,0.35)';
      bCtx.fillRect(fx, fy, fw, 1);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}
