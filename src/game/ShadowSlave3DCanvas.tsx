import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildLandmark, creatureRig, disposeScene } from './nightmareScenery';
import { ShadowSlaveState } from '../types';

interface ShadowSlave3DCanvasProps {
  shadowSlave: ShadowSlaveState;
  viewMode: 'dream_realm' | 'soul_sea';
  eventSeq?: number;
  onSelectNode?: (nodeId: string) => void;
}

function getSkyPalette(sunProgress: number, actKey: string) {
  if (sunProgress >= 75) {
    return { sky: '#04060d', fog: '#070a14', lightColor: '#6366f1', lightInt: 1.0, rimColor: '#f43f5e' };
  }
  if (sunProgress >= 50) {
    return { sky: '#360d1c', fog: '#4a1224', lightColor: '#fb7185', lightInt: 1.4, rimColor: '#f59e0b' };
  }
  if (actKey === 'black_mountain') {
    return { sky: '#101829', fog: '#1e293b', lightColor: '#cbd5e1', lightInt: 1.5, rimColor: '#38bdf8' };
  }
  if (actKey === 'crimson_spire') {
    return { sky: '#2a0812', fog: '#3f0c1d', lightColor: '#fda4af', lightInt: 1.45, rimColor: '#fbbf24' };
  }
  return { sky: '#1b1121', fog: '#2d1828', lightColor: '#e2e8f0', lightInt: 1.45, rimColor: '#fb7185' };
}

export function ShadowSlave3DCanvas({
  shadowSlave,
  viewMode,
  eventSeq = 0,
  onSelectNode,
}: ShadowSlave3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [survey, setSurvey] = useState(false);
  const art = '/quest/' + (viewMode === 'soul_sea' ? 'soul_sea' : shadowSlave.currentAct.key) + '.webp';
  const stateRef = useRef({ shadowSlave, viewMode, onSelectNode, survey });
  stateRef.current = { shadowSlave, viewMode, onSelectNode, survey };

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const hitFlashRef = useRef(0);

  useEffect(() => {
    if (eventSeq > 0) hitFlashRef.current = 1.0;
  }, [eventSeq]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: true });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    if (!renderer || !renderer.getContext()) {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.borderRadius = '0.75rem';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#020308', .032);
    scene.fog = fog;
    const sky = new THREE.Color();
    const camera = new THREE.PerspectiveCamera(44, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 100);

    // Lighting rig
    const ambientLight = new THREE.AmbientLight('#94a3b8', 0.85);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight('#f8fafc', 1.45);
    dirLight.position.set(7, 12, 8);
    dirLight.castShadow = true;
    scene.add(dirLight);
    const rimLight = new THREE.PointLight('#f43f5e', 2.6, 26);
    rimLight.position.set(-5, 5, -5);
    scene.add(rimLight);
    const soulLight = new THREE.PointLight('#fde047', 2.2, 20);
    soulLight.position.set(0, 4, 2);
    scene.add(soulLight);

    // Groups for hot-swapping scenes cleanly
    const dreamGroup = new THREE.Group();
    const soulGroup = new THREE.Group();
    scene.add(dreamGroup);
    scene.add(soulGroup);

    // ==========================================
    // DREAM REALM SCENE OBJECTS
    // ==========================================
    const groundGeo = new THREE.PlaneGeometry(34, 34, 24, 24);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const x = gPos.getX(i);
      const y = gPos.getY(i);
      const bump = Math.sin(x * 0.9) * Math.cos(y * 0.8) * 0.18;
      gPos.setZ(i, bump);
    }
    groundGeo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({ color: '#1b1320', roughness: 0.9, metalness: 0.12 });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.35;
    groundMesh.receiveShadow = true;
    dreamGroup.add(groundMesh);

    // Rising Black Sea Plane
    const seaGeo = new THREE.PlaneGeometry(36, 36, 26, 26);
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#03040a',
      roughness: 0.12,
      metalness: 0.92,
      transparent: true,
      opacity: 0.94,
    });
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = -0.8;
    dreamGroup.add(seaMesh);

    const horizon = new THREE.Group();
    dreamGroup.add(horizon);
    let shownRegion = 0;

    // Dynamic Waypoints Container (rebuilt when Act changes)
    const nodesContainer = new THREE.Group();
    dreamGroup.add(nodesContainer);
    let interactiveNodeMeshes: THREE.Mesh[] = [];
    let builtActKey = '';

    // Sleeper Hero Avatar + Weapon + Orbiting Shadow Ribbon
    const heroGroup = new THREE.Group();
    const heroBodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.6 });
    const heroCloakMat = new THREE.MeshStandardMaterial({ color: '#312e81', emissive: '#6d28d9', emissiveIntensity: 0.45 });
    const heroTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.85, 8), heroBodyMat);
    heroTorso.position.y = 0.48;
    const heroHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
    heroHead.position.y = 1.05;
    const heroBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.14), new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.85, roughness: 0.15 }));
    heroBlade.position.set(0.38, 0.72, 0.12);
    heroBlade.rotation.z = -0.35;
    const shadowRibbonMat = new THREE.MeshStandardMaterial({
      color: '#09090b',
      emissive: '#8b5cf6',
      emissiveIntensity: 0.95,
      wireframe: false,
    });
    const shadowRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 28), shadowRibbonMat);
    shadowRibbon.position.y = 0.65;
    const runicAuraMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.65,
    });
    const runicAuraRing = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.62, 32), runicAuraMat);
    runicAuraRing.rotation.x = -Math.PI / 2;
    runicAuraRing.position.y = 0.06;
    heroGroup.add(
      heroTorso,
      heroHead,
      heroBlade,
      shadowRibbon,
      new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 6), heroCloakMat),
      runicAuraRing
    );
    heroGroup.children[4].position.set(-0.08, 0.42, -0.05);
    const steel = new THREE.MeshStandardMaterial({ color: '#91a4b9', metalness: .48, roughness: .56, flatShading:true });
    const fabric = new THREE.MeshStandardMaterial({ color: '#303947', roughness: .92, flatShading:true });
    const hood = new THREE.Mesh(new THREE.IcosahedronGeometry(.235, 1), fabric);
    hood.position.set(0, 1.08, -.04);
    hood.scale.set(.98,1.14,1.02);
    heroHead.scale.set(.73,.83,.72);
    heroHead.position.set(0,1.06,.105);
    heroHead.material.color.set('#88786b');
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(.13,.35,.32,9), fabric);
    mantle.position.set(0,.84,-.015);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(.254,.263,.07,8),steel);
    belt.position.y=.48;
    const handGuard = new THREE.Mesh(new THREE.BoxGeometry(.31,.045,.09),steel);
    handGuard.position.set(.295,.47,.12);
    heroBlade.material.color.set('#e5debd');
    heroBlade.castShadow = true;
    heroGroup.add(hood, mantle, belt, handGuard);
    for (const side of [-1,1]) {
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(.087,.20,2,6),fabric);
      boot.position.set(side*.13,.13,.06);
      const pauldron = new THREE.Mesh(new THREE.IcosahedronGeometry(.14),steel);
      pauldron.scale.set(1,.7,.95);
      pauldron.position.set(side*.235,.82,.055);
      heroGroup.add(boot,pauldron);
    }
    dreamGroup.add(heroGroup);

    // Atmospheric Ash / Ember Particle Field across both Dream Realm & Soul Sea
    const particleCount = 90;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 18;
      particlePositions[i * 3 + 1] = 0.3 + Math.random() * 6.5;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#fde047',
      size: 0.09,
      transparent: true,
      opacity: 0.72,
    });
    const ashParticles = new THREE.Points(particleGeo, particleMat);
    scene.add(ashParticles);

    // Stone Saint Echo Companion (visible when unlocked or on Wrap Echo)
    const saintGroup = new THREE.Group();
    const saintMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.35 });
    const saintTorso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.68, 0.24), saintMat);
    saintTorso.position.y = 0.45;
    const saintHelm = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.5 }));
    saintHelm.position.y = 0.92;
    saintGroup.add(saintTorso, saintHelm);
    dreamGroup.add(saintGroup);

    // 3D Nightmare Creature Facing Hero
    const enemyGroup = new THREE.Group();
    const creature = new THREE.Group();
    let shownCreature = '';
    const intentShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ color: '#b5a2e3', transparent: true, opacity: .48, depthWrite: false }));
    intentShadow.rotation.x = -Math.PI / 2;
    intentShadow.position.y = .065;
    const shadowArms = new THREE.Group();
    const shadowInk = new THREE.MeshBasicMaterial({ color: '#302339', transparent:true, opacity:.84 });
    for (const side of [-1,1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.065,.55,2,6),shadowInk);
      arm.rotation.x=Math.PI/2;
      arm.position.set(side*.19,.074,.44);
      shadowArms.add(arm);
    }
    const staggerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    staggerRing.rotation.x = Math.PI / 2;
    staggerRing.position.y = 0.15;
    staggerRing.visible = false;
    enemyGroup.add(creature, intentShadow, shadowArms, staggerRing);
    dreamGroup.add(enemyGroup);

    // ==========================================
    // SOUL SEA & GOLDEN SPELLWEAVE LOOM OBJECTS
    // ==========================================
    const soulSeaGeo = new THREE.PlaneGeometry(42, 42, 32, 32);
    const soulSeaMat = new THREE.MeshStandardMaterial({
      color: '#020308',
      roughness: 0.08,
      metalness: 0.95,
    });
    const soulSeaMesh = new THREE.Mesh(soulSeaGeo, soulSeaMat);
    soulSeaMesh.rotation.x = -Math.PI / 2;
    soulSeaMesh.position.y = -0.5;
    soulGroup.add(soulSeaMesh);

    // 1-7 Eclipsed Black Suns Container
    const sunsGroup = new THREE.Group();
    soulGroup.add(sunsGroup);
    let builtCoresKey = '';

    // InstancedMesh Legion of Slain Shades across the Black Water
    const shadeGeo = new THREE.ConeGeometry(0.18, 0.95, 5);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#09090b',
      emissive: '#312e81',
      emissiveIntensity: 0.35,
      roughness: 0.6,
    });
    const maxShades = 84;
    const shadesInstanced = new THREE.InstancedMesh(shadeGeo, shadeMat, maxShades);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < maxShades; i++) {
      const ring = 2.6 + Math.floor(i / 14) * 1.35;
      const ang = (i % 14) * ((Math.PI * 2) / 14) + Math.floor(i / 14) * 0.25;
      dummy.position.set(Math.cos(ang) * ring, -0.02, Math.sin(ang) * ring);
      dummy.scale.setScalar(0.85 + (i % 3) * 0.18);
      dummy.updateMatrix();
      shadesInstanced.setMatrixAt(i, dummy.matrix);
    }
    shadesInstanced.count = 1;
    soulGroup.add(shadesInstanced);

    // 3D Golden Spellweave Constellation Loom
    const loomGroup = new THREE.Group();
    loomGroup.position.set(0, 1.35, 0);
    soulGroup.add(loomGroup);
    let builtStringsKey = '';

    // Orbit + Raycaster Interaction State
    let azimuth = 0.22;
    let polar = 1.15;
    let radius = 7.6;
    let isDragging = false;
    let downPos = { x: 0, y: 0 };
    let prevPos = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      if (!stateRef.current.survey && stateRef.current.viewMode !== 'soul_sea') return;
      isDragging = true;
      downPos = { x: e.clientX, y: e.clientY };
      prevPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevPos.x;
      const dy = e.clientY - prevPos.y;
      azimuth -= dx * 0.007;
      polar = Math.max(0.28, Math.min(1.22, polar - dy * 0.006));
      prevPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist < 7 && stateRef.current.survey && stateRef.current.viewMode === 'dream_realm' && stateRef.current.onSelectNode && renderer) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveNodeMeshes, false);
        if (hits.length > 0 && hits[0].object.userData?.nodeId) {
          hitFlashRef.current = 0.85;
          stateRef.current.onSelectNode(String(hits[0].object.userData.nodeId));
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!stateRef.current.survey && stateRef.current.viewMode !== 'soul_sea') return;
      e.preventDefault();
      radius = Math.max(6.2, Math.min(15.5, radius + e.deltaY * 0.008));
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const updateSize = () => {
      if (!renderer || !container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const focalPoint = new THREE.Vector3();
    const heroTargetPos = new THREE.Vector3();
    const animate = () => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }
      const still = motionPreference.matches;
      const t = still ? 0 : clock.getElapsedTime();
      const { shadowSlave: ss, viewMode: mode, survey: map } = stateRef.current;

      dreamGroup.visible = mode === 'dream_realm';
      soulGroup.visible = mode === 'soul_sea';

      if (mode === 'soul_sea') {
        scene.background = null;
        fog.color.set('#020308');
        fog.density = .032;
        dirLight.color.set('#a5b4fc');
        dirLight.intensity = 1.1;
        rimLight.color.set(ss.aspect.primaryColor || '#8b5cf6');

        // Build 1-7 Eclipsed Black Suns if coreCount/aspect changed
        const cKey = `${ss.coreCount}-${ss.aspect.primaryColor}-${Math.floor(ss.soulFragments / 50)}`;
        if (builtCoresKey !== cKey) {
          builtCoresKey = cKey;
          disposeScene(sunsGroup);
          sunsGroup.clear();
          const count = Math.max(1, Math.min(7, ss.coreCount || 1));
          const satScale = 0.72 + Math.min(0.45, (ss.soulFragments / 1000) * 0.45);
          for (let i = 0; i < count; i++) {
            const spread = (i - (count - 1) / 2) * 1.85;
            const arcY = 4.4 - Math.abs(i - (count - 1) / 2) * 0.35;
            const sunSphere = new THREE.Mesh(
              new THREE.SphereGeometry(0.56 * satScale, 20, 20),
              new THREE.MeshBasicMaterial({ color: '#030306' })
            );
            const corona = new THREE.Mesh(
              new THREE.TorusGeometry(0.68 * satScale, 0.055, 10, 36),
              new THREE.MeshBasicMaterial({ color: ss.aspect.primaryColor || '#8b5cf6' })
            );
            sunSphere.position.set(spread, arcY, -5.8);
            corona.position.copy(sunSphere.position);
            sunsGroup.add(sunSphere, corona);
          }
        }
        sunsGroup.children.forEach((obj, idx) => {
          if (idx % 2 === 1) obj.rotation.z = t * 0.45 + idx;
        });

        // Update Slain Shades count
        shadesInstanced.count = Math.max(1, Math.min(maxShades, ss.slainShades?.count || 1));

        // Build Golden Spellweave Constellation Loom
        const sKey = `${ss.spellweaveStrings}-${ss.memories.length}`;
        if (builtStringsKey !== sKey) {
          builtStringsKey = sKey;
          disposeScene(loomGroup);
          loomGroup.clear();
          const nodeCount = Math.min(14, 5 + (ss.spellweaveStrings || 1) + ss.memories.length);
          const pts: THREE.Vector3[] = [];
          const nodeMat = new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 0.9,
          });
          for (let i = 0; i < nodeCount; i++) {
            const ang = (i / nodeCount) * Math.PI * 2;
            const rNode = i % 2 === 0 ? 1.75 : 0.95;
            const vy = Math.sin(i * 1.7) * 0.72;
            const p = new THREE.Vector3(Math.cos(ang) * rNode, vy, Math.sin(ang) * rNode);
            pts.push(p);
            const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), nodeMat);
            diamond.position.copy(p);
            loomGroup.add(diamond);
          }
          const linePositions: number[] = [];
          for (let i = 0; i < pts.length; i++) {
            const next = pts[(i + 1) % pts.length];
            const across = pts[(i + 3) % pts.length];
            linePositions.push(pts[i].x, pts[i].y, pts[i].z, next.x, next.y, next.z);
            linePositions.push(pts[i].x, pts[i].y, pts[i].z, across.x, across.y, across.z);
          }
          const strGeo = new THREE.BufferGeometry();
          strGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
          const strLines = new THREE.LineSegments(
            strGeo,
            new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.88 })
          );
          loomGroup.add(strLines);
        }
        loomGroup.rotation.y = t * 0.28;
        loomGroup.position.y = 1.45 + Math.sin(t * 1.1) * 0.12;
      } else {
        // DREAM REALM SCENE
        horizon.visible = groundMesh.visible = seaMesh.visible = nodesContainer.visible = map;
        if (shownRegion !== ss.arcAct) {
          disposeScene(horizon);
          horizon.clear();
          horizon.add(buildLandmark(ss.arcAct));
          shownRegion = ss.arcAct;
          groundMat.color.set(['', '#566775', '#372335', '#353841', '#39212b', '#645958'][ss.arcAct]);
        }
        const pal = getSkyPalette(ss.sunProgress, ss.currentAct.key);
        scene.background = map ? sky.set(ss.sunPhase === 'day' ? ss.currentAct.skyColor : pal.sky) : null;
        fog.color.set(ss.sunPhase === 'day' ? ss.currentAct.fogColor : pal.fog);
        fog.density = ss.sunProgress >= 75 ? .055 : .032;
        dirLight.color.set(pal.lightColor);
        dirLight.intensity = pal.lightInt;
        rimLight.color.set(pal.rimColor);

        // Animate Rising Black Sea Water Plane based on sunProgress (Night >= 75 submerges low coral y=0)
        const targetSeaY = ss.sunProgress >= 75 ? 0.42 : ss.sunProgress >= 50 ? -0.18 : -0.78;
        seaMesh.position.y += (targetSeaY - seaMesh.position.y) * (still ? 1 : .06);
        const sPos = seaGeo.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
          const sx = sPos.getX(i);
          const sy = sPos.getY(i);
          sPos.setZ(i, Math.sin(sx * 0.65 + t * 2.1) * Math.cos(sy * 0.55 + t * 1.6) * 0.08);
        }
        sPos.needsUpdate = true;

        // Rebuild Waypoint Pedestals & Crystals when Act updates
        const actKey = `${ss.arcAct}-${ss.currentNode.id}-${ss.clearedNodeIds.length}`;
        if (builtActKey !== actKey) {
          builtActKey = actKey;
          disposeScene(nodesContainer);
          nodesContainer.clear();
          interactiveNodeMeshes = [];
          const nodes = ss.currentAct.nodes;

          const pathPts: THREE.Vector3[] = [];
          for (const n of nodes) {
            const [nx, ny, nz] = n.pos;
            pathPts.push(new THREE.Vector3(nx, ny + 0.15, nz));

            // Pedestal (tall statue column for High ground vs flat coral pad for Low coral)
            if (n.altitude === 'high') {
              const col = new THREE.Mesh(
                new THREE.CylinderGeometry(0.68, 0.85, Math.max(1.2, ny + 0.6), 7),
                new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })
              );
              col.position.set(nx, (ny - 0.3) * 0.5, nz);
              nodesContainer.add(col);
            } else {
              const pad = new THREE.Mesh(
                new THREE.CylinderGeometry(0.65, 0.72, 0.16, 6),
                new THREE.MeshStandardMaterial({ color: '#4c1d24', roughness: 0.85 })
              );
              pad.position.set(nx, ny - 0.12, nz);
              nodesContainer.add(pad);
            }

            const isCurrent = n.id === ss.currentNode.id;
            const isCleared = ss.clearedNodeIds.includes(n.id);
            const nodeColor = isCurrent
              ? ss.aspect.primaryColor || '#fde047'
              : n.isBoss
                ? '#f43f5e'
                : isCleared
                  ? '#34d399'
                  : n.altitude === 'high'
                    ? '#38bdf8'
                    : '#fb7185';
            const beacon = new THREE.Mesh(
              new THREE.OctahedronGeometry(isCurrent ? 0.28 : 0.22, 0),
              new THREE.MeshStandardMaterial({
                color: nodeColor,
                emissive: nodeColor,
                emissiveIntensity: isCurrent ? 1.1 : 0.65,
              })
            );
            beacon.position.set(nx, ny + 1.55, nz);
            beacon.userData = { nodeId: n.id, baseY: beacon.position.y };
            if (n.lockedReason) beacon.scale.setScalar(.45);
            nodesContainer.add(beacon);
            if (!n.lockedReason) interactiveNodeMeshes.push(beacon);
          }

          if (pathPts.length >= 2) {
            const pathGeo = new THREE.BufferGeometry().setFromPoints(pathPts);
            nodesContainer.add(
              new THREE.Line(
                pathGeo,
                new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.45 })
              )
            );
          }
        }

        // Bob interactive waypoint crystals
        interactiveNodeMeshes.forEach((m, i) => {
          m.rotation.y = t * 1.4 + i;
          m.position.y = m.userData.baseY + Math.sin(t * 2.5 + i) * 0.045;
        });

        // Position Hero & Active Enemy on Current Node
        const [hx, hy, hz] = ss.currentNode.pos;
        heroTargetPos.set(hx - 0.64, hy - 0.02, hz + 0.18);
        heroGroup.position.lerp(heroTargetPos, still ? 1 : 0.14);
        heroGroup.rotation.y = Math.PI * 0.28;
        if (!still) heroGroup.position.x += hitFlashRef.current * .045;
        heroCloakMat.emissive.set(ss.aspect.primaryColor || '#8b5cf6');
        shadowRibbonMat.emissive.set(ss.aspect.primaryColor || '#8b5cf6');
        runicAuraMat.color.set(ss.aspect.primaryColor || '#fde047');
        runicAuraRing.scale.setScalar(1 + Math.sin(t * 2.8) * 0.08);
        particleMat.color.set(ss.sunPhase === 'night' ? '#818cf8' : ss.aspect.primaryColor || '#fde047');
        ashParticles.rotation.y = t * 0.04;
        ashParticles.position.y = Math.sin(t * 0.8) * 0.14;

        // Animate Shadow Wrap Ribbon onto Weapon / Body / Stone Saint
        const saintUnlocked = ss.echoes.some((e) => e.unlocked);
        saintGroup.visible = saintUnlocked || ss.shadowWrap === 'echo';
        saintGroup.position.set(heroGroup.position.x - 0.55, hy - 0.02, heroGroup.position.z - 0.48);

        if (ss.currentNode.route === 'scout' && ss.activeCombat) {
          shadowRibbon.position.set(.9, .18, .42);
          shadowRibbon.scale.set(.85, .3, 1);
          shadowRibbon.rotation.set(Math.PI/2, 0, t*.6);
        } else if (ss.shadowWrap === 'weapon') {
          shadowRibbon.scale.setScalar(0.45);
          shadowRibbon.position.set(0.38, 0.85, 0.12);
          shadowRibbon.rotation.set(t * 4.2, t * 2.8, 0.3);
        } else if (ss.shadowWrap === 'body') {
          shadowRibbon.scale.setScalar(1.05);
          shadowRibbon.position.set(0, 0.65, 0);
          shadowRibbon.rotation.set(Math.PI / 2.2, t * 3.2, t * 1.4);
        } else {
          shadowRibbon.scale.setScalar(0.95);
          shadowRibbon.position.set(-0.55, 0.68, -0.48);
          shadowRibbon.rotation.set(Math.PI / 2, t * 4.5, 0);
        }

        const hasEnemy = Boolean(ss.activeCombat && ss.activeCombat.hp > 0);
        enemyGroup.visible = hasEnemy;
        if (hasEnemy && ss.activeCombat) {
          const combat = ss.activeCombat;
          if (shownCreature !== combat.enemyKey) {
            disposeScene(creature);
            creature.clear();
            creature.add(creatureRig(combat.enemyKey));
            shownCreature = combat.enemyKey;
          }
          const weight = combat.enemyKey === 'keeper' ? combat.lastIntent : combat.intent;
          const heavy = weight === 'HEAVY_CRUSH';
          const pounce = weight === 'SHADOW_POUNCE' || weight === 'ABYSS_LUNGE';
          const recoil = still ? 0 : hitFlashRef.current * .18;
          enemyGroup.position.set(hx + .63 + recoil, hy + .04, hz - .22);
          enemyGroup.rotation.y = -1.06;
          enemyGroup.scale.setScalar(combat.isBoss ? 1.35 : 1);
          const breath = Math.sin(t * (pounce ? 1.5 : 2.8));
          creature.position.y = combat.enemyKey === 'wraith' || combat.enemyKey === 'bat' ? .16 + breath * .1 : 0;
          creature.rotation.x = heavy ? -.19 + breath * .045 : pounce ? .25 : breath * .035;
          creature.scale.y = pounce ? .79 : heavy ? 1.12 : 1;
          creature.rotation.z = combat.staggered ? .22 : recoil * .75;
          const looming = combat.intent === 'HEAVY_CRUSH';
          shadowArms.visible = combat.enemyKey === 'keeper';
          shadowArms.children.forEach((arm,index) => {
            const side = index ? 1 : -1;
            arm.rotation.z = side*(looming ? 1.0 : .18);
            arm.position.x = side*(looming ? .41 : .13);
            arm.position.z = looming ? .34 : .78;
          });
          intentShadow.scale.set(looming ? .76 : .27, looming ? .48 : .95, 1);
          intentShadow.position.z = looming ? .1 : .48;
          heroBlade.rotation.z = -.35 - recoil * 6;
          staggerRing.visible = ss.activeCombat.staggered;
          staggerRing.rotation.z = t * 2.6;
        }
      }

      if (hitFlashRef.current > 0) {
        hitFlashRef.current = Math.max(0, hitFlashRef.current - 0.04);
      }

      // Smooth orbital camera update
      const tableau = !map && mode === 'dream_realm';
      const distance = tableau ? 4.65 : radius;
      const angle = tableau ? 1.37 : polar;
      const camX = distance * Math.sin(angle) * Math.sin(azimuth);
      const camY = distance * Math.cos(angle) + (tableau ? 0 : 1.2);
      const camZ = distance * Math.sin(angle) * Math.cos(azimuth);
      const [x,y,z] = ss.currentNode.pos;
      heroTargetPos.set(mode === 'soul_sea' ? 0 : tableau ? x : x*.78, mode === 'soul_sea' ? 1.1 : y+(tableau ? 1.22 : .55), mode === 'soul_sea' ? 0 : tableau ? z : z*.7);
      focalPoint.lerp(heroTargetPos, still ? 1 : .13);
      camera.position.set(camX + focalPoint.x, camY + focalPoint.y, camZ + focalPoint.z);
      camera.lookAt(focalPoint);

      renderer!.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.remove();
      disposeScene(scene);
      renderer?.dispose();
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div data-tone="dark" style={{ backgroundImage: `linear-gradient(#0006,#0009),url(${art})`, backgroundSize: 'cover', backgroundPosition: 'center' }} className="w-full aspect-[16/10] rounded-2xl bg-slate-950 border border-[var(--studio-border)] flex flex-col items-center justify-center p-4 text-center space-y-2">
        <div className="text-2xl">{shadowSlave.aspect.icon}</div>
        <div className="text-xs font-extrabold text-white">
          {viewMode === 'soul_sea' ? 'Soul Sea & Spellweave Loom' : shadowSlave.currentAct.title}
        </div>
        <div className="text-[11px] text-slate-300">
          Current Node: {shadowSlave.currentNode.name} • Sun: {shadowSlave.sunPhase.toUpperCase()} ({shadowSlave.sunProgress}%)
        </div>
      </div>
    );
  }

  return (
    <div data-tone="dark" style={{ backgroundImage: `url(${art})`, backgroundSize: 'cover', backgroundPosition: 'center' }} className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-amber-400/25 bg-black shadow-[0_12px_40px_rgba(0,0,0,0.75)]">
      <div ref={mountRef} className="w-full h-full " aria-label="ThreeJS Nightmare Realm Viewport" />

      {viewMode === 'dream_realm' && <button className="quest-camera" onClick={() => setSurvey(value => !value)} aria-pressed={survey}>{survey ? 'Return to encounter' : 'Survey map'}</button>}
      {/* Subtle Vignette Frame */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(0,0,0,0.72)]" />

      <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex justify-between gap-2 text-[10px] font-semibold text-white">
        <span className="rounded bg-black/75 px-2 py-1">{viewMode === 'soul_sea' ? 'Soul Sea' : shadowSlave.currentNode.name}</span>
        <span className="rounded bg-black/75 px-2 py-1">{viewMode === 'soul_sea' ? shadowSlave.coreClass.name : shadowSlave.sunPhase === 'night' ? 'Flood tide' : shadowSlave.sunPhase === 'dusk' ? 'Rising tide' : 'Daylight'}</span>
      </div>
    </div>
  );
}
