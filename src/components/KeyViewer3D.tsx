import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PartCategory, SelectorPartItem, WoodTextureItem } from '../types';
import { Loader2 } from 'lucide-react';

export interface KeyViewer3DHandle {
  resetView: () => void;
  capturePng: () => string | null;
}

interface KeyViewer3DProps {
  parts: {
    anneau: SelectorPartItem | null;
    tige: SelectorPartItem | null;
    panneton: SelectorPartItem | null;
  };
  textures: {
    anneau: WoodTextureItem | null;
    tige: WoodTextureItem | null;
    panneton: WoodTextureItem | null;
  };
  preloadParts?: SelectorPartItem[];
  autoRotate?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Generates clean triplanar/box UV coordinates for meshes exported without UVs (e.g. STL or raw OBJ).
 */
function ensureBoxUVs(geometry: THREE.BufferGeometry) {
  if (geometry.attributes.uv) return;

  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }

  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;

  geometry.computeBoundingBox();
  const bbox = geometry.boundingBox;
  const size = new THREE.Vector3();
  if (bbox) bbox.getSize(size);
  const scale = Math.max(size.x, size.y, size.z, 1);

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / scale;
    const y = pos.getY(i) / scale;
    const z = pos.getZ(i) / scale;

    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (nx >= ny && nx >= nz) {
      u = z;
      v = y;
    } else if (ny >= nx && ny >= nz) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }

    uvs[i * 2] = u * 1.5 + 0.5;
    uvs[i * 2 + 1] = v * 1.5 + 0.5;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

const partTemplateCache = new Map<string, Promise<THREE.Object3D>>();
const resolvedPartSet = new Set<string>();

function ensureTemplateLoaded(part: SelectorPartItem): Promise<THREE.Object3D> {
  const cached = partTemplateCache.get(part.url);
  if (cached) return cached;

  const promise = (async () => {
    let obj: THREE.Object3D;
    if (part.format === 'glb' || part.format === 'gltf') {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(part.url);
      obj = gltf.scene;
    } else if (part.format === 'obj') {
      const loader = new OBJLoader();
      obj = await loader.loadAsync(part.url);
    } else {
      const loader = new STLLoader();
      const geometry = await loader.loadAsync(part.url);
      obj = new THREE.Mesh(geometry);
    }

    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        ensureBoxUVs(mesh.geometry);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    resolvedPartSet.add(part.url);
    return obj;
  })().catch((err) => {
    partTemplateCache.delete(part.url);
    throw err;
  });

  partTemplateCache.set(part.url, promise);
  return promise;
}

export function preloadPartModels(parts: SelectorPartItem[]) {
  for (const part of parts) {
    if (!partTemplateCache.has(part.url)) {
      ensureTemplateLoaded(part).catch(() => {});
    }
  }
}

async function loadPartObject(part: SelectorPartItem): Promise<THREE.Object3D> {
  const template = await ensureTemplateLoaded(part);
  return template.clone(true);
}

export const KeyViewer3D = React.forwardRef<KeyViewer3DHandle, KeyViewer3DProps>(
  ({ parts, textures, preloadParts = [], autoRotate = false, className, children }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [isLoading, setIsLoading] = useState(false);

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const assemblyRef = useRef<THREE.Group | null>(null);
    const partGroupsRef = useRef<Record<PartCategory, THREE.Object3D | null>>({
      anneau: null,
      tige: null,
      panneton: null,
    });
    const textureCacheRef = useRef<Map<string, THREE.Texture>>(new Map());

    useImperativeHandle(
      ref,
      () => ({
        resetView: () => {
          const camera = cameraRef.current;
          const controls = controlsRef.current;
          if (!camera || !controls) return;
          camera.position.set(0, 0, 5.6);
          controls.target.set(0, 0, 0);
          controls.update();
        },
        capturePng: () => {
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const camera = cameraRef.current;
          if (!renderer || !scene || !camera) return null;
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL('image/png');
        },
      }),
      []
    );

    // Initialize Three.js Scene
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0a09');
      sceneRef.current = scene;

      const width = container.clientWidth || 400;
      const height = container.clientHeight || 400;

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 100);
      camera.position.set(0, 0, 5.6);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      rendererRef.current = renderer;
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 2.6;
      controls.maxDistance = 9.0;
      controls.enableRotate = true;
      controls.minPolarAngle = 0.25;
      controls.maxPolarAngle = Math.PI - 0.25;
      controls.autoRotate = Boolean(autoRotate);
      controls.autoRotateSpeed = 1.6;
      controls.target.set(0, 0, 0);
      controls.update();
      controlsRef.current = controls;

    // Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#fffbeb', '#292524', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff3d6', 2.2);
    keyLight.position.set(4, 6, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#f59e0b', 0.85);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#e7e5e4', 0.6);
    fillLight.position.set(0, -4, 3);
    scene.add(fillLight);

    // Subtle studio floor ring
    const ringGeo = new THREE.RingGeometry(1.5, 1.54, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -2.1;
    scene.add(ring);

    const assembly = new THREE.Group();
    scene.add(assembly);
    assemblyRef.current = assembly;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = Boolean(autoRotate);
    }
  }, [autoRotate]);

  const getWoodTexture = (texItem: WoodTextureItem | null): THREE.Texture | null => {
    if (!texItem) return null;
    const cached = textureCacheRef.current.get(texItem.url);
    if (cached) return cached;

    const loader = new THREE.TextureLoader();
    const tex = loader.load(texItem.url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textureCacheRef.current.set(texItem.url, tex);
    return tex;
  };

  const applyMaterialToObject = (obj: THREE.Object3D, texItem: WoodTextureItem | null) => {
    const tex = getWoodTexture(texItem);
    const mat = new THREE.MeshStandardMaterial({
      color: tex ? '#ffffff' : texItem?.previewColor || '#b88952',
      map: tex || null,
      roughness: 0.52,
      metalness: 0.08,
    });

    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        ensureBoxUVs(mesh.geometry);
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
  };

  const normalizeAssemblyTransform = () => {
    const assembly = assemblyRef.current;
    if (!assembly) return;

    assembly.scale.set(1, 1, 1);
    assembly.position.set(0, 0, 0);

    const box = new THREE.Box3().setFromObject(assembly);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetSize = 3.6;
    const scale = targetSize / maxDim;

    assembly.scale.setScalar(scale);
    assembly.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  };

  // Load / update 3D parts
  useEffect(() => {
    let cancelled = false;
    const assembly = assemblyRef.current;
    if (!assembly) return;

    const loadAll = async () => {
      const categories: PartCategory[] = ['anneau', 'tige', 'panneton'];
      const needsFetch = categories.some((cat) => {
        const part = parts[cat];
        return Boolean(part && !resolvedPartSet.has(part.url));
      });
      if (needsFetch) setIsLoading(true);

      try {
        const loaded = await Promise.all(
          categories.map(async (cat) => {
            const part = parts[cat];
            if (!part) return { cat, obj: null };
            const obj = await loadPartObject(part);
            return { cat, obj };
          })
        );

        if (cancelled) return;

        // Clear previous parts
        for (const cat of categories) {
          const prev = partGroupsRef.current[cat];
          if (prev) {
            assembly.remove(prev);
            partGroupsRef.current[cat] = null;
          }
        }

        for (const { cat, obj } of loaded) {
          if (obj) {
            applyMaterialToObject(obj, textures[cat]);
            assembly.add(obj);
            partGroupsRef.current[cat] = obj;
          }
        }

        normalizeAssemblyTransform();
      } catch (err) {
        console.error('Erreur chargement modèle 3D:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [parts.anneau?.id, parts.tige?.id, parts.panneton?.id]);

  // Preload adjacent 3D models in background for instant Mario Kart switching
  useEffect(() => {
    if (preloadParts.length > 0) {
      preloadPartModels(preloadParts);
    }
  }, [preloadParts]);

  // Update wood textures without reloading geometry
  useEffect(() => {
    const categories: PartCategory[] = ['anneau', 'tige', 'panneton'];
    for (const cat of categories) {
      const obj = partGroupsRef.current[cat];
      if (obj) {
        applyMaterialToObject(obj, textures[cat]);
      }
    }
  }, [textures.anneau?.id, textures.tige?.id, textures.panneton?.id]);

  return (
    <div
      className={`relative w-full rounded-2xl overflow-hidden border border-stone-800 bg-stone-950 shadow-2xl touch-none ${
        className || 'h-[38dvh] min-h-[240px] lg:h-full lg:min-h-0'
      }`}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {children}

      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-30 bg-stone-950/50 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 border border-stone-800 text-xs text-amber-400 font-medium">
            <Loader2 className="w-4 h-4 animate-spin" />
            Chargement 3D...
          </div>
        </div>
      )}
    </div>
  );
});

KeyViewer3D.displayName = 'KeyViewer3D';
